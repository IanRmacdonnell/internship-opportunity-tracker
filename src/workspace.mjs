export const WORKSPACE_SCHEMA_VERSION = 2;

function isoNow(now = new Date()) {
  return new Date(now).toISOString();
}

function clone(value) {
  return structuredClone(value);
}

export function normalizeOpportunity(opportunity, now = new Date()) {
  const timestamp = isoNow(now);
  return {
    ...clone(opportunity),
    id: String(opportunity.id),
    createdAt: opportunity.createdAt || timestamp,
    updatedAt: opportunity.updatedAt || timestamp,
  };
}

export function createWorkspace(opportunities = [], options = {}) {
  const timestamp = isoNow(options.now);
  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    workspaceId: options.workspaceId || crypto.randomUUID(),
    revision: Number(options.revision || 0),
    updatedAt: options.updatedAt || timestamp,
    lastSyncedAt: options.lastSyncedAt || null,
    opportunities: opportunities.map((item) => normalizeOpportunity(item, options.now)),
    events: clone(options.events || []),
  };
}

export function migrateStoredWorkspace(value, options = {}) {
  if (Array.isArray(value)) {
    return createWorkspace(value, {
      ...options,
      events: [{
        id: crypto.randomUUID(),
        type: "workspace.migrated",
        occurredAt: isoNow(options.now),
        metadata: { fromSchema: 1, opportunityCount: value.length },
      }],
    });
  }

  if (value && value.schemaVersion === WORKSPACE_SCHEMA_VERSION && Array.isArray(value.opportunities)) {
    return createWorkspace(value.opportunities, {
      ...value,
      events: value.events || [],
      now: options.now,
    });
  }

  return createWorkspace(options.fallback || [], options);
}

export function commitWorkspace(workspace, opportunities, event, now = new Date()) {
  const occurredAt = isoNow(now);
  const nextEvent = event ? {
    id: event.id || crypto.randomUUID(),
    type: event.type,
    opportunityId: event.opportunityId || null,
    occurredAt,
    metadata: clone(event.metadata || {}),
  } : null;

  return createWorkspace(opportunities, {
    ...workspace,
    revision: workspace.revision + 1,
    updatedAt: occurredAt,
    events: nextEvent ? [...workspace.events, nextEvent] : workspace.events,
    now,
  });
}

function newest(left, right) {
  return String(left.updatedAt || "").localeCompare(String(right.updatedAt || "")) >= 0 ? left : right;
}

export function mergeWorkspaces(local, remote, now = new Date()) {
  if (!remote) {
    const timestamp = isoNow(now);
    return createWorkspace(local.opportunities, {
      ...local,
      revision: local.revision + 1,
      updatedAt: timestamp,
      lastSyncedAt: timestamp,
      now,
    });
  }
  const byId = new Map();
  [...remote.opportunities, ...local.opportunities].forEach((item) => {
    byId.set(item.id, byId.has(item.id) ? newest(byId.get(item.id), item) : item);
  });
  const events = new Map([...remote.events, ...local.events].map((event) => [event.id, event]));
  const timestamp = isoNow(now);
  return createWorkspace([...byId.values()], {
    workspaceId: remote.workspaceId,
    revision: Math.max(local.revision, remote.revision) + 1,
    updatedAt: timestamp,
    lastSyncedAt: timestamp,
    events: [...events.values()].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)),
    now,
  });
}

export function pilotMetrics(workspace) {
  const eventTypes = workspace.events.reduce((counts, event) => {
    counts[event.type] = (counts[event.type] || 0) + 1;
    return counts;
  }, {});
  return {
    opportunityCount: workspace.opportunities.length,
    recordedActions: workspace.events.length,
    opportunitiesAdded: eventTypes["opportunity.created"] || 0,
    statusChanges: eventTypes["opportunity.status_changed"] || 0,
    imports: eventTypes["opportunity.imported"] || 0,
    lastSyncedAt: workspace.lastSyncedAt,
  };
}
