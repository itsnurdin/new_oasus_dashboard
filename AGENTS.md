# AGENTS.md

Instructions for any coding agent (Claude Code, Codex, others) working in this repo.

1. Read [CLAUDE.md](CLAUDE.md) first. Its OASUS hard rules (R16 VM read-only, R4 no secrets, R1 no attribution, R7 no
   destructive operations, R17 generic paths, "nothing hide", tokens verbatim) bind every agent.
2. `web/` runs Next.js 16. This is NOT the Next.js you know: APIs, conventions and file names differ from older training
   data (`middleware.ts` is `proxy.ts`; `params` and `searchParams` are Promises). Read the relevant guide in
   `web/node_modules/next/dist/docs/` before writing web code. In this monorepo the `next` package is only visible from
   `web/`. `next dev` may re-add its own agent block to `web/AGENTS.md`; keep it.
3. `api/` is a Go modular monolith that owns no table. Never add a migration, a write query or a `Migrate()` call.
4. The contract is `contracts/openapi.yaml`. Change it first, then the code, then regenerate the web types.
5. Run `make check test fixtures-verify` (or the recipe commands by hand) before you report a change as done, and
   report the exact result lines.
6. Never run `deploy/scripts/*.sh`, `docker compose` against the VM, or any command over SSH that writes. Prepare the
   change; the user runs it.
