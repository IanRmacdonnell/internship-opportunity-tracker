import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseBackend } from "../src/supabase-backend.mjs";
import { readSupabaseConfig } from "../src/supabase-client.mjs";

test("Supabase backend pulls and pushes through authenticated RPCs", async () => {
  const calls = [];
  const workspace = { workspaceId: "w", revision: 2 };
  const client = { async rpc(name, args) {
    calls.push([name, args]);
    if (name === "pull_workspace") return { data: workspace, error: null };
    return { data: { ok: true, workspace }, error: null };
  } };
  const backend = createSupabaseBackend(client);
  assert.deepEqual(await backend.pull(), workspace);
  assert.deepEqual(await backend.push(workspace, 1), workspace);
  assert.deepEqual(calls[1], ["push_workspace", { p_workspace: workspace, p_expected_revision: 1 }]);
});

test("Supabase backend surfaces revision conflicts", async () => {
  const client = { async rpc() { return { data: { conflict: true, actualRevision: 5 }, error: null }; } };
  await assert.rejects(() => createSupabaseBackend(client).push({ revision: 4 }, 4), /expected 4, received 5/);
});

test("Supabase configuration requires a URL and publishable key", () => {
  assert.equal(readSupabaseConfig({}).configured, false);
  assert.equal(readSupabaseConfig({ VITE_SUPABASE_URL: "https://example.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" }).configured, true);
});

test("Supabase migration uses auth ownership, RLS roles, and explicit grants", async () => {
  const { readFile, readdir } = await import("node:fs/promises");
  const files = await readdir(new URL("../supabase/migrations/", import.meta.url));
  const schema = await readFile(new URL(`../supabase/migrations/${files[0]}`, import.meta.url), "utf8");
  for (const table of ["workspaces", "opportunities", "opportunity_events", "reminders", "imports"]) {
    assert.match(schema, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }
  assert.match(schema, /to authenticated/i);
  assert.match(schema, /auth\.uid\(\)/i);
  assert.match(schema, /grant select, insert, update, delete/i);
  assert.doesNotMatch(schema, /raw_user_meta_data|user_metadata/i);
});
