import test from "node:test";
import assert from "node:assert/strict";
import { funnelMetrics, opportunityHealth } from "../src/insights.mjs";

test("flags an approaching deadline", () => {
  const health = opportunityHealth(
    { status: "Ready", deadline: "2026-07-24", postedDate: "2026-07-01" },
    new Date("2026-07-21T12:00:00"),
  );
  assert.equal(health.label, "Due in 3d");
  assert.equal(health.tone, "danger");
});

test("flags old open listings without an urgent deadline", () => {
  const health = opportunityHealth(
    { status: "Watching", deadline: "", postedDate: "2026-06-01" },
    new Date("2026-07-21T12:00:00"),
  );
  assert.equal(health.label, "Listing may be stale");
});

test("calculates funnel conversion rates", () => {
  const metrics = funnelMetrics([
    { status: "Watching" },
    { status: "Applied" },
    { status: "Interviewing" },
    { status: "Offer" },
  ]);
  assert.deepEqual(metrics, {
    total: 4,
    applied: 3,
    interviewing: 2,
    offers: 1,
    applicationRate: 75,
    interviewRate: 67,
    offerRate: 50,
  });
});
