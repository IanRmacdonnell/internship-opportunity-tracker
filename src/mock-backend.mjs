import { mergeWorkspaces } from "./workspace.mjs";

export class RevisionConflictError extends Error {
  constructor(expected, actual) {
    super(`Remote revision changed: expected ${expected}, received ${actual}.`);
    this.name = "RevisionConflictError";
  }
}

export function createMemoryBackend(initialWorkspace = null) {
  let remote = initialWorkspace ? structuredClone(initialWorkspace) : null;
  return {
    async pull() {
      return remote ? structuredClone(remote) : null;
    },
    async push(workspace, expectedRevision = null) {
      if (remote && expectedRevision !== null && remote.revision !== expectedRevision) {
        throw new RevisionConflictError(expectedRevision, remote.revision);
      }
      remote = structuredClone(workspace);
      return structuredClone(remote);
    },
  };
}

export function createStorageBackend(storage, key = "opportunity-os-mock-cloud-v1") {
  return {
    async pull() {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    },
    async push(workspace, expectedRevision = null) {
      const current = await this.pull();
      if (current && expectedRevision !== null && current.revision !== expectedRevision) {
        throw new RevisionConflictError(expectedRevision, current.revision);
      }
      storage.setItem(key, JSON.stringify(workspace));
      return structuredClone(workspace);
    },
  };
}

export async function syncWorkspace(local, backend, now = new Date()) {
  const remote = await backend.pull();
  const merged = mergeWorkspaces(local, remote, now);
  await backend.push(merged, remote?.revision ?? null);
  return merged;
}
