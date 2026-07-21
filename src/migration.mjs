export function previewMigration(localWorkspace, remoteWorkspace) {
  const remoteById = new Map((remoteWorkspace?.opportunities || []).map((item) => [item.id, item]));
  const localById = new Map(localWorkspace.opportunities.map((item) => [item.id, item]));
  let additions = 0;
  let localUpdates = 0;
  let remoteUpdates = 0;
  let unchanged = 0;
  for (const local of localWorkspace.opportunities) {
    const remote = remoteById.get(local.id);
    if (!remote) additions += 1;
    else if (JSON.stringify(local) === JSON.stringify(remote)) unchanged += 1;
    else if (String(local.updatedAt || "") > String(remote.updatedAt || "")) localUpdates += 1;
    else remoteUpdates += 1;
  }
  return {
    localRevision: localWorkspace.revision,
    remoteRevision: remoteWorkspace?.revision ?? null,
    additions,
    localUpdates,
    remoteUpdates,
    unchanged,
    remoteOnly: [...remoteById.keys()].filter((id) => !localById.has(id)).length,
    requiresConfirmation: additions + localUpdates > 0,
  };
}
