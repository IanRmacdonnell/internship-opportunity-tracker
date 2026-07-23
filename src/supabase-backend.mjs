import { RevisionConflictError } from "./mock-backend.mjs";

function assertResult(error, operation) {
  if (error) throw new Error(`${operation} failed: ${error.message}`);
}

export function createSupabaseBackend(client) {
  return {
    async pull() {
      const { data, error } = await client.rpc("pull_workspace");
      assertResult(error, "Workspace pull");
      return data ?? null;
    },
    async push(workspace, expectedRevision = null) {
      const { data, error } = await client.rpc("push_workspace", {
        p_workspace: workspace,
        p_expected_revision: expectedRevision,
      });
      assertResult(error, "Workspace push");
      if (data?.conflict) throw new RevisionConflictError(expectedRevision, data.actualRevision);
      return data?.workspace ?? workspace;
    },
    async exportWorkspace() {
      return { workspace: await this.pull() };
    },
    async deleteWorkspace() {
      const { data, error } = await client.rpc("delete_workspace");
      assertResult(error, "Workspace deletion");
      return { deleted: Boolean(data) };
    },
  };
}
