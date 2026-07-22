import test from "node:test";
import assert from "node:assert/strict";
import {
  applyImportPreview,
  canonicalizeOpportunityUrl,
  isActionableTargetRow,
  isTargetListCsv,
  normalizeTargetListRow,
  previewTargetListImport,
} from "../src/target-list-import.mjs";

const HEADERS = [
  "Application Open?", "Ian Target Score", "Target Priority Tier", "Open Role Status", "Company", "Lane",
  "Target Roles", "Direct Application Link", "Source Checked Date", "Application Status", "Deadline / Apply By",
  "Next Action", "Timing Score", "Referral Score",
];

function csv(rows) {
  return [HEADERS, ...rows].map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
}

const actionableRow = [
  "OPEN/applied", 93, "Must Apply", "Deadline Soon", "Salesforce", "APM / SWE / Business Tech",
  "Summer 2027 Associate Product Manager Intern", "https://careers.example.com/jobs/123/?utm_source=sheet#apply",
  "2026-07-21", "Applied", "DUE JUL 24, 2026 - 3 DAYS LEFT", "Finish application follow-up", 10, 7,
];

test("recognizes the native Target List export", () => {
  assert.equal(isTargetListCsv(csv([actionableRow])), true);
});

test("normalizes actionable Target List rows with score provenance", () => {
  const opportunity = normalizeTargetListRow(
    Object.fromEntries(HEADERS.map((header, index) => [header.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""), actionableRow[index]])),
    () => "imported-id",
    new Date("2026-07-21T12:00:00Z"),
  );
  assert.equal(opportunity.id, "imported-id");
  assert.equal(opportunity.status, "Applied");
  assert.equal(opportunity.deadline, "2026-07-24");
  assert.equal(opportunity.importedScore, 93);
  assert.equal(opportunity.source.system, "google-sheets");
  assert.equal(opportunity.sourceUrl, "https://careers.example.com/jobs/123");
});

test("keeps generic company watchlist rows out of the action cockpit", () => {
  assert.equal(isActionableTargetRow({ company: "Adobe", target_roles: "Product / SWE / AI", ian_target_score: 72 }), false);
});

test("deduplicates by canonical application URL and preserves local workflow", () => {
  const existing = {
    id: "existing-id",
    company: "Salesforce",
    role: "Older role label",
    status: "Interviewing",
    nextAction: "Prepare interview stories",
    sourceUrl: "https://careers.example.com/jobs/123?ref=old",
    factors: {},
  };
  const preview = previewTargetListImport(csv([actionableRow]), [existing], { now: new Date("2026-07-21T12:00:00Z"), createId: () => "new-id" });
  assert.deepEqual(preview.counts, { add: 0, update: 1, skip: 0 });
  assert.equal(preview.entries[0].opportunity.id, "existing-id");
  assert.equal(preview.entries[0].opportunity.status, "Interviewing");
  assert.equal(preview.entries[0].opportunity.nextAction, "Prepare interview stories");
  assert.equal(preview.entries[0].opportunity.importedScore, 93);
  assert.equal(applyImportPreview([existing], preview)[0].role, "Summer 2027 Associate Product Manager Intern");
});

test("reports skipped watchlist and duplicate import rows before applying", () => {
  const watchlist = ["CHECK APP", 72, "Apply If Time", "Likely Opening Soon", "Adobe", "Product / SWE / AI", "Product intern", "", "2026-07-21", "Not Applied", "No date yet - monitor", "Set alert", 4, 3];
  const preview = previewTargetListImport(csv([actionableRow, actionableRow, watchlist]), [], { createId: () => crypto.randomUUID() });
  assert.deepEqual(preview.counts, { add: 1, update: 0, skip: 2 });
  assert.equal(applyImportPreview([], preview).length, 1);
});

test("updates an existing company-role record when its application URL changes", () => {
  const existing = {
    id: "existing-id",
    company: "Salesforce",
    role: "Summer 2027 Associate Product Manager Intern",
    status: "Ready",
    nextAction: "Apply",
    sourceUrl: "https://careers.example.com/jobs/old",
    factors: {},
  };
  const preview = previewTargetListImport(csv([actionableRow]), [existing]);
  assert.deepEqual(preview.counts, { add: 0, update: 1, skip: 0 });
  assert.equal(preview.entries[0].opportunity.sourceUrl, "https://careers.example.com/jobs/123");
});

test("canonical URL identity removes tracking without changing the posting", () => {
  assert.equal(
    canonicalizeOpportunityUrl("https://Jobs.Example.com/role/1/?utm_campaign=test&ref=sheet#apply"),
    "https://jobs.example.com/role/1",
  );
});
