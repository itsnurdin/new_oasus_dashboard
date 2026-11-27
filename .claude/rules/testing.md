# Testing Rules (MANDATORY — every session, every repo touched)

> Shared rule: canonical copy in the hub `new_main_crypto/.claude/rules/`, mirrored into every OASUS repo. Commands run from the
> repo root; Windows uses `py -3.10`, Linux/macOS `python3.10`. Rewritten 2026-11-12 for the five-repo layout; `new_oasus_dashboard` added 2026-11-27.

A session is not complete until the test ladder for each touched repo has run. Report pass/fail/skip counts in the session
entry (`docs/workspace/ECC/PROGRESS.md` and the repo's `docs/PROGRESS.md`) or a `docs/test-reports/<date>-<scope>.md`.

## Test Ladder (run in order; stop and fix on failure)
1. **Unit tests** — fast, isolated
2. **Integration / integrity tests** — cross-module, data integrity, golden fixtures
3. **Parity tests** — behaviour vs reference (System A/B: legacy code is the spec, R5; System C: Lucid + golden examples)
4. **Pipeline smoke** — end-to-end on static data (when pipeline code was touched)

## Per-repo commands
### `new_main_crypto` (System A + hub tools)
```bash
py -3.10 -m pytest tests -q -p no:cacheprovider                    # oracle-dependent tests skip/fail without reference_main_crypto2 (not on GitHub)
py -3.10 -m pytest tests/unit/repo_guards/test_workspace_tools.py -q            # hub sync/bootstrap tools
py -3.10 pipeline/sept_runners/gen_full_columns_csv.py peth --out <scratch>/b   # smoke: B replay of one pair (compare with data_source/rows_sept_nmc_newaq_full_B)
```
### `new_main_aqsingle` (System B)
```bash
py -3.10 -m pytest tests -q -p no:cacheprovider                    # oracle tests skip without the legacy references
# after a B logic change: rerun the Sept replay from repo A and the sheet check
#   (Git Bash) PYTHON="py -3.10" ../new_main_crypto/pipeline/sept_runners/refresh_sept45_check.sh
```
### `new_main_aqset_story` (System C, Set Story)
```bash
py -3.10 -m pytest tests -q -p no:cacheprovider                    # unit + golden g1..g5; real-data tests need the sibling repo A or AQSET_B_DIR
py -3.10 -m aqset_story.tools.golden_report --out docs/reports/golden_report.md  # golden report vs the sheet examples
py -3.10 -m aqset_story --b-dir ../new_main_crypto/data_source/rows_sept_nmc_newaq_full_B --out out/smoke.csv --from "2026-09-05 17:00" --to "2026-09-06 16:59"
```
### `new_main_dashboard`
```bash
cd backend/migrations && py -3.10 -m pytest -q -p no:cacheprovider   # SST generators, audits, gen_sst_from_c.py
py -3.10 -m pytest backend/tests -q                                   # backend API - only when backend/tests exists (none yet, 2026-11-13)
docker compose -f docker-compose.local.yml up -d --build              # local CSV viewer smoke (ports 3100/8100)
```
### `new_oasus_dashboard` (dashboard-v2)
Source: `../new_oasus_dashboard/CLAUDE.md` section 5 and its `Makefile`. `make` may be missing on Windows: run the recipes by hand.
```bash
make check && make test                                               # web: biome + tsc, vitest; api: gofmt + vet + golangci-lint, go test -race -cover
cd web && bun run check && bun run typecheck && bun run test         # manual web ladder
docker run --rm -v "<ROOT>/new_oasus_dashboard/api:/src" -w /src -e GOFLAGS=-buildvcs=false golang:1.27.4-trixie go test -race -cover ./...   # api tests in a container (= make test-api-docker; Windows Smart App Control can block self-built test binaries)
node scripts/verify-fixtures.mjs                                      # golden fixtures vs openapi.yaml (= make fixtures-verify; counts must equal the dated snapshot in contracts/fixtures/v1/INDEX.json)
```
Also `make contract` (openapi lint + type generation, no diff allowed). Tests never touch the VM.

### `new_main_aqset` (legacy Flink design)
```bash
py -3.10 -m pytest tests -q -x                                        # known import issue KP-001; reference only
py -3.10 -m pytest tests -q -p no:cacheprovider --continue-on-collection-errors   # full baseline (set COVERAGE_CORE=pytrace on Windows)
```
Baseline 2026-11-13 (Windows, Python 3.10): `-x` stops at the first collection error, `cannot import name 'BTSPvGVAHandler'`
(`tests/unit/business_logic/test_btsp_vgva_phase1.py`), besides KP-001; without `-x` pytest stops with "Interrupted: 13 errors
during collection" (also missing `psycopg2`, unregistered markers `flink` / `multi_task`); with `--continue-on-collection-errors`
226 passed, 180 failed, 27 errors. Legacy reference repo: these failures are known, not a regression of a session.

## Rules
1. **TDD for new logic:** test first (RED) -> implement (GREEN) -> refactor. 80%+ coverage target for new modules.
2. **Fix implementation, not tests** — unless the test is provably wrong vs the spec (reference code for A/B, Lucid for C).
3. **Scoped claims:** every parity / match number states dataset, row count and command (L-157).
4. **Never weaken a parity or golden test to make it pass.** If the reference or the sheet is the cause, file a finding and ask.
5. New bug fixed -> regression test in the same session.
6. A VM load is verified separately (`docs/workspace/DEPLOYMENT-CHECKLIST.md` gate 4); tests never touch the VM.
