# `docs/workspace/prompt/` - Master prompts

Last verified: 2026-11-12

## Purpose
Master prompts that drive sessions. `NEXT-SESSION-MASTER-PROMPT.md` is the current starter prompt (any PC, 2026-11-12); the
other prompts drove the earlier documentation, refactor and parity phases and are kept as history. Part of the OASUS
workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by
`tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`;
`main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the six OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `NEXT-SESSION-MASTER-PROMPT.md` | file | CURRENT: launcher + full instructions to start or continue the OASUS deployment on any PC |
| `PROMPT-NEW-DASHBOARD-DEPLOY-PC.md` | file | CURRENT (new dashboard, 2026-11-27): launcher + session blocks S0-S6 for `new_oasus_dashboard` P1 close-out to P7 on the deployment PC (VM writes user-run) |
| `PROMPT-GOLD-PROD-FIX-SESSION.md` | file | CURRENT (fix track 2026-11-20): launcher + session blocks S1-S15 to bring A / B / C to the gold production standard |
| `MASTER-PROMPT-GOLD-PROD-FIX-ANY-PC.md` | file | CURRENT (fix track, any PC): full master prompt with context, repo paths, pull + sync first, baseline, per-package fix loop, gates, stop conditions, cross-PC hand-off |
| `MASTER-ULTIMATE-100PCT-PARITY-AND-OOP.md` | file | Historical: main_crypto 100% parity (6 pairs) + OOP refactor |
| `prompt-1-full-docs-main-A-HLOC.md` | file | Historical: full documentation of System A |
| `prompt-2-refactor-AQ-single.md` | file | Historical: refactor AQ Single Story (System B) |
| `prompt-3-flink-system-C.md` | file | Historical: AQ Flink System C development |
| `prompt-4-100pct-parity-main-crypto.md` | file | Historical: 100% parity + refactor vs reference (May 2025) |

## How it is used / entry points
- New session: paste the launcher of `NEXT-SESSION-MASTER-PROMPT.md` (after `../START-HERE.md`).
- The historical prompts carry a HISTORICAL / SUPERSEDED banner; read them for background only.

## Conventions
- One current starter prompt; when it is replaced, banner the old one as historical instead of deleting it.
- Edit only the hub copy (`new_main_crypto/docs/workspace/prompt/`), then run `sync_workspace_docs.py --apply`; edits made in
  a mirror are not synced back.

## Related
- `../ECC/PROMPTS.md`
- `../START-HERE.md`
- Earlier laptop-2 prompt (superseded): `<ROOT>/new_main_crypto/docs/ops/MASTER-PROMPT-SEPT2026-LAPTOP2.md` (hub repo docs, not mirrored)
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
