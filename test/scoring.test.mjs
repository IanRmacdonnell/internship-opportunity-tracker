import test from "node:test";
import assert from "node:assert/strict";
import { calculateScore, opportunityScore, priorityTier } from "../src/scoring.mjs";

test("calculates a weighted score on a 100-point scale", () => {
  assert.equal(calculateScore({ fit: 10, prestige: 8, recency: 10, urgency: 9, network: 6 }), 90);
});

test("clamps factor values to the supported range", () => {
  assert.equal(calculateScore({ fit: 20, prestige: 20, recency: 20, urgency: 20, network: 20 }), 100);
  assert.equal(calculateScore({ fit: 0, prestige: 0, recency: 0, urgency: 0, network: 0 }), 10);
});

test("maps score thresholds to priority tiers", () => {
  assert.equal(priorityTier(85), "Must Apply");
  assert.equal(priorityTier(75), "Strong Apply");
  assert.equal(priorityTier(60), "Apply If Time");
  assert.equal(priorityTier(45), "Watch / Network");
  assert.equal(priorityTier(44), "Low Priority");
});

test("uses a sourced spreadsheet score when present", () => {
  assert.equal(opportunityScore({ importedScore: 93, factors: {} }), 93);
  assert.equal(opportunityScore({ importedScore: null, factors: { fit: 10, prestige: 10, recency: 10, urgency: 10, network: 10 } }), 100);
});
