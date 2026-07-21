# Opportunity OS backend roadmap

## Foundation now implemented

The browser application uses a schema-versioned workspace with revisions, per-record timestamps, event history, migration from legacy data, and a mock backend contract. The prototype proves the boundary the eventual cloud service must support: authorized pull, deterministic merge, stale-write rejection, and preservation of product events.

## Next implementation slice

1. Define `users`, `workspaces`, `opportunities`, `opportunity_events`, `reminders`, and `imports` as relational tables.
2. Add email or OAuth authentication.
3. Enforce ownership at both the database and API layers.
4. Replace the mock adapter with an HTTP adapter while keeping the workspace tests unchanged.
5. Run legacy-to-cloud migration behind an explicit preview and backup step.
6. Add integration tests proving users cannot access another workspace.

## After the backend

- background reminder jobs with retry and idempotency;
- error monitoring, audit events, and tested backup restoration;
- account export, deletion, and retention controls;
- a five-user alpha followed by a four-week pilot;
- adoption, capture-time, retention, and reported-time-saved metrics;
- a browser capture tool only after the core sync loop is reliable.

## Exit criteria for the mock phase

- event names remain stable through a user pilot;
- merge behavior is understood and documented;
- migration never discards the v1 browser backup;
- an API adapter can replace the mock without changing UI business logic.
