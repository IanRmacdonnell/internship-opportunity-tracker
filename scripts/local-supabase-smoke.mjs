import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseBackend } from "../src/supabase-backend.mjs";
import { createWorkspace } from "../src/workspace.mjs";

function localConfig() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY) {
    return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY };
  }
  const output = execSync("npx supabase status -o env", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const value = (name) => output.match(new RegExp(`^${name}=(?:"([^"]+)"|(.+))$`, "m"))?.slice(1).find(Boolean);
  return { url: value("API_URL"), key: value("PUBLISHABLE_KEY") };
}

const { url, key } = localConfig();
if (!url || !key) throw new Error("Start Supabase locally or provide SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.");

const suffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const password = `Local-${crypto.randomUUID()}-A1!`;
const clients = ["a", "b"].map(() => createClient(url, key));

for (const [index, client] of clients.entries()) {
  const { error } = await client.auth.signUp({ email: `opportunity-${index}-${suffix}@example.com`, password });
  assert.equal(error, null);
}

const backends = clients.map(createSupabaseBackend);
const sharedOpportunity = {
  id: "shared-sample-id",
  company: "Pilot Company",
  role: "Intern",
  lane: "Product",
  status: "Watching",
  factors: { fit: 8, prestige: 7, recency: 8, urgency: 6, network: 3 },
  nextAction: "Review",
};

const workspaces = ["alpha", "beta"].map((name) => createWorkspace(
  [{ ...sharedOpportunity, company: `Pilot ${name}` }],
  { workspaceId: `workspace-${name}-${suffix}`, revision: 1 },
));

await backends[0].push(workspaces[0]);
await backends[1].push(workspaces[1]);
assert.equal((await backends[0].pull()).opportunities[0].company, "Pilot alpha");
assert.equal((await backends[1].pull()).opportunities[0].company, "Pilot beta");

for (const [index, client] of clients.entries()) {
  const { data, error } = await client.from("workspaces").select("workspace_id, owner_user_id");
  assert.equal(error, null);
  assert.equal(data.length, 1);
  assert.equal(data[0].workspace_id, workspaces[index].workspaceId);
}

await assert.rejects(() => backends[0].push({ ...workspaces[0], revision: 2 }, 0), /expected 0, received 1/);
const { error: eventMutationError } = await clients[0]
  .from("opportunity_events")
  .update({ occurred_at: new Date().toISOString() })
  .eq("workspace_id", workspaces[0].workspaceId);
assert.match(eventMutationError?.message || "", /permission denied/i);
assert.equal((await backends[0].deleteWorkspace()).deleted, true);
assert.equal(await backends[0].pull(), null);
assert.equal((await backends[1].pull()).workspaceId, workspaces[1].workspaceId);

await Promise.all(clients.map((client) => client.auth.signOut()));
console.log("Local Supabase auth, RLS isolation, conflict, and deletion smoke test passed.");
