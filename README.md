# new_main_dashboard_v2

Next-generation OASUS dashboard. Replaces `new_main_dashboard` (React 18/Vite + FastAPI) step by step.

- Architecture, file layout, scripts and tooling follow the reference stack (Next.js frontend, Go backend).
- The UI follows a ciora.ai-inspired design system (own tokens, no copied brand assets).
- The migration blueprint (feature parity, phases, cutover) is still being written. Until it lands, this repo holds only
  its skeleton.

Planned layout (subject to the blueprint):

```
frontend/   Next.js app (Bun, Biome, Tailwind 4, shadcn, TanStack Query/Table)
backend/    Go API (gin, pgx, goose, problem+json, OpenAPI)
deploy/     Docker / compose for the VM
docs/       architecture, decisions, progress
```

The SQL load flow into the VM table `sst` (`new_main_dashboard/backend/migrations/`) stays where it is until the
blueprint decides on its new home.
