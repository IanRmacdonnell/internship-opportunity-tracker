# Opportunity OS backend roadmap

## Foundation implemented

The browser application uses a schema-versioned workspace with revisions, per-record timestamps, event history, legacy-data migration, and a storage-agnostic backend contract. Browser, HTTP, and Supabase adapters implement that boundary.

The Supabase path includes email/password authentication, persisted sessions, `auth.uid()` ownership, explicit Data API grants, RLS on all exposed user tables, authenticated RPCs, append-only events, deterministic merge, stale-write rejection, export, and deletion. The schema is tracked as a CLI-generated migration.

## Cloud activation checklist

1. Link the Supabase connector and choose the organization that should own the project.
2. Review and explicitly confirm the quoted project cost.
3. Create a West Coast project, apply the migration, and run security and performance advisors.
4. Add the project URL and publishable key to local and GitHub build variables; never expose a service-role key.
5. Verify sign-up email redirects for localhost and GitHub Pages.
6. Run two-account isolation, revision-conflict, export, and deletion acceptance tests against the hosted project.
7. Back up each participant's browser workspace before first cloud sync.

## After the backend

- background reminder jobs with retry and idempotency;
- error monitoring, audit events, and tested backup restoration;
- account retention controls;
- a five-user alpha followed by a four-week pilot;
- adoption, capture-time, retention, and reported-time-saved metrics;
- a browser capture tool only after the core sync loop is reliable.

## Exit criteria for the hosted alpha

- two test accounts cannot read, mutate, or delete each other's data;
- every migration passes database tests and both advisor scans;
- auth redirects and email confirmation work on local and deployed URLs;
- browser backups remain recoverable after first sync;
- five consented students complete the pilot without storing unnecessary sensitive data.
