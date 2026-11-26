# new_main_dashboard_v2 — CLAUDE.md

New OASUS dashboard (replaces `new_main_dashboard`). Workspace onboarding lives in the hub:
`../new_main_crypto/docs/workspace/START-HERE.md` (read it first).

Rules for this repo:
- Shared workspace rules apply: R16 (VM read-only), R4 (no secrets), R1 (no Claude attribution; push only with approval), R17
  (no machine-specific absolute paths).
- The reference repos (mars-frontend, mars-backend) are used ONLY for architecture, components, files, scripts, tech and
  tooling. Do not copy their domain code, brand or secrets.
- The UI follows a ciora.ai-inspired token set. Do not copy ciora.ai logos, copy or trademarks.
- Until cutover, the live dashboard and the `sst` SQL migrations stay in `new_main_dashboard`.
