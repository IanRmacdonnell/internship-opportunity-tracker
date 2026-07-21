# Opportunity OS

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

## Privacy

This public repository contains only synthetic sample opportunities. Real application records, contacts, private company work, resumes, spreadsheets, and environment files are intentionally excluded.

## What I would build next

- CSV/Google Sheets import with field mapping
- Role-specific resume matching
- Deadline reminders and stale-listing checks
- Application funnel analytics
- A small backend for encrypted multi-device sync

## Technical notes

The project uses browser-native JavaScript modules with Vite for development and production bundling. The scoring logic is isolated and tested with Node's built-in test runner.
