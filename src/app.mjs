import "../styles.css";
import { opportunityScore, priorityTier } from "./scoring.mjs";
import { SAMPLE_OPPORTUNITIES } from "./sample-data.mjs";
import { applyImportPreview, isTargetListCsv, previewGenericImport, previewTargetListImport } from "./target-list-import.mjs";
import { opportunityHealth } from "./insights.mjs";
import { commitWorkspace, migrateStoredWorkspace, pilotMetrics } from "./workspace.mjs";
import { createStorageBackend, syncWorkspace } from "./mock-backend.mjs";
import { createHttpBackend } from "./http-backend.mjs";
import { createSupabaseBackend } from "./supabase-backend.mjs";
import { createOpportunityClient, readSupabaseConfig } from "./supabase-client.mjs";

const STORAGE_KEY = "opportunity-os-data-v1";
const WORKSPACE_KEY = "opportunity-os-workspace-v2";
const IMPORT_BACKUP_KEY = "opportunity-os-import-backup-v1";
const requestedBackend = new URLSearchParams(location.search).get("backend");
const supabaseConfig = readSupabaseConfig(import.meta.env);
const backendMode = requestedBackend === "http" ? "http" : (requestedBackend === "supabase" || (!requestedBackend && supabaseConfig.configured)) ? "supabase" : "browser";
const supabaseClient = backendMode === "supabase" && supabaseConfig.configured ? createOpportunityClient(supabaseConfig) : null;
const syncBackend = backendMode === "http"
  ? createHttpBackend({ token: "demo-user" })
  : supabaseClient
    ? createSupabaseBackend(supabaseClient)
    : createStorageBackend(localStorage);
const initialWorkspace = loadWorkspace();
const state = {
  workspace: initialWorkspace,
  opportunities: initialWorkspace.opportunities,
  search: "",
  status: "all",
  importPreview: null,
};

const rows = document.querySelector("#opportunity-rows");
const emptyState = document.querySelector("#empty-state");
const dialog = document.querySelector("#role-dialog");
const form = document.querySelector("#role-form");
const authButton = document.querySelector("#auth-button");
const authDialog = document.querySelector("#auth-dialog");
const authForm = document.querySelector("#auth-form");
const importDialog = document.querySelector("#import-dialog");
const importPreviewRows = document.querySelector("#import-preview-rows");
const undoImportButton = document.querySelector("#undo-import");
let authSession = null;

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

function renderAuth(session = authSession) {
  authSession = session;
  authButton.hidden = backendMode !== "supabase";
  authButton.textContent = session ? `Sign out ${session.user.email || ""}`.trim() : "Sign in";
  document.querySelector("#sync-prototype").disabled = backendMode === "supabase" && !session;
}

async function initializeAuth() {
  if (backendMode !== "supabase") return;
  if (!supabaseClient) {
    authButton.hidden = false;
    authButton.disabled = true;
    document.querySelector("#sync-prototype").disabled = true;
    renderSyncStatus("Cloud sync needs VITE_SUPABASE_URL and a publishable key");
    return;
  }
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) renderSyncStatus(`Session check failed: ${error.message}`);
  renderAuth(data?.session ?? null);
  supabaseClient.auth.onAuthStateChange((_event, session) => renderAuth(session));
  if (!data?.session) renderSyncStatus("Sign in to use encrypted cloud transport and row-isolated storage");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  })[character]);
}

function safeSourceUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : "";
  } catch {
    return "";
  }
}

function visibleOpportunities() {
  const query = state.search.trim().toLowerCase();
  return state.opportunities
    .map((opportunity) => ({ ...opportunity, score: opportunityScore(opportunity) }))
    .filter((opportunity) => {
      const matchesSearch = !query || `${opportunity.company} ${opportunity.role} ${opportunity.lane}`.toLowerCase().includes(query);
      const matchesStatus = state.status === "all" || opportunity.status === state.status;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => b.score - a.score);
}

function render() {
  const opportunities = visibleOpportunities();
  rows.innerHTML = opportunities.map((opportunity, index) => {
    const tier = priorityTier(opportunity.score);
    const health = opportunityHealth(opportunity);
    const initials = opportunity.company.split(/\s+/).slice(0, 2).map((word) => word[0]).join("");
    const sourceUrl = safeSourceUrl(opportunity.sourceUrl);
    const companyLabel = sourceUrl
      ? `<a class="company-link" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(opportunity.company)}</a>`
      : `<strong>${escapeHtml(opportunity.company)}</strong>`;
    const scoreSource = opportunity.source?.system === "google-sheets" ? "Imported from Target List" : "Calculated in Opportunity OS";
    return `
      <tr>
        <td class="row-number">${index + 1}</td>
        <td><div class="company-cell"><span class="company-logo">${escapeHtml(initials)}</span><div>${companyLabel}</div></div></td>
        <td class="role-cell">${escapeHtml(opportunity.role)}</td>
        <td><span class="lane-tag">${escapeHtml(opportunity.lane)}</span></td>
        <td><div class="score-cell" title="${scoreSource}"><strong>${opportunity.score}</strong><span><i style="width:${opportunity.score}%"></i></span></div></td>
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
  const scored = state.opportunities.map(opportunityScore);
  const applied = state.opportunities.filter((item) => ["Applied", "Interviewing"].includes(item.status)).length;
  document.querySelector("#metric-active").textContent = state.opportunities.length;
  document.querySelector("#metric-priority").textContent = scored.filter((score) => score >= 85).length;
  document.querySelector("#metric-applied").textContent = applied;
  document.querySelector("#metric-rate").textContent = `${state.opportunities.length ? Math.round((applied / state.opportunities.length) * 100) : 0}% in motion`;
  document.querySelector("#metric-fit").textContent = scored.length ? Math.round(scored.reduce((sum, score) => sum + score, 0) / scored.length) : 0;
}

document.querySelector("#search").addEventListener("input", (event) => {
  state.search = event.target.value;
  render();
});

document.querySelector("#status-filter").addEventListener("change", (event) => {
  state.status = event.target.value;
  render();
});

function syncRangeOutputs() {
  form.querySelectorAll('input[type="range"]').forEach((input) => {
    input.closest("label").querySelector("output").value = input.value;
  });
}

function closeRoleDialog() {
  dialog.close("cancel");
}

document.querySelector("#add-role").addEventListener("click", () => {
  form.reset();
  syncRangeOutputs();
  dialog.showModal();
});
document.querySelector("#close-role-dialog").addEventListener("click", closeRoleDialog);
document.querySelector("#cancel-role-dialog").addEventListener("click", closeRoleDialog);
dialog.addEventListener("close", () => {
  form.reset();
  syncRangeOutputs();
});

form.querySelectorAll('input[type="range"]').forEach((input) => {
  input.addEventListener("input", syncRangeOutputs);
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
  const csvText = await file.text();
  state.importPreview = isTargetListCsv(csvText)
    ? previewTargetListImport(csvText, state.opportunities)
    : previewGenericImport(csvText, state.opportunities);
  if (!state.importPreview.entries.length) {
    window.alert("No valid rows found. Include at least company and role columns.");
    csvFile.value = "";
    return;
  }
  document.querySelector("#import-source").textContent = state.importPreview.sourceLabel;
  document.querySelector("#import-add-count").textContent = state.importPreview.counts.add;
  document.querySelector("#import-update-count").textContent = state.importPreview.counts.update;
  document.querySelector("#import-skip-count").textContent = state.importPreview.counts.skip;
  document.querySelector("#confirm-import").disabled = state.importPreview.actionable === 0;
  importPreviewRows.innerHTML = state.importPreview.entries.map((entry) => `
    <tr>
      <td><span class="import-action import-${entry.action}">${escapeHtml(entry.action)}</span></td>
      <td>${escapeHtml(entry.company || "—")}</td>
      <td>${escapeHtml(entry.role || "—")}</td>
      <td>${escapeHtml(entry.reason)}</td>
    </tr>`).join("");
  importDialog.showModal();
  csvFile.value = "";
});

document.querySelector("#import-preview-form").addEventListener("submit", (event) => {
  if (event.submitter?.value === "cancel" || !state.importPreview?.actionable) return;
  event.preventDefault();
  localStorage.setItem(IMPORT_BACKUP_KEY, JSON.stringify({
    opportunities: state.opportunities,
    importRevision: state.workspace.revision + 1,
    savedAt: new Date().toISOString(),
  }));
  state.opportunities = applyImportPreview(state.opportunities, state.importPreview);
  const counts = state.importPreview.counts;
  persist({ type: "opportunity.imported", metadata: { ...counts, source: state.importPreview.sourceLabel } });
  undoImportButton.hidden = false;
  importDialog.close();
  render();
  renderSyncStatus(`Import applied · ${counts.add} added · ${counts.update} updated · ${counts.skip} skipped`);
  state.importPreview = null;
});

undoImportButton.addEventListener("click", () => {
  try {
    const backup = JSON.parse(localStorage.getItem(IMPORT_BACKUP_KEY));
    if (!Array.isArray(backup?.opportunities)) throw new Error("No import backup is available.");
    state.opportunities = backup.opportunities;
    persist({ type: "opportunity.import_rolled_back", metadata: { importRevision: backup.importRevision } });
    localStorage.removeItem(IMPORT_BACKUP_KEY);
    undoImportButton.hidden = true;
    render();
    renderSyncStatus("Last import rolled back; earlier Opportunity OS work was restored");
  } catch (error) {
    renderSyncStatus(`Undo failed: ${error.message}`);
  }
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
    state.workspace = await syncWorkspace(state.workspace, syncBackend);
    state.opportunities = state.workspace.opportunities;
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(state.workspace));
    render();
    const backendLabel = backendMode === "http" ? "Local API" : backendMode === "supabase" ? "Supabase" : "Mock cloud";
    renderSyncStatus(`${backendLabel} synced · revision ${state.workspace.revision}`);
  } catch (error) {
    renderSyncStatus(`Sync needs review: ${error.message}`);
  } finally {
    button.disabled = false;
  }
});

authButton.addEventListener("click", async () => {
  if (!supabaseClient) return;
  if (authSession) {
    const { error } = await supabaseClient.auth.signOut();
    renderSyncStatus(error ? `Sign out failed: ${error.message}` : "Signed out; local data remains in this browser");
    return;
  }
  authDialog.showModal();
});

document.querySelector("#close-auth").addEventListener("click", () => authDialog.close());
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const action = event.submitter?.value || "signin";
  const values = new FormData(authForm);
  const credentials = { email: values.get("email").trim(), password: values.get("password") };
  const message = document.querySelector("#auth-message");
  message.textContent = action === "signup" ? "Creating account…" : "Signing in…";
  const { data, error } = action === "signup"
    ? await supabaseClient.auth.signUp(credentials)
    : await supabaseClient.auth.signInWithPassword(credentials);
  if (error) {
    message.textContent = error.message;
    return;
  }
  if (data.session) {
    authDialog.close();
    authForm.reset();
    renderSyncStatus("Signed in; cloud sync is ready");
  } else {
    message.textContent = "Check your email to confirm the account, then sign in.";
  }
});

render();
renderSyncStatus();
undoImportButton.hidden = !localStorage.getItem(IMPORT_BACKUP_KEY);
initializeAuth();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}
