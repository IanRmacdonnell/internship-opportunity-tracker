import { RevisionConflictError } from "./mock-backend.mjs";

export function createHttpBackend({ baseUrl = "http://127.0.0.1:8787", token, fetchImpl = fetch }) {
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  return {
    async pull() {
      const response = await fetchImpl(`${baseUrl}/api/workspace`, { headers });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Workspace pull failed with ${response.status}.`);
      return response.json();
    },
    async push(workspace, expectedRevision = null) {
      const response = await fetchImpl(`${baseUrl}/api/workspace`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ workspace, expectedRevision }),
      });
      if (response.status === 409) {
        const conflict = await response.json();
        throw new RevisionConflictError(expectedRevision, conflict.actualRevision);
      }
      if (!response.ok) throw new Error(`Workspace push failed with ${response.status}.`);
      return response.json();
    },
    async previewMigration(workspace) {
      const response = await fetchImpl(`${baseUrl}/api/migrations/preview`, {
        method: "POST",
        headers,
        body: JSON.stringify({ workspace }),
      });
      if (!response.ok) throw new Error(`Migration preview failed with ${response.status}.`);
      return response.json();
    },
    async exportWorkspace() {
      const response = await fetchImpl(`${baseUrl}/api/export`, { headers });
      if (!response.ok) throw new Error(`Workspace export failed with ${response.status}.`);
      return response.json();
    },
    async deleteWorkspace() {
      const response = await fetchImpl(`${baseUrl}/api/workspace`, { method: "DELETE", headers });
      if (!response.ok) throw new Error(`Workspace deletion failed with ${response.status}.`);
      return response.json();
    },
  };
}
