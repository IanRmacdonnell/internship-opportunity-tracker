const DEFAULT_FACTORS = Object.freeze({
  fit: 7,
  prestige: 6,
  recency: 7,
  urgency: 6,
  network: 3,
});

function splitCsvLine(line) {
  const cells = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      cells.push(value.trim());
      value = "";
    } else {
      value += character;
    }
  }

  cells.push(value.trim());
  return cells;
}

function clampFactor(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(1, Math.min(10, number)) : fallback;
}

export function parseCsv(text) {
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((header) => header.trim().toLowerCase().replaceAll(" ", "_"));
  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  });
}

export function normalizeImportedOpportunity(row, createId = () => crypto.randomUUID()) {
  const company = String(row.company || "").trim();
  const role = String(row.role || row.title || "").trim();
  if (!company || !role) return null;

  const allowedStatuses = ["Watching", "Ready", "Applied", "Interviewing", "Offer", "Closed"];
  const requestedStatus = String(row.status || "Watching").trim();

  return {
    id: createId(),
    company,
    role,
    lane: String(row.lane || row.track || "Product").trim(),
    status: allowedStatuses.includes(requestedStatus) ? requestedStatus : "Watching",
    postedDate: String(row.posted_date || row.posteddate || "").trim(),
    deadline: String(row.deadline || "").trim(),
    factors: Object.fromEntries(Object.entries(DEFAULT_FACTORS).map(([key, fallback]) => [
      key,
      clampFactor(row[key], fallback),
    ])),
    nextAction: String(row.next_action || row.nextaction || "Review role and choose next action").trim(),
  };
}

export function importOpportunitiesFromCsv(text, createId) {
  return parseCsv(text)
    .map((row) => normalizeImportedOpportunity(row, createId))
    .filter(Boolean);
}
