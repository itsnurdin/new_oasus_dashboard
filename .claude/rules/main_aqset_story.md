# Repo Rules - new_main_aqset_story (System C, Set Story engine) - shared knowledge base

> Shared rule (canonical in the hub `new_main_crypto/.claude/rules/`, mirrored by
> `tools/workspace/sync_workspace_docs.py`). Detail and every binding user decision: `new_main_aqset_story/docs/DECISIONS.md`
> (moved from its `CLAUDE.md` 2026-11-12), `aqset_story/config/thresholds.py` and `docs/spec/SPEC.md` section (g) there. Remote: `itsnurdin/new_main_aqset_story-` (note the trailing dash).

## Role
- Pure-Python engine (started 2026-11-02, replaces the Flink design in `new_main_aqset` for the Set Story):
  consumes the 6 per-chart Single Story CSVs of System B (peth, pbtc, fxeth, fxbtc, aeth, abtc) and writes the
  15-column rows (13 + `max_cap`, `max_cap_cum`) of the dashboard table `sst` (Crypto Set Story page) to a LOCAL csv.
- It never writes to the VM. VM loads are SQL migrations in `new_main_dashboard/backend/migrations/`
  (runbook `docs/workspace/Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`).

## Sources of truth (user, 2026-11-02)
- **Logic = Lucid** "Copy of Horokono" (document id `7d4d5eba-4df4-4540-b1e5-6b31e9859e7c`); live export in
  `docs/spec/lucid/` (`stage5_setstory.md` = Set Story). Every rule cites its Lucid block id.
- **gsheet** "packages mvp" tab `sept 2026`, right-hand Story-Actions table = EXAMPLES of results only
  (`docs/spec/examples/sheet_set_story_actions_sept2026.csv`), never the rule source.
- Fields are computed in C; B delivers per-chart labels + state only.

## Run (from the repo root; paths relative, the workspace root differs per PC)
```bash
py -3.10 -m aqset_story --b-dir ../new_main_crypto/data_source/rows_sept_nmc_newaq_full_B --out out/c_<day>.csv \
    --from "2026-09-08 17:00" --to "2026-09-09 16:59"            # Linux/macOS: python3.10 -m aqset_story ...
py -3.10 -m pytest tests -q                                       # full suite (golden fixtures g1-g5 included)
py -3.10 -m aqset_story.tools.golden_report --out docs/reports/golden_report.md
```
- Set counter hardcodes: `../new_main_crypto/data_source/gsheet_packages_mvp/set_story_hardcodes.csv`
  (`scope` = `counter` | `label` | `time` | `drop`; `time` moves an MCE event to `hc_time`, `drop` removes it (`--> HC Set=0`), 2026-11-16), found next to `--b-dir`, or `--hardcodes <csv>` / `--no-hardcodes`.
- "Original" runs (no single-story HC in B, no Set HC): B replayed without `single_story_hardcodes.csv` into
  `../new_main_crypto/data_source/_regen/rows_sept_B_noHC/` (gitignored, regenerate - see the runbook) + `--no-hardcodes`.

## Output grammar (binding, 2026-11-11)
- Every outcome token: `<pass|fail> <ACTION> - {tag}`, ACTION = `contract/tokens.action_of(tag)`:
  RTQ / btSP / atSP / RT / IQ / InV / interrupt / eGVA / FrA. Examples: `pass RTQ - {nonP-0SP.RTQ-3or3}`,
  `pass btSP - {AQH.btSP-2}`, `pass interrupt - {SVA.3-1regSVA}`, `fail RT - {RT Scan}`.
- Only `{MaxCap +V}` / `{InV MaxCap +Vp}` stay plain. No `invalid-` prefix. Glossary is computed, never hardcoded.
- Polarity: interrupter that takes = pass; holder that loses = fail; SV_KEEP holder = pass; ISO/void interrupter = fail.
- RT Scan is its own stage (RT -> RTQ -> btSP -> atSP); class box Win / Draw / CSP Share = pass, Lose = fail (AMB-117).

## Engine conventions
- Trading day 17:00 -> 17:00; PreZone 17:00-00:59, PostZone 01:00-16:59. `#Set=N` per trading day across all 6 charts.
- Engine order = `aqset_story/engine/order.py`; every ambiguous default is an `AMB_nn_*` constant in
  `aqset_story/config/thresholds.py` (PROPOSED / DECIDED status in `docs/spec/SPEC.md`).
- Tests cite the Lucid block id; TDD per rule. Golden fixtures `tests/fixtures/golden/g1..g5.json` (g5 = derived from B).
- Raw A rows and B output are read-only inputs.

## Related
- `sst-set-story.md` (dashboard naming standard), `workspace-ssot.md`, `server-access.md` (R16)
