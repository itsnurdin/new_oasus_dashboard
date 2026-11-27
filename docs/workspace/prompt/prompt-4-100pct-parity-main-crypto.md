# MASTER PROMPT — 100% Parity + Gold-Standard Refactor: main_crypto vs reference_main_crypto (May 2025)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> **Copy-paste this entire prompt** to start a dedicated System A session.
> Self-contained but defers to SSOT (`.claude/rules/`, `docs/ECC/`). **If this prompt
> and SSOT conflict, SSOT wins.**
>
> **Last updated:** 2026-06-11 (Sessions 93–101 ground truth incorporated)
> **Scope:** System A only (`main_crypto/`). System B (`main_aqsingle/`) is a separate
> workstream — but A parity directly caps B parity (L-155).

---

## 0. Session Bootstrap (MANDATORY — read in order, before any code)

Follow `.claude/rules/session-protocol.md`:

| # | Read | Why |
|---|------|-----|
| 1 | `CLAUDE.md` (workspace root) | Repo map, rule index |
| 2 | `docs/ECC/PROGRESS.md` | Newest session (expect Session 101+) |
| 3 | `docs/ECC/planning/main_crypto.md` | Parity table, FIX queue, next sessions |
| 4 | `docs/ECC/LESSONS-LEARNED.md` | **L-157, L-178, L-181, L-182** — do NOT re-derive |
| 5 | `docs/ECC/TROUBLESHOOTING.md` | Check BEFORE debugging |
| 6 | `docs/ECC/findings/F-001` | Warm CSV blocker |
| 7 | `docs/ECC/findings/F-008` | Triple-key alignment methodology |
| 8 | `docs/ECC/findings/F-010` | MC_id uuid4 — NOT a parity metric |
| 9 | `docs/ECC/findings/F-011` | F-009 AQlogicAC fix + 63% baseline |
| 10 | `.claude/rules/main_crypto.md` | Repo KB |
| 11 | `.claude/rules/testing.md` | Test ladder (R12) |
| 12 | `main_crypto/CLAUDE.md` | Repo-local notes (gitignored) |
| 13 | `docs/deployment/phase-reports/PHASE-B37-SESSION-101-REPORT.md` | Latest A-side bisection |

---

## 1. Mission

**Two goals, equal priority — both must hold:**

### Goal A — 100% RESULT PARITY (May 2025, cold-start)

`main_crypto/` must produce **100% matching tracker rows** against
`reference_main_crypto/` when both run on the **same May 2025 static npy**, measured on:

| Item | Value |
|------|-------|
| **Pairs** | aeth, abtc, peth, pbtc, fxeth, fxbtc |
| **Data** | `reference_main_crypto/datastatic/output_ohlc_{pair}_may.npy` |
| **Reference output** | `pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv` |
| **Pipeline output** | `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_rows.csv` |
| **Parity columns** | `time, crossnum, MR, TpPdLnum, TpPdLtime` (5-col) |
| **Alignment key** | **`(time, crossnum, action)` triple** — mandatory (F-008) |
| **Row window** | Start: first 300 ref rows → expand to full month when ≥95% |

**NOT valid comparison targets:**
- `reference_static_data_aqsingle/*.csv` — warm EMA (F-001)
- `MC_id` equality across runs — uuid4 per track (F-010)
- Time-only or time+crossnum-only alignment — understates parity

### Goal B — GOLD-STANDARD REFACTOR QUALITY

Logic lives in clean `main_crypto/` architecture — no monolith paste, no pass-throughs.

| Rule | Standard |
|------|----------|
| File size | ≤800 lines hard ceiling; target 200–400 |
| Functions | <50 lines, ≤4 nesting, type hints, docstring cites ref file:line |
| State | No module-level mutable globals; use state classes / injection |
| Logging | `logging.getLogger(__name__)` — no `print()` |
| Changes | TDD: RED test → GREEN fix → refactor (R12) |
| Spec | Legacy code IS the spec (R5) — bug-for-bug preserve |

**Definition of done = Goal A AND Goal B** on full May window, all 6 pairs.

---

## 2. Current State (2026-06-11 — do NOT re-measure from zero)

### 2.1 Two different "100%" claims — understand the distinction

| Measurement | Scope | Result | Valid for this mission? |
|-------------|-------|--------|:-----------------------:|
| `pytest main_crypto/tests/ -q` | March npy, **~10 tracker rows**/pair, unit+integration | **277/277 pass** | Partial — slice only (L-157) |
| `compare_5col_coldstart.py --limit 300` | May npy, **300 ref rows**, triple-key | **peth 63.7%, pbtc 62.7%** | **YES — primary gate** |
| `test_e2e_5col_parity.py` (50 rows) | Warm production CSV | peth ~99% | **NO** — F-001 deprecated |
| Strict MC_id+MR align | May, 300 rows | **0% all pairs** | Diagnostic only — F-010 |

**L-157:** The old "System A 100%" measures ~10 rows from March fixtures — it does NOT
validate long-running May behaviour (track lifecycle, MR1END/MR2END/MCEND, multi-track).

### 2.2 May 2025 baseline (Session 101, post F-009 re-run)

```bash
python main_crypto/tests/compare_5col_coldstart.py all --limit 300
```

| Pair | Triple align | 5-col exact | No-time missing | Notes |
|------|------------:|------------:|----------------:|-------|
| **peth** | 41.3% | **63.7%** | 132 | Positive control — chase here first |
| **pbtc** | 42.0% | **62.7%** | 141 | Positive control |
| aeth | 3.0% | 11.1% | 272 | B1 timestamp gap — hardest pair |
| abtc | 0.3% | 0.0% | 293 | Near-zero overlap |
| fxeth | 2.0% | 0.0% | 284 | Near-zero overlap |
| fxbtc | 1.0% | 0.0% | 285 | Near-zero overlap |

**Per-field match on triple-aligned rows (269 global):**

| Field | Match % | Status |
|-------|--------:|--------|
| crossnum | **100.0%** | ✅ Done — Nx vocabulary wired |
| TpPdLtime | **96.3%** | Nearly done |
| TpPdLnum | **87.0%** | Improved +10pp by F-009 |
| MR | **66.5%** | **Primary remaining blocker** |

### 2.3 MR lifecycle divergence (peth, Session 101 bisection)

On triple-aligned rows where MR differs:

| Reference MR | Pipeline MR | Count | Meaning |
|-------------|-------------|------:|---------|
| 2 | 1 | 8 | Ref track ahead in lifecycle |
| 3 | 1 | 6 | Ref track ahead |
| MR1END | 1 | 5 | Ref reached MR end; pipe still MR=1 |
| MR2END | 1 | 4 | Same pattern |

**Interpretation:** At the same `(time, crossnum, action)`, reference and pipeline are
often on **different magnetic tracks** at different MR progression stages — not a
crossnum bug, not a UUID issue.

### 2.4 Already completed (do NOT redo)

| Item | Session | Status |
|------|---------|--------|
| FIX-1..FIX-11 cycle-engine fixes | B27–B36 | ✅ Done |
| FIX-5 MCEND C5 RR-hit branch | 87 | ✅ Done |
| FIX-8 "1-candle MACD offset" | 93 | **F-001** — not a code bug |
| P3 `tracker_processor.py` decomposition | 93 | ✅ → `tracker/` mixin package (8 files) |
| Shim `tracker_processor.py` | 98 | ✅ 9-line re-export + feature flags |
| Nx cross-code vocabulary | 85 | ✅ `_USE_NX_CROSS_CODES=True` |
| Site B/C/D emission wiring | 84 | ✅ B28 complete |
| F-009 AQlogicAC row shape | 99–101 | ✅ `build_synthetic_aqlogic_ac_row()` |
| `compare_5col_coldstart.py` harness | 99 | ✅ Built + 12 tests |
| March npy unit/integration | ongoing | ✅ 277 tests |

### 2.5 Still oversized (P3 function-level — deferred)

| Module | LOC | Action |
|--------|----:|--------|
| `tracker/_magroute_main.py` | ~819 | Decompose after parity milestone |
| `tracker/_cap_handlers.py` | ~1169 | Decompose after parity milestone |

**Do NOT mix structural decomposition into parity-fix commits.**

---

## 3. Parity Methodology (MANDATORY — wrong method wastes sessions)

### 3.1 Primary harness (use this every session)

```bash
# Baseline report — all 6 pairs
python main_crypto/tests/compare_5col_coldstart.py all --limit 300

# Single pair verbose
python main_crypto/tests/compare_5col_coldstart.py peth --limit 300 --verbose

# JSON export for bisection
python main_crypto/tests/compare_5col_coldstart.py all --limit 300 --json-out /tmp/a5col.json

# Tests
pytest main_crypto/tests/test_5col_coldstart.py -v
pytest main_crypto/tests/test_aqlogic_ac_row.py -v
```

### 3.2 Alignment rules

```
CORRECT:  align by (time, crossnum, action)  →  compare 5 cols
WRONG:    align by time only                 →  picks wrong row at same timestamp
WRONG:    align by MC_id                     →  uuid4 always differs (F-010)
WRONG:    compare vs reference_static_data   →  warm EMA (F-001)
```

### 3.3 Pipeline re-run (after any `run_a_to_b_may2025.py` change)

```bash
python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth pbtc --silent
# ~22s for both pairs; refreshes CSV + JSON
python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py  # all 6 pairs
```

Outputs:
- `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_rows.csv`
- `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_full.json`

### 3.4 Secondary harnesses (regression guards — not May parity gate)

```bash
# March npy slice — must stay green, does NOT prove May parity
python3.10 -m pytest main_crypto/tests/ -x -q          # 277+ tests

# Legacy warm CSV — DEPRECATED for parity claims
# pytest pipeline_runs/may_2025_A_to_B/test_e2e_5col_parity.py
```

### 3.5 Parity claim format (L-157 — mandatory in every report)

Every parity number MUST state:
1. **Dataset** (May npy cold-start)
2. **Row count** (e.g. 300 ref rows)
3. **Alignment key** (triple-key)
4. **Harness command** (exact shell command)
5. **Before/after** if a fix was applied

---

## 4. Blocker Hierarchy (data-driven — fix in this order)

### Tier 1 — MR lifecycle / track-creation timing (peth/pbtc, ~36% gap)

- **Symptom:** triple-aligned, crossnum matches, MR differs (ref=2/3/MR1END, pipe=1)
- **Root cause:** Different magnetic tracks created/advanced at different candles
- **Where to look:** `tracker/_magroute_main.py`, `_cap_handlers.py`, DoubleTrack chain,
  MP progression, `process_active_tracks` dispatch order
- **TDD approach:** Pick first peth triple-aligned row where `ref MR=2, pipe MR=1`;
  trace candle-by-candle in BOTH implementations (log wrappers, not reference edits)
- **Target:** MR field match ≥95% on triple-aligned rows → unlocks ~90%+ 5-col

### Tier 2 — Timestamp gap / row emission (aeth/abtc/fxeth/fxbtc)

- **Symptom:** 272–293 ref rows have **no pipeline timestamp at all** (B1)
- **Root cause:** System A emits tracker rows at different candles than reference (L-155)
- **Where to look:** cycle-engine cross detection timing, track-creation candle,
  Site D init hook, AQlogicAD_init path
- **Target:** alignment% >50% before chasing 5-col on these pairs

### Tier 3 — TpPdLnum residual (~13% on triple-aligned)

- **Symptom:** TpPdLnum mismatch on rows where MR already matches
- **Partially fixed:** F-009 (AQlogicAC TpPdLnum=None)
- **Where to look:** Site B `_emit_close_row`, 4xn2ndC MCEND reset, PrepCap chain

### Tier 4 — Action-string vocabulary (minor, ~17 rows global)

- **Symptom:** same `(time, crossnum)` but different `action` text
- **Finding:** F-003 — chase after Tier 1–2

### NOT a blocker — MC_id mismatch

- F-010: `MC_id = str(uuid4())` on both sides → 0% prefix overlap is **expected**
- Never gate progress on strict MC_id alignment

---

## 5. Execution Plan (phased — checkpoint after each phase)

### Phase P0 — Confirm baseline (first 30 min, no code changes)

1. Run `compare_5col_coldstart.py all --limit 300` — record numbers
2. Run `pytest main_crypto/tests/ -x -q` — confirm 277+ green
3. Compare to §2.2 table — if numbers diverge >2pp, investigate before fixing
4. Append baseline to `docs/main_crypto/PARITY-RESULTS.md` with harness command

**Exit:** Baseline recorded; no stale claims from March-only 100%.

### Phase P1 — Close MR lifecycle gap (peth/pbtc positive controls)

**Target: 5-col exact ≥80% on 300 ref rows (from 63.7%)**

For each first MR divergence on peth (use `--verbose` + manual bisection):

1. Identify `(time, crossnum, action)` triple at divergence
2. Trace reference track lifecycle: when was `MC_id` track created? When did MR advance?
3. Trace pipeline: which track is active at same triple? Why MR=1 vs ref MR=2?
4. Write failing test in `main_crypto/tests/` (TDD) — minimal reproduction
5. Fix in `tracker/` mixin — preserve bug-for-bug vs reference monolith
6. Re-run pipeline for affected pair(s) → re-measure `compare_5col_coldstart.py`
7. `/checkpoint` + L-NNN if non-obvious

Repeat until peth ≥80%, pbtc ≥80%.

### Phase P2 — Expand alignment (aeth priority)

**Target: triple-align% >50% on aeth (from 3.0%)**

1. Bisect first no-time-missing ref row on aeth — what timestamp should emit?
2. Compare reference vs pipeline candle index for first track creation
3. Check cross-detection timing (FIX-8 area — confirm F-001 before "fixing")
4. Fix emission timing → re-run full aeth pipeline → re-measure

Then abtc, fxeth, fxbtc in order of alignment% (abtc 2.8% overlap worst after aeth).

### Phase P3 — Full-month 100% (all 6 pairs)

1. Expand `--limit` from 300 → 1000 → full `{pair}_orginal_main.csv` row count
2. Gate: 5-col exact ≥99% on expanded window before claiming "full month"
3. Final table in `docs/main_crypto/PARITY-RESULTS.md`

### Phase P4 — Structural cleanup (parity-locked only)

Only when Phase P1–P3 gates pass for a pair:

1. Decompose `_magroute_main.py` (819L) and `_cap_handlers.py` (1169L)
2. Each extraction: move code verbatim → full test ladder → zero parity delta → commit
3. Document in `docs/main_crypto/cycles/processors/tracker/README.md`

### Phase P5 — Dashboard (optional, after ≥95% May parity)

Wire refactor output to `http://localhost:3000/` per `docs/main_crypto/DASHBOARD-GUIDE.md`.

### Phase P6 — Session wrap-up

1. Full test ladder (`.claude/rules/testing.md`)
2. Update PROGRESS, planning, LESSONS-LEARNED, findings if new
3. Phase report: `docs/deployment/phase-reports/PHASE-B{N}-SESSION-{M}-REPORT.md`
4. Docs mirror: `docs/main_crypto/` (R10)

---

## 6. Verification Gates

| Gate | Check | Command | Pass criteria |
|------|-------|---------|---------------|
| G0 | Baseline recorded | `compare_5col_coldstart.py all --limit 300` | Numbers match §2.2 ±2pp |
| G1 | Unit/integration green | `python3.10 -m pytest main_crypto/tests/ -x -q` | 0 failures |
| G2 | 5-col harness tests | `pytest main_crypto/tests/test_5col_coldstart.py -v` | All green |
| G3 | peth 5-col ≥80% | `compare_5col_coldstart.py peth --limit 300` | ≥80% exact |
| G4 | pbtc 5-col ≥80% | `compare_5col_coldstart.py pbtc --limit 300` | ≥80% exact |
| G5 | aeth align ≥50% | `compare_5col_coldstart.py aeth --limit 300` | alignment ≥50% |
| G6 | Full month 100% | `compare_5col_coldstart.py all` (no limit) | 100% all pairs |
| G7 | Pipeline smoke | `run_a_to_b_may2025.py --pairs aeth` | status=ok |
| G8 | Reference untouched | no edits under `reference_main_crypto/` | R3/R13 |
| G9 | No file >800L in touched files | `wc -l` audit | phase report evidence |

**Phase P1 done when:** G3 + G4 pass.
**Mission done when:** G6 passes all 6 pairs on full May window.

---

## 7. Key Code Map (where to edit)

| Concern | Ref (READ-ONLY) | Refactor (EDIT) |
|---------|-----------------|-----------------|
| Tracker dispatch | `reference_main_crypto/modules/cycles/__init__.py` | `main_crypto/cycles/processors/tracker/_core.py` |
| Magroute main | `__init__.py` ~MAGROUTE_MAIN | `tracker/_magroute_main.py` |
| Cap buy / DoubleTrack | `__init__.py` ~C4_CAP | `tracker/_cap_handlers.py` |
| Site B close | `__init__.py` AQlogicAC | `tracker/_row_emitters.py` `_emit_close_row` |
| Site D init | `__init__.py` state obs | `tracker/_core.py` `_prev_start_ids` hook |
| Nx cross codes | production Nx vocabulary | `tracker/_row_emitters.py` `_normalize_crossnum_to_nx` |
| Feature flags | — | `tracker/_constants.py` |
| Public API shim | — | `tracker_processor.py` (9 lines) |
| AQlogicAC (pipeline) | reference row shape | `pipeline_runs/.../aqlogic_ac_row.py` |
| Pipeline runner | — | `pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py` |

---

## 8. Known Ground Truth (do not re-derive)

| ID | Fact |
|----|------|
| F-001 | Warm production CSVs ≠ cold-start comparable |
| F-008 | Triple-key alignment required; peth/pbtc ~64% 5-col (Session 101) |
| F-010 | MC_id = uuid4 — never a cross-run parity gate |
| F-011 | F-009 AQlogicAC fix: +6pp TpPdLnum; pipeline re-run required after changes |
| L-157 | March ~10-row 100% ≠ May behaviour |
| L-178 | Triple-key unlocks true A-side parity measurement |
| L-181 | MC_id prefix overlap always 0% across independent runs |
| FIX-8 | 1-candle offset vs production CSV = F-001 warm EMA, not refactor bug |
| INC-001 | tz offsets: amarkets -2h display, fx +1h — audit before tz changes |

---

## 9. Deliverables (session end)

1. **Parity table** with dataset + row count + command in `docs/main_crypto/PARITY-RESULTS.md`
2. **Failing test → fix → green** for each divergence closed (TDD evidence)
3. **PROGRESS.md** entry + **planning/main_crypto.md** update
4. **L-NNN** in LESSONS-LEARNED for non-obvious discoveries
5. **F-NNN** finding if ground-truth new blocker identified
6. **Phase report** if a phase gate completed (R9)
7. **Docs mirror** updates under `docs/main_crypto/` (R10)

---

## 10. Anti-Goals (explicitly forbidden)

- ❌ Edit `reference_main_crypto/` or `reference_static_data_aqsingle/` (R3/R13)
- ❌ Claim 100% based on March ~10-row slice or warm CSV (F-001, L-157)
- ❌ Gate progress on MC_id strict alignment (F-010)
- ❌ Use time-only alignment for parity measurement
- ❌ Weaken/delete parity tests to go green
- ❌ Copy monolith blocks verbatim as "fix" — restructure into clean architecture
- ❌ Mix tracker decomposition with parity fixes in same commit
- ❌ "Fix" FIX-8 MACD offset without proving it's not F-001 first
- ❌ Scope creep into System B (`main_aqsingle/`) — note impact only, don't fix B here

---

## 11. Relationship to System B (context only)

```
main_crypto (A)  →  tracker rows  →  main_aqsingle (B)  →  AQSingleData
```

- B parity is **capped by A input quality** (L-155): peth B replay 19.4% while A 5-col 63.7%
- Closing A MR lifecycle gap will raise B without touching `main_aqsingle/`
- B has its own prompt: `docs/MASTER-PROMPT-MAIN-AQSINGLE-REFACTOR.md`
- **This session = A only.** Finish A May 100% before claiming B 100%.

---

## 12. Quick Start Checklist (copy to first agent action)

```
[ ] Read bootstrap files (§0)
[ ] Run: python main_crypto/tests/compare_5col_coldstart.py all --limit 300
[ ] Run: pytest main_crypto/tests/ -x -q
[ ] Record baseline vs §2.2
[ ] Pick Tier 1 target: first peth MR divergence row
[ ] TDD: write failing test → fix → re-run pipeline → re-measure
[ ] /checkpoint when first +5pp improvement confirmed
[ ] /end-session when phase gate passes (§6)
```

---

*End of prompt. SSOT: `docs/ECC/`. Questions about scope → check PROGRESS.md newest entry first.*
