# Opportunity OS

[![CI](https://github.com/IanRmacdonnell/internship-opportunity-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/IanRmacdonnell/internship-opportunity-tracker/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live-demo-6558e8)](https://ianrmacdonnell.github.io/internship-opportunity-tracker/)

A privacy-first internship opportunity tracker I built to support my own Summer 2027 search and turn scattered listings into a prioritized action system.

Instead of treating every listing equally, Opportunity OS scores each role using transparent decision factors—role fit, career signal, recency, urgency, and network strength—then surfaces the opportunities worth acting on first.

![Opportunity OS dashboard](assets/dashboard.png)

[Live demo](https://ianrmacdonnell.github.io/internship-opportunity-tracker/) · [60–90 second demo guide](docs/demo-guide.md)

## Architecture

```mermaid
flowchart LR
    UI["Spreadsheet-style opportunity workspace"] --> Logic["Scoring, imports, filters, and next actions"]
    Logic --> Workspace["Versioned workspace and event history"]
    Workspace --> Local["Local browser storage"]
    Workspace --> API["Mock or local HTTP sync"]
    Workspace --> Supabase["Supabase Auth + RLS"]
```

## Why I built it

Internship searches quickly become noisy: saved links, duplicate listings, different resume versions, unclear deadlines, and roles that look exciting but are not actually a strong fit. I wanted a tool that answers a more useful question than “What have I saved?”:

> What should I do next, and why?

## Features

- Weighted 100-point opportunity scoring
- Automatic priority tiers
- Search and status filtering
- Editable application pipeline
- Local browser persistence with `localStorage`
- JSON export for data portability
- CSV import with safe defaults and field normalization
- Deadline warnings and stale-listing detection
- Dense spreadsheet-style opportunity workspace
- Installable offline-first PWA shell
- Responsive dashboard UI
- Optional Supabase email/password authentication and multi-device sync
- Per-user row-level security and optimistic revision checks
- Synthetic demo data—no personal application information is committed

## Decision model

| Factor | Weight |
| --- | ---: |
| Role fit | 40% |
| Career signal | 20% |
| Posting recency | 15% |
| Timing and urgency | 15% |
| Referral or network edge | 10% |

The model is intentionally simple and explainable. It supports judgment rather than pretending to replace it.

## Run locally

```bash
npm install
npm run dev
```

Then open the local URL printed by Vite.

## Test and build

```bash
npm test
npm run build
```

## Backend modes

The application now stores data in a versioned workspace document rather than an unstructured browser array. It includes automatic v1 migration, revision numbers, opportunity timestamps, an append-only product event history, conflict detection, deterministic merging, and a storage-agnostic pull/push contract.

By default, the visible **Sync prototype** control uses a second browser store as a mock cloud. The same pull/push contract also supports a local HTTP integration server and Supabase.

Run the local HTTP integration backend in a second terminal:

```bash
npm run api
```

Then open `http://127.0.0.1:5173/?backend=http`. The API uses mock Bearer identities, isolates each user's workspace, rejects stale revisions, and provides a non-mutating migration preview. It is an integration prototype, not production authentication.

### Supabase authentication and sync

The versioned migration in `supabase/migrations/` is the authoritative hosted schema. It connects ownership to `auth.users`, enables RLS on every user-owned table, scopes policies to `authenticated`, explicitly grants Data API access, and rejects stale revisions atomically.

Copy `.env.example` to `.env.local`, then add the project URL and a **publishable** key:

```bash
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_replace_me
npm run dev
```

When configured, Supabase becomes the default backend. The app presents account creation, sign-in, sign-out, and authenticated synchronization controls. Never put a secret or service-role key in a `VITE_` variable.

For a reproducible local Supabase stack, install Docker and run:

```bash
npm run supabase:start
npm run supabase:reset
npm run supabase:test
```

To deploy, link a project, preview migrations with `supabase db push --dry-run`, then apply with `supabase db push`. Project creation still requires organization selection and explicit cost confirmation.

## CSV format

Import a CSV with `company` and `role` columns. Optional columns include `lane`, `status`, `posted_date`, `deadline`, `next_action`, `fit`, `prestige`, `recency`, `urgency`, and `network`.

```csv
company,role,lane,status,deadline,fit,next_action
Northstar Labs,APM Intern,Product,Ready,2026-08-01,9,Tailor resume and apply
```

### Google Sheets Target List bridge

Opportunity OS also recognizes CSV exports from the `Target List` tab in Ian's internship tracker. Export only that tab from Google Sheets, select **Import CSV**, and review the proposed changes before applying them.

The bridge deliberately imports only actionable rows: exact direct-application links, applications already in progress, confirmed open roles scoring at least 60, or rows with a real deadline. General company watchlist rows remain in Google Sheets. Repeat imports deduplicate by canonical application URL, refresh spreadsheet-owned research fields, and preserve the Opportunity OS status and next action. **Undo import** restores the opportunity set from immediately before the latest approved import.

Imported rows retain their Sheet score, priority tier, source-check date, and source attribution. Opportunity OS uses the imported score instead of inventing missing component scores.

## Live demo and quality gates

The repository includes GitHub Actions workflows that run the complete test/build suite and deploy the production bundle to GitHub Pages. The demo contains synthetic data only and stores edits locally in the browser.

## Privacy

This public repository contains only synthetic sample opportunities. Real application records, contacts, private company work, resumes, spreadsheets, and environment files are intentionally excluded.

## What I would build next

- Role-specific resume matching
- Calendar and email reminders
- Google Sheets synchronization
- Read-only automatic Target List synchronization after scheduled scans
- Reminder delivery with retry and idempotency
- A five-student pilot using consented, non-sensitive records

## Resume-ready description

> Built Opportunity OS, a privacy-first internship tracker for my Summer 2027 search that scores roles by fit, career signal, recency, urgency, and network strength, then organizes next actions in a spreadsheet-style workspace with tested local and Supabase-backed synchronization.

The implementation sequence is documented in [docs/backend-roadmap.md](docs/backend-roadmap.md).

## Technical notes

The project uses browser-native JavaScript modules with Vite for development and production bundling. The scoring logic is isolated and tested with Node's built-in test runner.
