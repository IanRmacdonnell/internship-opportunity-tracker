import test from "node:test";
import assert from "node:assert/strict";
import { commitWorkspace, createWorkspace, mergeWorkspaces, migrateStoredWorkspace, pilotMetrics } from "../src/workspace.mjs";
import { createMemoryBackend, RevisionConflictError, syncWorkspace } from "../src/mock-backend.mjs";

const NOW = new Date("2026-07-21T12:00:00Z");
const opportunity = { id: "opp-1", company: "Northstar", role: "PM Intern", status: "Watching", factors: {} };

test("migrates legacy opportunity arrays into a versioned workspace", () => {
  const workspace = migrateStoredWorkspace([opportunity], { now: NOW, workspaceId: "workspace-1" });
  assert.equal(workspace.schemaVersion, 2);
  assert.equal(workspace.opportunities.length, 1);
  assert.equal(workspace.events[0].type, "workspace.migrated");
});

test("records product events with each committed workspace revision", () => {
  const workspace = createWorkspace([opportunity], { now: NOW, workspaceId: "workspace-1" });
  const next = commitWorkspace(workspace, workspace.opportunities, { type: "opportunity.status_changed", opportunityId: "opp-1" }, NOW);
  assert.equal(next.revision, 1);
  assert.equal(next.events[0].type, "opportunity.status_changed");
  assert.equal(pilotMetrics(next).statusChanges, 1);
});

test("merges records using the newest opportunity update", () => {
  const local = createWorkspace([{ ...opportunity, status: "Applied", updatedAt: "2026-07-21T11:00:00Z" }], { now: NOW, workspaceId: "w", revision: 2 });
  const remote = createWorkspace([{ ...opportunity, status: "Interviewing", updatedAt: "2026-07-21T11:30:00Z" }], { now: NOW, workspaceId: "w", revision: 3 });
  const merged = mergeWorkspaces(local, remote, NOW);
  assert.equal(merged.opportunities[0].status, "Interviewing");
  assert.equal(merged.revision, 4);
});

test("adopts the remote workspace identity on a second device", () => {
  const local = createWorkspace([opportunity], { now: NOW, workspaceId: "local-device" });
  const remote = createWorkspace([opportunity], { now: NOW, workspaceId: "cloud-workspace", revision: 2 });
  assert.equal(mergeWorkspaces(local, remote, NOW).workspaceId, "cloud-workspace");
});

test("synchronizes a local workspace through the backend contract", async () => {
  const local = createWorkspace([opportunity], { now: NOW, workspaceId: "w" });
  const backend = createMemoryBackend();
  const synced = await syncWorkspace(local, backend, NOW);
  assert.equal((await backend.pull()).workspaceId, "w");
  assert.equal(synced.lastSyncedAt, NOW.toISOString());
});

test("detects stale writes instead of silently overwriting remote changes", async () => {
  const initial = createWorkspace([opportunity], { now: NOW, workspaceId: "w", revision: 2 });
  const backend = createMemoryBackend(initial);
  await assert.rejects(() => backend.push(initial, 1), RevisionConflictError);
});
