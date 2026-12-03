# Door Unit

A local-first home security system built for a Samsung Galaxy A03 door camera, running a Node.js server and a React admin console.

See [`SPEC.md`](./SPEC.md) for the full specification and [`impl_plan.md`](./impl_plan.md) (gitignored) for the phase-by-phase build plan.

## Repository layout

```
door-unit/
  packages/
    shared/       Protocol types and zod schemas (used by all three parts)
    server/       Part 1 — Fastify + ONNX inference server
    door-client/  Part 2 — Vanilla JS browser page (esbuild, Chrome on Android)
    console/      Part 3 — React SPA (Vite)
  models/         ML model files (downloaded by scripts/fetch-models.sh, not committed)
  fixtures/       Test frames (not committed — may contain faces)
  deploy/         Deployment scripts for Phase 10 (GCP e2-micro)
  docs/           Runbook, phone setup guide, deviations log
```

## Getting started (Phase 1 and beyond)

```bash
cp .env.example .env        # fill in DEV_ADMIN_PASSWORD
npm install
npm run check               # lint + typecheck + test
npm run dev                 # start server + console (after Phase 1)
```

## Phases

| Phase | Status | Description |
|---|---|---|
| 0 | ✅ | Scaffold, shared protocol schemas, tooling |
| 1 | pending | Local dev environment, test page, fake-door |
| 2–9 | pending | See impl_plan.md |
| 10 | owner only | GCP deployment |

## Notifications

This project uses **Telegram** for push notifications (configured in Phase 3).
