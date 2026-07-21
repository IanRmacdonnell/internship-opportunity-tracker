import test from "node:test";
import assert from "node:assert/strict";
import { createOpportunityApi } from "../server/mock-api.mjs";
import { createHttpBackend } from "../src/http-backend.mjs";
import { createWorkspace } from "../src/workspace.mjs";

async function withApi(callback) {
  const server = createOpportunityApi();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try { await callback(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve) => server.close(resolve)); }
}

const opportunity = { id: "opp-1", company: "Northstar", role: "PM Intern", status: "Watching", factors: {} };

test("HTTP adapter persists and retrieves an authorized workspace", async () => {
  await withApi(async (baseUrl) => {
    const backend = createHttpBackend({ baseUrl, token: "user-one" });
    const workspace = createWorkspace([opportunity], { workspaceId: "workspace-one", revision: 1 });
    await backend.push(workspace);
    assert.equal((await backend.pull()).workspaceId, "workspace-one");
  });
});

test("workspaces are isolated by authenticated user", async () => {
  await withApi(async (baseUrl) => {
    const first = createHttpBackend({ baseUrl, token: "user-one" });
    const second = createHttpBackend({ baseUrl, token: "user-two" });
    await first.push(createWorkspace([opportunity], { workspaceId: "private-workspace" }));
    assert.equal(await second.pull(), null);
  });
});

test("HTTP backend rejects stale writes", async () => {
  await withApi(async (baseUrl) => {
    const backend = createHttpBackend({ baseUrl, token: "user-one" });
    const workspace = createWorkspace([opportunity], { workspaceId: "workspace-one", revision: 3 });
    await backend.push(workspace);
    await assert.rejects(() => backend.push(workspace, 2), /expected 2, received 3/);
  });
});

test("migration preview reports additions without mutating the server", async () => {
  await withApi(async (baseUrl) => {
    const backend = createHttpBackend({ baseUrl, token: "user-one" });
    const workspace = createWorkspace([opportunity], { workspaceId: "workspace-one" });
    const preview = await backend.previewMigration(workspace);
    assert.equal(preview.additions, 1);
    assert.equal(preview.requiresConfirmation, true);
    assert.equal(await backend.pull(), null);
  });
});

test("users can export and delete only their own workspace", async () => {
  await withApi(async (baseUrl) => {
    const first = createHttpBackend({ baseUrl, token: "user-one" });
    const second = createHttpBackend({ baseUrl, token: "user-two" });
    await first.push(createWorkspace([opportunity], { workspaceId: "workspace-one" }));
    const exported = await first.exportWorkspace();
    assert.equal(exported.workspace.workspaceId, "workspace-one");
    assert.equal(await second.pull(), null);
    assert.equal((await first.deleteWorkspace()).deleted, true);
    assert.equal(await first.pull(), null);
  });
});

test("relational schema enables row security on every user-owned table", async () => {
  const { readFile } = await import("node:fs/promises");
  const schema = await readFile(new URL("../server/schema.sql", import.meta.url), "utf8");
  for (const table of ["workspaces", "opportunities", "opportunity_events", "reminders", "imports"]) {
    assert.match(schema, new RegExp(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`, "i"));
  }
  assert.match(schema, /idempotency_key text NOT NULL UNIQUE/i);
});
