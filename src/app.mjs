import "../styles.css";
import { calculateScore, priorityTier } from "./scoring.mjs";
import { SAMPLE_OPPORTUNITIES } from "./sample-data.mjs";
import { importOpportunitiesFromCsv } from "./import.mjs";
import { funnelMetrics, opportunityHealth } from "./insights.mjs";
import { commitWorkspace, migrateStoredWorkspace, pilotMetrics } from "./workspace.mjs";
import { createStorageBackend, syncWorkspace } from "./mock-backend.mjs";
import { createHttpBackend } from "./http-backend.mjs";

const STORAGE_KEY = "opportunity-os-data-v1";
const WORKSPACE_KEY = "opportunity-os-workspace-v2";
const backendMode = new URLSearchParams(location.search).get("backend") === "http" ? "http" : "browser";
const mockBackend = backendMode === "http" ? createHttpBackend({ token: "demo-user" }) : createStorageBackend(localStorage);
const initialWorkspace = loadWorkspace();
const state = {
  workspace: initialWorkspace,
  opportunities: initialWorkspace.opportunities,
  search: "",
  status: "all",
};

const rows = document.querySelector("#opportunity-rows");
const emptyState = document.querySelector("#empty-state");
const dialog = document.querySelector("#role-dialog");
const form = document.querySelector("#role-form");

function loadWorkspace() {
  try {
    const saved = JSON.parse(localStorage.getItem(WORKSPACE_KEY) || localStorage.getItem(STORAGE_KEY));
    return migrateStoredWorkspace(saved, { fallback: structuredClone(SAMPLE_OPPORTUNITIES) });
  } catch {
    return migrateStoredWorkspace(null, { fallback: structuredClone(SAMPLE_OPPORTUNITIES) });
  }
}

function persist(event = null) {
  state.workspace = commitWorkspace(state.workspace, state.opportunities, event);
  state.opportunities = state.workspace.opportunities;
  localStorage.setItem(WORKSPACE_KEY, JSON.stringify(state.workspace));
  renderSyncStatus();
}

function renderSyncStatus(message = "") {
  const metrics = pilotMetrics(state.workspace);
  const label = message || `Local revision ${state.workspace.revision} · ${metrics.recordedActions} events`;
  document.querySelector("#sync-status").textContent = label;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  })[character]);
}

function visibleOpportunities() {
  const query = state.search.trim().toLowerCase();
  return state.opportunities
    .map((opportunity) => ({ ...opportunity, score: calculateScore(opportunity.factors) }))
    .filter((opportunity) => {
      const matchesSearch = !query || `${opportunity.company} ${opportunity.role} ${opportunity.lane}`.toLowerCase().includes(query);
      const matchesStatus = state.status === "all" || opportunity.status === state.status;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => b.score - a.score);
}

function render() {
  const opportunities = visibleOpportunities();
  rows.innerHTML = opportunities.map((opportunity) => {
    const tier = priorityTier(opportunity.score);
    const health = opportunityHealth(opportunity);
    const initials = opportunity.company.split(/\s+/).slice(0, 2).map((word) => word[0]).join("");
    return `
      <tr>
        <td><div class="company-cell"><span class="company-logo">${escapeHtml(initials)}</span><div><strong>${escapeHtml(opportunity.company)}</strong><small>${escapeHtml(opportunity.role)}</small></div></div></td>
        <td><span class="lane-tag">${escapeHtml(opportunity.lane)}</span></td>
        <td><div class="score-cell"><strong>${opportunity.score}</strong><span><i style="width:${opportunity.score}%"></i></span></div></td>
        <td><span class="priority priority-${tier.toLowerCase().replaceAll(" ", "-").replaceAll("/", "-")}">${tier}</span></td>
        <td><select class="inline-status" data-status-id="${escapeHtml(opportunity.id)}" aria-label="Status for ${escapeHtml(opportunity.company)}">
          ${["Watching", "Ready", "Applied", "Interviewing", "Offer", "Closed"].map((status) => `<option ${status === opportunity.status ? "selected" : ""}>${status}</option>`).join("")}
        </select></td>
        <td><span class="health health-${health.tone}">${escapeHtml(health.label)}</span></td>
        <td class="next-action">${escapeHtml(opportunity.nextAction)}</td>
        <td><button class="row-menu" data-delete-id="${escapeHtml(opportunity.id)}" aria-label="Delete ${escapeHtml(opportunity.company)}">×</button></td>
      </tr>`;
  }).join("");

  emptyState.hidden = opportunities.length > 0;
  updateMetrics();
}

function updateMetrics() {
  const scored = state.opportunities.map((item) => calculateScore(item.factors));
  const applied = state.opportunities.filter((item) => ["Applied", "Interviewing"].includes(item.status)).length;
  document.querySelector("#metric-active").textContent = state.opportunities.length;
  document.querySelector("#metric-priority").textContent = scored.filter((score) => score >= 85).length;
  document.querySelector("#metric-applied").textContent = applied;
  document.querySelector("#metric-rate").textContent = `${state.opportunities.length ? Math.round((applied / state.opportunities.length) * 100) : 0}% in motion`;
  document.querySelector("#metric-fit").textContent = scored.length ? Math.round(scored.reduce((sum, score) => sum + score, 0) / scored.length) : 0;
  const funnel = funnelMetrics(state.opportunities);
  document.querySelector("#funnel-applied").textContent = `${funnel.applicationRate}%`;
  document.querySelector("#funnel-interview").textContent = `${funnel.interviewRate}%`;
  document.querySelector("#funnel-offer").textContent = `${funnel.offerRate}%`;
}

document.querySelector("#search").addEventListener("input", (event) => {
  state.search = event.target.value;
  render();
});

document.querySelector("#status-filter").addEventListener("change", (event) => {
  state.status = event.target.value;
  render();
});

document.querySelector("#add-role").addEventListener("click", () => dialog.showModal());

form.querySelectorAll('input[type="range"]').forEach((input) => {
  input.addEventListener("input", () => { input.closest("label").querySelector("output").value = input.value; });
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  state.opportunities.push({
    id: crypto.randomUUID(),
    company: data.get("company").trim(),
    role: data.get("role").trim(),
    lane: data.get("lane"),
    status: data.get("status"),
    postedDate: data.get("postedDate"),
    deadline: data.get("deadline"),
    factors: Object.fromEntries(["fit", "prestige", "recency", "urgency", "network"].map((key) => [key, Number(data.get(key))])),
    nextAction: data.get("nextAction").trim(),
  });
  persist({ type: "opportunity.created", opportunityId: state.opportunities.at(-1).id });
  form.reset();
  dialog.close();
  render();
});

rows.addEventListener("change", (event) => {
  const id = event.target.dataset.statusId;
  if (!id) return;
  const opportunity = state.opportunities.find((item) => item.id === id);
  const previousStatus = opportunity?.status;
  if (opportunity) {
    opportunity.status = event.target.value;
    opportunity.updatedAt = new Date().toISOString();
  }
  persist({ type: "opportunity.status_changed", opportunityId: id, metadata: { from: previousStatus, to: event.target.value } });
  render();
});

rows.addEventListener("click", (event) => {
  const id = event.target.dataset.deleteId;
  if (!id) return;
  state.opportunities = state.opportunities.filter((item) => item.id !== id);
  persist({ type: "opportunity.deleted", opportunityId: id });
  render();
});

document.querySelector("#export-data").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state.opportunities, null, 2)], { type: "application/json" });
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "opportunities.json" });
  link.click();
  URL.revokeObjectURL(link.href);
});

const csvFile = document.querySelector("#csv-file");
document.querySelector("#import-csv").addEventListener("click", () => csvFile.click());
csvFile.addEventListener("change", async () => {
  const [file] = csvFile.files;
  if (!file) return;
  const imported = importOpportunitiesFromCsv(await file.text());
  if (!imported.length) {
    window.alert("No valid rows found. Include at least company and role columns.");
    return;
  }
  state.opportunities = [...state.opportunities, ...imported];
  persist({ type: "opportunity.imported", metadata: { count: imported.length } });
  csvFile.value = "";
  render();
});

document.querySelector("#reset-data").addEventListener("click", () => {
  state.opportunities = structuredClone(SAMPLE_OPPORTUNITIES);
  persist({ type: "workspace.sample_restored" });
  render();
});

document.querySelector("#sync-prototype").addEventListener("click", async () => {
  const button = document.querySelector("#sync-prototype");
  button.disabled = true;
  renderSyncStatus("Syncing local prototype…");
  try {
    state.workspace = await syncWorkspace(state.workspace, mockBackend);
    state.opportunities = state.workspace.opportunities;
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(state.workspace));
    render();
    renderSyncStatus(`${backendMode === "http" ? "Local API" : "Mock cloud"} synced · revision ${state.workspace.revision}`);
  } catch (error) {
    renderSyncStatus(`Sync needs review: ${error.message}`);
  } finally {
    button.disabled = false;
  }
});

render();
renderSyncStatus();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}
