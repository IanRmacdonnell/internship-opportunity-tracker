const DEFAULT_FACTORS = Object.freeze({
  fit: 7,
  prestige: 6,
  recency: 7,
  urgency: 6,
  network: 3,
});

function parseCsvMatrix(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  const input = String(text).replace(/^\uFEFF/, "");

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (character === '"' && quoted && input[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(value.trim());
      value = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      row.push(value.trim());
      if (row.some((cell) => cell)) rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }

  row.push(value.trim());
  if (row.some((cell) => cell)) rows.push(row);
  return rows;
}

function normalizeHeader(header) {
  return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

function clampFactor(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(1, Math.min(10, number)) : fallback;
}

export function parseCsv(text) {
  const matrix = parseCsvMatrix(text);
  if (matrix.length < 2) return [];

  const headers = matrix[0].map(normalizeHeader);
  return matrix.slice(1).map((values) => {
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
