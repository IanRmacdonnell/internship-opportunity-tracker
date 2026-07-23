# Changelog

## Unreleased — Backend foundation prototype

- Consolidated the pipeline into a single spreadsheet-style Opportunities workspace.
- Fixed Add Opportunity cancellation and close controls so they dismiss and reset the form without creating a record.
- Removed application funnel analytics from the current interface and codebase.
- Added a Target List-aware Google Sheets CSV bridge with an approval preview.
- Added actionable-row filtering, canonical URL deduplication, score provenance, and one-click rollback.
- Preserved locally owned application status and next actions across repeat spreadsheet imports.
- Added multiline Google Sheets CSV parsing and synthetic Target List fixtures.
- Added a schema-versioned workspace and legacy-data migration.
- Added opportunity event history and pilot metrics.
- Added conflict-aware mock cloud synchronization and a visible sync control.
- Expanded tests for revisions, merging, migrations, and stale writes.
- Added a local HTTP API and browser adapter with mock Bearer identities.
- Added user-isolation, migration-preview, export, deletion, and conflict integration tests.
- Added a PostgreSQL schema with row-level security and idempotent reminder contracts.
- Expanded the suite to 32 tests plus a live two-account Supabase smoke test.

## 1.1.0 — Portfolio release

- Added CSV import with normalization and validation.
- Added deadline warnings and stale-listing detection.
- Added application funnel conversion analytics.
- Added an offline-first PWA shell.
- Expanded the suite to nine tests and added continuous integration.
- Added automated GitHub Pages deployment.

## 1.0.0

- Added the explainable opportunity scoring model, prioritized pipeline, local persistence, and JSON export.
