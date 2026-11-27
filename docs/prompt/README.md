# docs/prompt/ - master prompts for this repo

| File | Use |
|---|---|
| [PROMPT-NEW-DASHBOARD-DEPLOY-PC.md](PROMPT-NEW-DASHBOARD-DEPLOY-PC.md) | CURRENT (2026-11-27). Launcher plus session blocks S0-S6 for the deployment-laptop sessions: P1 close-out, P2-P5, P6 cutover, P7 hardening. Every VM write is user-run (R16) |

How to use it:
1. Finish `docs/workspace/NEW-PC-SETUP.md` (a hub mirror), including its section 9 checks.
2. Open Claude Code in `<ROOT>/new_oasus_dashboard` and paste the launcher.
3. Run one session block per session, in order. A block counts as done only when `docs/PROGRESS.md` marks its phase DONE.

This folder is canonical for this repo's prompts. The hub keeps only a pointer file at
`docs/workspace/prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md`.
