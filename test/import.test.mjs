import test from "node:test";
import assert from "node:assert/strict";
import { importOpportunitiesFromCsv, parseCsv } from "../src/import.mjs";

test("parses quoted CSV values", () => {
  const rows = parseCsv('company,role,next_action\n"Acme, Inc.",Product Intern,"Apply, then follow up"');
  assert.equal(rows[0].company, "Acme, Inc.");
  assert.equal(rows[0].next_action, "Apply, then follow up");
});

test("parses multiline cells from a Google Sheets CSV export", () => {
  const rows = parseCsv('company,role,notes\nAcme,Intern,"First line\nSecond line"');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].notes, "First line\nSecond line");
});

test("normalizes imported opportunities and clamps factors", () => {
  const [opportunity] = importOpportunitiesFromCsv(
    "company,role,status,fit,network\nNorthstar,APM Intern,Ready,14,0",
    () => "test-id",
  );
  assert.equal(opportunity.id, "test-id");
  assert.equal(opportunity.factors.fit, 10);
  assert.equal(opportunity.factors.network, 1);
  assert.equal(opportunity.factors.prestige, 6);
});

test("skips rows missing company or role", () => {
  const opportunities = importOpportunitiesFromCsv("company,role\nNorthstar,\n,Engineer", () => "id");
  assert.deepEqual(opportunities, []);
});
