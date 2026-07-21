# Opportunity OS

[![CI](https://github.com/IanRmacdonnell/internship-opportunity-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/IanRmacdonnell/internship-opportunity-tracker/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live-demo-6558e8)](https://ianrmacdonnell.github.io/internship-opportunity-tracker/)

A privacy-first internship opportunity tracker that turns a scattered job search into a prioritized action system.

Instead of treating every listing equally, Opportunity OS scores each role using transparent decision factors—role fit, career signal, recency, urgency, and network strength—then surfaces the opportunities worth acting on first.

![Opportunity OS dashboard](assets/dashboard.png)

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
- Application-to-interview-to-offer funnel analytics
- Installable offline-first PWA shell
- Responsive dashboard UI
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

## Local backend prototype

The application now stores data in a versioned workspace document rather than an unstructured browser array. It includes automatic v1 migration, revision numbers, opportunity timestamps, an append-only product event history, conflict detection, deterministic merging, and a storage-agnostic pull/push contract.

The visible **Sync prototype** control uses a second browser store as a mock cloud. This lets the migration, event vocabulary, and sync rules mature before the same adapter boundary is connected to authentication and PostgreSQL.

Run the local HTTP integration backend in a second terminal:

```bash
npm run api
```

Then open `http://127.0.0.1:5173/?backend=http`. The API uses mock Bearer identities, isolates each user's workspace, rejects stale revisions, and provides a non-mutating migration preview. It is an integration prototype, not production authentication.

`server/schema.sql` defines the production-facing PostgreSQL contract for users, workspaces, opportunities, events, reminders, and imports. Every user-owned table enables row-level security, while reminder jobs use unique idempotency keys. The mock API also exercises user-scoped export and deletion before a hosted service is selected.

## CSV format

Import a CSV with `company` and `role` columns. Optional columns include `lane`, `status`, `posted_date`, `deadline`, `next_action`, `fit`, `prestige`, `recency`, `urgency`, and `network`.

```csv
company,role,lane,status,deadline,fit,next_action
Northstar Labs,APM Intern,Product,Ready,2026-08-01,9,Tailor resume and apply
```

## Live demo and quality gates

The repository includes GitHub Actions workflows that run the complete test/build suite and deploy the production bundle to GitHub Pages. The demo contains synthetic data only and stores edits locally in the browser.

## Privacy

This public repository contains only synthetic sample opportunities. Real application records, contacts, private company work, resumes, spreadsheets, and environment files are intentionally excluded.

## What I would build next

- Role-specific resume matching
- Calendar and email reminders
- Google Sheets synchronization
- A small backend for encrypted multi-device sync

The implementation sequence is documented in [docs/backend-roadmap.md](docs/backend-roadmap.md).

## Technical notes

The project uses browser-native JavaScript modules with Vite for development and production bundling. The scoring logic is isolated and tested with Node's built-in test runner.
