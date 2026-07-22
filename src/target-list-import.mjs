import { importOpportunitiesFromCsv, parseCsv } from "./import.mjs";

const ACTIVE_APPLICATION_STATUSES = new Set(["Applied", "Referral Asked", "Interviewing", "Offer"]);
const SHEET_STATUS_MAP = Object.freeze({
  "not applied": "Ready",
  applied: "Applied",
  "referral asked": "Ready",
  interviewing: "Interviewing",
  rejected: "Closed",
  offer: "Offer",
  paused: "Watching",
});

function text(value) {
  return String(value ?? "").trim();
}

function numberInRange(value, minimum, maximum) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(minimum, Math.min(maximum, parsed)) : null;
}

function normalizedIdentity(value) {
  return text(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function canonicalizeOpportunityUrl(value) {
  const raw = text(value);
  if (!raw) return "";
  try {
    const url = new URL(raw);
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "source"].forEach((key) => url.searchParams.delete(key));
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    return url.toString();
  } catch {
    return raw.toLowerCase().replace(/\/+$/, "");
  }
}

function parseDeadline(value) {
  const raw = text(value);
  const iso = raw.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];
  const named = raw.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:,\s*)?(20\d{2})?\b/i);
  if (!named) return "";
  const year = Number(named[3] || new Date().getFullYear());
  const month = new Date(`${named[1]} 1, 2000`).getMonth();
  const date = new Date(Date.UTC(year, month, Number(named[2])));
  return Number.isNaN(date.valueOf()) ? "" : date.toISOString().slice(0, 10);
}

function targetListSourceKey(row) {
  const url = canonicalizeOpportunityUrl(row.direct_application_link);
  if (url) return `url:${url}`;
  return `target:${normalizedIdentity(row.company)}|${normalizedIdentity(row.target_roles || row.role)}`;
}

export function isTargetListCsv(textValue) {
  const [first = {}] = parseCsv(textValue);
  return "ian_target_score" in first && "target_roles" in first && "direct_application_link" in first;
}

export function isActionableTargetRow(row) {
  const applicationStatus = text(row.application_status);
  const score = numberInRange(row.ian_target_score, 0, 100) ?? 0;
  const open = /(^|\b)open(?:\b|\/)/i.test(text(row.application_open)) || /confirmed open|deadline soon|reposted/i.test(text(row.open_role_status));
  return Boolean(
    canonicalizeOpportunityUrl(row.direct_application_link)
    || ACTIVE_APPLICATION_STATUSES.has(applicationStatus)
    || (open && score >= 60)
    || parseDeadline(row.deadline_apply_by),
  );
}

export function normalizeTargetListRow(row, createId = () => crypto.randomUUID(), now = new Date()) {
  const company = text(row.company);
  const role = text(row.target_roles || row.role);
  if (!company || !role || !isActionableTargetRow(row)) return null;

  const applicationStatus = text(row.application_status).toLowerCase();
  const sourceUrl = canonicalizeOpportunityUrl(row.direct_application_link);
  const importedScore = numberInRange(row.ian_target_score, 0, 100);
  const timingScore = numberInRange(row.timing_score, 1, 10);
  const referralScore = numberInRange(row.referral_score, 1, 10);
  return {
    id: createId(),
    company,
    role,
    lane: text(row.lane) || "Product",
    status: SHEET_STATUS_MAP[applicationStatus] || (/confirmed open|deadline soon/i.test(text(row.open_role_status)) ? "Ready" : "Watching"),
    postedDate: text(row.posted_date),
    deadline: parseDeadline(row.deadline_apply_by),
    factors: {
      fit: 7,
      prestige: 6,
      recency: 7,
      urgency: timingScore ?? 6,
      network: referralScore ?? 3,
    },
    nextAction: text(row.next_action) || "Review the posting and choose the next action",
    sourceUrl,
    importedScore,
    importedPriority: text(row.target_priority_tier),
    source: {
      system: "google-sheets",
      sheet: "Target List",
      key: targetListSourceKey(row),
      checkedAt: text(row.source_checked_date),
      importedAt: now.toISOString(),
    },
  };
}

function opportunityIdentities(opportunity) {
  const url = canonicalizeOpportunityUrl(opportunity.sourceUrl);
  return [
    url ? `url:${url}` : "",
    opportunity.source?.key || "",
    `target:${normalizedIdentity(opportunity.company)}|${normalizedIdentity(opportunity.role)}`,
  ].filter(Boolean);
}

function mergeImportedOpportunity(existing, incoming) {
  return {
    ...existing,
    company: incoming.company,
    role: incoming.role,
    lane: incoming.lane,
    postedDate: incoming.postedDate || existing.postedDate,
    deadline: incoming.deadline || existing.deadline,
    sourceUrl: incoming.sourceUrl || existing.sourceUrl,
    importedScore: incoming.importedScore,
    importedPriority: incoming.importedPriority,
    source: incoming.source,
    // Status and next action are deliberately local-owned after first import.
    status: existing.status,
    nextAction: existing.nextAction,
  };
}

export function previewTargetListImport(csvText, existingOpportunities = [], options = {}) {
  const now = options.now || new Date();
  const createId = options.createId || (() => crypto.randomUUID());
  const rows = parseCsv(csvText);
  const existingByKey = new Map(existingOpportunities.flatMap((item) => opportunityIdentities(item).map((key) => [key, item])));
  const seen = new Set();
  const entries = [];

  rows.forEach((row, index) => {
    const normalized = normalizeTargetListRow(row, createId, now);
    if (!text(row.company) && !text(row.target_roles)) return;
    if (!normalized) {
      entries.push({ row: index + 2, action: "skip", company: text(row.company), role: text(row.target_roles), reason: "Watchlist or incomplete row" });
      return;
    }
    const keys = opportunityIdentities(normalized);
    if (keys.some((key) => seen.has(key))) {
      entries.push({ row: index + 2, action: "skip", company: normalized.company, role: normalized.role, reason: "Duplicate in import file" });
      return;
    }
    keys.forEach((key) => seen.add(key));
    const existing = keys.map((key) => existingByKey.get(key)).find(Boolean);
    entries.push({
      row: index + 2,
      action: existing ? "update" : "add",
      company: normalized.company,
      role: normalized.role,
      reason: existing ? "Refresh research fields; preserve local workflow" : "Actionable Target List row",
      opportunity: existing ? mergeImportedOpportunity(existing, normalized) : normalized,
      existingId: existing?.id || null,
    });
  });

  return summarizePreview(entries, "Google Sheets · Target List");
}

export function previewGenericImport(csvText, existingOpportunities = [], options = {}) {
  const createId = options.createId || (() => crypto.randomUUID());
  const existingKeys = new Set(existingOpportunities.flatMap(opportunityIdentities));
  const entries = importOpportunitiesFromCsv(csvText, createId).map((opportunity, index) => {
    const duplicate = opportunityIdentities(opportunity).some((key) => existingKeys.has(key));
    return {
      row: index + 2,
      action: duplicate ? "skip" : "add",
      company: opportunity.company,
      role: opportunity.role,
      reason: duplicate ? "Already in Opportunity OS" : "Valid generic CSV row",
      opportunity: duplicate ? null : opportunity,
    };
  });
  return summarizePreview(entries, "Generic opportunity CSV");
}

function summarizePreview(entries, sourceLabel) {
  const counts = entries.reduce((summary, entry) => {
    summary[entry.action] += 1;
    return summary;
  }, { add: 0, update: 0, skip: 0 });
  return { sourceLabel, entries, counts, actionable: counts.add + counts.update };
}

export function applyImportPreview(existingOpportunities, preview) {
  const updates = new Map(preview.entries.filter((entry) => entry.action === "update").map((entry) => [entry.existingId, entry.opportunity]));
  const next = existingOpportunities.map((item) => updates.get(item.id) || item);
  preview.entries.filter((entry) => entry.action === "add").forEach((entry) => next.push(entry.opportunity));
  return next;
}
