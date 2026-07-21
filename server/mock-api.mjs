import http from "node:http";
import { fileURLToPath } from "node:url";
import { previewMigration } from "../src/migration.mjs";

function json(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS",
  });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new Error("Request body is too large.");
  }
  return raw ? JSON.parse(raw) : {};
}

function authenticatedUser(req) {
  const match = /^Bearer\s+([a-zA-Z0-9_-]{3,80})$/.exec(req.headers.authorization || "");
  return match?.[1] || null;
}

export function createOpportunityApi(seedByUser = {}) {
  const workspaces = new Map(Object.entries(seedByUser).map(([userId, workspace]) => [userId, structuredClone(workspace)]));
  return http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") return json(res, 204, {});
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (req.method === "GET" && url.pathname === "/api/health") return json(res, 200, { ok: true, service: "opportunity-os-api" });
    const userId = authenticatedUser(req);
    if (!userId) return json(res, 401, { error: "A valid Bearer user token is required." });
    try {
      if (req.method === "GET" && url.pathname === "/api/workspace") {
        const workspace = workspaces.get(userId);
        return workspace ? json(res, 200, workspace) : json(res, 404, { error: "Workspace not found." });
      }
      if (req.method === "GET" && url.pathname === "/api/export") {
        const workspace = workspaces.get(userId);
        return workspace ? json(res, 200, { schemaVersion: "1.0", exportedAt: new Date().toISOString(), workspace }) : json(res, 404, { error: "Workspace not found." });
      }
      if (req.method === "DELETE" && url.pathname === "/api/workspace") {
        const deleted = workspaces.delete(userId);
        return json(res, 200, { deleted });
      }
      if (req.method === "PUT" && url.pathname === "/api/workspace") {
        const { workspace, expectedRevision } = await readBody(req);
        if (!workspace?.workspaceId || !Array.isArray(workspace.opportunities)) return json(res, 400, { error: "A valid workspace is required." });
        const current = workspaces.get(userId);
        if (current && expectedRevision !== null && expectedRevision !== current.revision) {
          return json(res, 409, { error: "revision_conflict", actualRevision: current.revision });
        }
        workspaces.set(userId, structuredClone(workspace));
        return json(res, 200, workspace);
      }
      if (req.method === "POST" && url.pathname === "/api/migrations/preview") {
        const { workspace } = await readBody(req);
        if (!workspace?.workspaceId) return json(res, 400, { error: "A valid workspace is required." });
        return json(res, 200, previewMigration(workspace, workspaces.get(userId) || null));
      }
      return json(res, 404, { error: "Route not found." });
    } catch (error) {
      return json(res, 400, { error: error.message });
    }
  });
}

const currentFile = fileURLToPath(import.meta.url);
const entryFile = process.argv[1] ? fileURLToPath(new URL(`file:///${process.argv[1].replaceAll("\\", "/")}`)) : "";
if (currentFile === entryFile) {
  const port = Number(process.env.PORT || 8787);
  createOpportunityApi().listen(port, "127.0.0.1", () => console.log(`Opportunity OS API running at http://127.0.0.1:${port}`));
}
