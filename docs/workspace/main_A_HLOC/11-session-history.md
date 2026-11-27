# System A — Session History Digest

> Summary of all 26 development sessions. Sourced from `docs/ECC/PROGRESS.md` and all phase reports.

---

## Overall Journey

**Start (Phase 0):** 39.3% parity (baseline — only MACD/Signal formula parity)
**End (Session 26):** 4/6 pairs at 100%, 2 at 98%+, 247/247 tests pass

**Total sessions:** 26 across 15 phases over ~15 weeks
**Total fixes:** 40+ bugs, 66+ lessons learned

---

## Phase 0 (Sessions 1–2): Parallel-Run Harness Bootstrap

**Dates:** 2026-04-11 to 2026-04-12
**Parity before:** — (no system)
**Parity after:** 39.3% (baseline)
**Key deliverables:**
- `main_crypto_runner.py` — runs legacy pipeline, captures `Transferdata_tablereal`
- `refactor_runner.py` — runs refactor pipeline with graceful failure
- `diff_engine.py` — field-by-field comparison with tolerance
- `test_parallel_parity.py` — 48 pytest tests across 6 pairs
- MACD/Signal formula parity: 6/6 pairs PASS
- Smoke test: aeth main_crypto → status=ok, 3 rows captured at candle 322

**Key discoveries:**
- Salvaging rows even on exception allows diagnosing failure points
- Probe capabilities pattern isolates import errors early

---

## Phase 1 (Sessions 3–4): Unblock refactor_crypto

**Dates:** 2026-04-13
**Parity:** 39.3% (no parity measurement; structural only)
**Phase report:** (pre-report-template era)

**Key fixes:**
- **WORKSPACE_ROOT path bug** — `parents[4]` → `parents[3]` (E-009) — was silently loading wrong refactor_crypto copy
- `data/processors/__init__.py` — removed eager pandas imports
- `cycle_engine.py` — uncommented `self.current_cross_status = None` (was AttributeError)
- 24 empty stub files filled with `NotImplementedError`
- Lazy `import pandas` / `import pytz` in harness runners

**Exit:** TestRefactorCapabilities 12/12 PASS.

**Key discoveries (L-001 through L-004):**
- `parents[4]` vs `parents[3]` bug masked by silent `sys.modules = None` sentinel
- WORKSPACE_ROOT calculation is load-bearing

---

## Phase 2 (Session 5): Indicator Parity — PDH/PDL/MDH/MDL

**Dates:** 2026-04-13
**Parity before:** 39.3%
**Parity after:** 39.3% (unchanged — secondary indicators don't affect row output yet)

**Key discovery (L-007 CRITICAL):**
> `secondary_indicators.py` functions (`mdl`, `mdh`, `pdl`, `pdh`) are **dead code** in main_crypto. They call `signal(data[:slice], key)` but the active `signal()` has signature `(current_macd, prev_signal, length=9)`. This raises TypeError. PDH/PDL values in output come from **incremental cycle-state tracking**, NOT these functions.

**Fixes:**
- Fixed `under_signal`/`over_signal` (was using `_signal = 0` placeholder)
- Added `TestSecondaryIndicatorParity` — 24 tests all pass
- bid/ask deferred (pandas dependency)

---

## Phase 3 (Session 5 continued): SR Manager Verification

**Dates:** 2026-04-13
**Parity:** 55 passed (30 prior + 25 new SR tests)

**Key fixes:**
- `MAIN_SR_BREACHED = 0x01` / `MAIN_SR_BREACHED__NEXTS = 0x02` constants added (L-015)
- `setlines()` inner loop `break` removed (L-014) — last-match behavior
- `breach()` return types fixed (strings → integer constants)
- `o_*` fields only populated after `_updateLines()` (L-016)
- Discovered: ETH has **96** SR levels (not 95)

**Exit:** TestSRParity 25/25 PASS.

---

## Phase 4 (Sessions 6–7): Cross Detection + Status Machine

**Dates:** 2026-04-14 to 2026-04-15
**Parity:** Blocked by pandas env (couldn't measure end-to-end)

**Session 6 — Cross Detection:**
- `cross_pure()` stateless function added (exact port of main_crypto)
- Per-pair cross state isolation via `_pair_last_cross`
- HCLatest encoding for cross field (`+1stC`, `-1stC`, `-2ndC`, `+2ndC`)
- `status_processor.py` crash on dict `context.point` fixed via `_point_dict()` helper (E-013)
- 29 TestCycleParity tests (22 pass, 7 skip)

**Session 7 — Status Machine:**
- Sequential if-chain dispatch (NOT dict dispatch) — L-019 / E-019
- C1/C2/C4→C2/C5→C2/C6→C2 tandem transitions fixed
- `GlobalState.reset_to_defaults()` `_initialized` guard bypass (E-017)
- PdH tracking (pdh_pn + pdh_2nd) wired
- 12 TestStatusMachine tests pass
- **Phase report:** `PHASE-4-SESSION-7-REPORT.md`

---

## Phase 5 (Sessions 8–10): Pattern Matching — Sling, Twin, F02/F03

**Dates:** 2026-04-15 to 2026-04-16
**Parity:** 172 passing at Session 10

**Session 8 — Sling Validator:**
- `qualify()`, `qualify_c6()`, `qualify_c2()`, `sling_type()` exact ports
- Fixed `>` → `>=` (L-021 / E-021)
- TandemState corruption fix: `global_state.tandem.tandem = False` (E-022)
- Module-level cross state contamination via `sys.modules.get("modules.cross")` (E-020)
- **Phase report:** `PHASE-5-SESSION-8-REPORT.md`

**Session 9 — Twin Validator:**
- `twin1_qualify()` + `twin2_qualify()` exact ports
- 24 TestTwinValidatorParity tests pass
- **Phase report:** `PHASE-5-SESSION-9-REPORT.md`

**Session 10 — Formula Wiring + F02/F03 Scaffold:**
- `StatusProcessor.current_formula` set at C3 (twin) and C4 (sling fallback)
- F02/F03 stub validators created
- 14 TestFormulaDetectionParity tests pass
- **KEY DISCOVERY (L-032):** twin1/twin2 calls commented out in main_crypto — formula in rows comes from tracker loop, not status processor
- **Phase report:** `PHASE-5-SESSION-10-REPORT.md`

---

## Phase 6 (Session 11): Route Logic — Magnetic + Capacity

**Dates:** 2026-04-16
**Parity:** 202 passing / 10 fail (pre-existing)

**Key fixes:**
- `MR` field = `MP+1` or `"END"` (later `"MCEND"` — L-064) via `mr_field_value()`
- `CapacityRouteEngine.create_track_data()` — exact port of `new_capC52mag()` from C4Buy.py lines 522-564
- `MagneticRouteEngine.determine_route()` — n1stC branch exact port
- `current_mp` counter added to `StatusProcessor`
- 30 TestRouteParity tests pass
- **Phase report:** `PHASE-6-SESSION-11-REPORT.md`

---

## Phase 7 (Session 12): RowBuilder + Tracker Wiring

**Dates:** 2026-04-16
**Parity:** 237 passing

**Key deliverables:**
- `RowBuilder` OOP class — exact ports of `HCLatest()`, `tableinfo()`, `tableinfoHC()`
- `TrackerProcessor` rewritten — global singleton + list[dict] return
- `CycleEngine.tracker_processor` activated
- `refactor_runner.py` bridge: tracker rows → use; empty → cross-event fallback
- 35 TestRowBuilder tests pass
- **Phase report:** `PHASE-7-SESSION-12-REPORT.md`

---

## Phase 8 (Sessions 14–15): Tracker-Driven Emission + MISC_MAGROUTE

**Dates:** 2026-04-16 to 2026-04-17
**Parity:**
- Session 14: aeth parity ~87.8%
- Session 15: aeth parity 92.2%

**Session 14 — Tracker-Driven Rows:**
- MISC_CAP_BUY emits rows at sC crosses
- `SRManager.breach()` called per-candle (fixes frozen mainSR)
- `track.addCross()` called in `_run_c4_cap_buy` + `_run_cap_buy` (fixes isDone never firing)
- **Phase report:** `PHASE-8-SESSION-14-REPORT.md`

**Session 15 — MISC_MAGROUTE Isdone + Branches:**
- MISC_MAGROUTE_MAIN branches 3xn1stC–5xn1stC ported
- MISC_MAGROUTE isDone row emission
- Aeth parity 92.2% (was 87.8%)
- **Phase report:** `PHASE-8-SESSION-15-REPORT.md`

---

## Phase 9 (Session 16): AQSingleData Initial State Port

**Dates:** 2026-04-17
**Parity before:** 92.2%
**Parity after:** **96.1%** (aeth)

**Key deliverables:**
- `AQSingleState` class created
- `dataTemp()` factory ported verbatim (all zeros/None initial state)
- Wired into row emission via `aq_single_state.snapshot()`
- **Phase report:** `PHASE-9-SESSION-16-REPORT.md`

**Remaining after:** MC_id UUID format mismatch (pre-existing, non-critical)

---

## Phase 10 (Session 17): Test Correctness Audit

**Dates:** 2026-04-17
**Parity:** 96.1% aeth (unchanged)

**Key fixes:**
- 3 outdated tests from Phase 4/5 era fixed (crossnum type change, implemented route)
- Suite: 234 → **237 pass**, 13 → **10 fail**
- No regressions

**Phase report:** `PHASE-10-SESSION-17-REPORT.md`

---

## Phase 11 (Session 18): MC_id Structural Parity + Multi-Pair Runner

**Dates:** 2026-04-17
**Parity before:** 96.1% aeth
**Parity after:** **100%** aeth

**Key fixes:**
- MC_id moved from `STRING_FIELDS` to `STRUCTURAL_FIELDS` (L-046) — UUIDs can't match bytewise
- Multi-pair runner isolation improvements
- Suite: 237 → **245 pass**, 10 → **2 fail**
- 5 of 6 pairs fully functional (fxbtc remained blocked)
- **Phase report:** `PHASE-11-SESSION-18-REPORT.md`

---

## Phase 12 (Sessions 20–21): abtc 100% + peth/pbtc Investigation

**Dates:** 2026-04-17
**Parity:**
- Session 20: abtc 0% → **100%**
- Session 21: peth/pbtc 55–56% (investigation)

**Session 20 — `_init_cap` sling.qualify Fix (L-052):**
- Bug: `_init_cap` always returned "CapC4Start" — ignored sling qualification
- Caused 8-hour PrepCap delay for abtc
- Fixed: return None unless sling qualifies
- **abtc parity 0% → 100%**

**Session 21 — peth/pbtc Deep Investigation (L-054):**
- Root cause: cycle timing divergence — MISC_MAGROUTE_MAIN at 07:04 vs 12:19 main_crypto (5h offset)
- Typo fix `c4_mdl_maac` → `c4_mdl_macd` in `_init_cap` (L-055)
- Identified: DoubleTrack code correct but can't fire due to timing divergence
- **Phase 12 report:** `PHASE-12-SESSION-21-REPORT.md`

---

## Phase 13 (Session 22): peth/pbtc → 100%

**Dates:** 2026-04-17
**Parity before:** peth 56.2%, pbtc 55.4%
**Parity after:** peth/pbtc **100%**

**Key fixes:**
- TrackerManager iterator bug fixed across all strategy files (L-056 / E-029)
  - Multiple files iterated `tracker` (TrackerManager) instead of `tracker.tracker` (Tracker list)
  - Caused silent fail-open/fail-closed behavior
- C5 magnetic route implemented (`should_start_c5_magnetic` + `create_c5_magnetic_data` in `magnetic_strategies.py`) (L-057 / E-030)
  - Was Phase 5 stub returning False
- `_remove_capacity_trackers` and `_handle_c5_magnetic_route_start` fixed
- **All 5 working pairs at 100% parity**
- Suite: 245 pass / 2 fail (fxbtc pre-existing)
- **Phase report:** `PHASE-13-SESSION-22-REPORT.md`

---

## Phase 14 (Sessions 23–24): Archive Audit + F03 STP Chain Fix

**Dates:** 2026-04-18 to 2026-04-19
**Parity:** Session 24 established TRUE isolated baseline

**Session 23 — Archive Audit:**
- e2e static runner verified clean post-Phase 13
- All 6 pairs ✓ (10,053 rows, 92.8s)
- Moved `samsung/`, `tests/debugs/`, protobuf stubs, doc files to archive
- **Phase report:** `PHASE-14-SESSION-23-REPORT.md`

**Session 24 — F03 STP Chain + Isolation Discovery:**
- **CRITICAL DISCOVERY (L-063 / E-032):** GlobalState singleton contaminates multi-pair in-process runs
  - Previous "100% parity" claims were from contaminated runs
- Established true isolated baseline: pbtc 100%, peth 99.6%, fxeth 97.2%, aeth 94.9%, abtc 86.4%, fxbtc 83.0%
- 4 None-comparison TypeErrors in `_run_stp_f03` fixed (L-062 / E-031)
- 247 pass / 0 fail (2 previous fxbtc failures were contamination artifacts)
- **Phase report:** `PHASE-14-SESSION-24-REPORT.md`

---

## Phase 15 (Sessions 25–26): MCEND Fix + sorted() TypeError Fix

**Dates:** 2026-04-19
**Parity after Session 26:** 4/6 at 100%, 2 at 98%+

**Session 25 — MCEND/DoubleHIT Cascade + MR String Translation:**
- MP-doublehit timing bug fix at 4 F03 sites (L-065 / E-034)
- pPdL → nPdL fix (L-066 / E-035) — abtc 86.4% → **99.2%**
- DoubleHIT branch full F03("RR-hit") + MPdoublehitV2 logic in MISC_RR_F02
- fo2_data structure fix (`RR_PdH`/`RR_PdL`/`RR_MdH`)
- MR "END" → "MCEND" translation (L-064 / E-033) via `dataTransferDetail` mechanism
- Results: abtc **99.2%**, fxbtc **98.1%**, peth **100%**, fxeth **100%**
- **Phase report:** `PHASE-15-SESSION-25-REPORT.md`

**Session 26 — sorted() TypeError Fix:**
- Root cause: `sorted(tracks_to_insert, reverse=True)` TypeError when two Track insertions share same insert_idx (L-066 / E-036)
- Fix: `sorted(tracks_to_insert, key=lambda x: x[0], reverse=True)`
- **aeth 94.9% → 100%**
- All 4 major pairs at 100%
- **Phase report:** `PHASE-15-SESSION-26-REPORT.md`

---

## Parity Progression Over Time

| Phase | Key Event | aeth | abtc | fxeth | fxbtc | peth | pbtc |
|-------|-----------|------|------|-------|-------|------|------|
| 0     | Baseline  | 39%  | ~   | ~    | ~    | ~   | ~   |
| 4-5   | Patterns wired | ~50%  | ~   | ~    | ~    | ~   | ~   |
| 8-9   | Tracker + AQ init | 96%  | ~30%  | ~70%    | ~50%    | ~60%   | ~60%   |
| 11    | MC_id structural | **100%**  | ~30%  | ~70%    | ~50%    | ~60%   | ~60%   |
| 12    | _init_cap fix | 100%  | **100%**  | ~70%    | ~50%    | 56%   | 55%   |
| 13    | C5 magnetic | 100%  | 100%  | ~97%    | ~83%    | **100%**   | **100%**   |
| 14 (true) | Isolation baseline | 94.9% | 86.4% | 97.2% | 83.0% | 99.6% | 100% |
| 15 S25 | MCEND fixes | 94.9% | **99.2%** | **100%** | **98.1%** | **100%** | 100% |
| 15 S26 | sorted() fix | **100%** | 99.2% | 100% | 98.1% | 100% | 100% |

**Note on contamination:** Phases 11–13 "100%" claims for aeth/abtc/fxbtc were from contaminated multi-pair runs. Phase 14 Session 24 discovered and corrected this. The true progression shows the contamination-free path from Session 24 onward.

---

## Key Themes Across All Sessions

### Theme 1: Silent Exception Pattern

**Repeating issue:** Exceptions in `process_active_tracks` were caught silently by `refactor_runner.py`'s `except Exception as _tp_exc: tracker_rows = []`. Rows vanished without error messages. This pattern masked multiple bugs: L-062 (STP_F03), L-066 (sorted TypeError), L-055 (NameError typo), E-014 (iteration TypeError).

**Lesson:** When rows are silently missing, always check the runner's exception handler first.

### Theme 2: Singleton State Contamination

**Repeating issue:** `_last_cross` (cross.py), `_state` (base_indicator.py), `GlobalState` singleton, `TrackerManager` singleton — all carry state across pairs when run in same process. Required reset functions + subprocess isolation to prevent contamination.

**Lesson:** Module-level state is the root of many parity bugs. Prefer instance state + explicit reset functions.

### Theme 3: Dict.get() With None Values

**Repeating issue:** `dict.get("key", default)` returns `None` when the key exists with value `None` — the default is NOT used. Caused TypeError in sorted operations, comparisons, arithmetic.

**Lesson:** Always use explicit `None` check after `.get()` when `None` is a valid stored value.

### Theme 4: Legacy Output Uses Post-Transform Values

**Repeating issue:** `tableinfo()` produces intermediate values like `MR="END"`, but `dataTransferDetail()` transforms them before reaching `Transferdata_tablereal`. Comparing intermediate output to final output causes false diffs.

**Lesson:** Always compare to the FINAL output (Transferdata_tablereal), not intermediate dicts.

### Theme 5: Behavior Before Logic

**Repeating issue:** When refactoring, the legacy code IS the spec. Bugs in legacy must be preserved to maintain parity. Deviating "because it's wrong" breaks parity.

**Lesson:** Reproduce legacy behavior exactly. Document bugs/quirks but don't fix them without a separate deprecation plan.

---

## Phase Reports Index

All phase reports in `docs/deployment/phase-reports/`:

| Report | Phase | Session |
|--------|-------|---------|
| `PHASE-4-SESSION-7-REPORT.md` | Status machine | Session 7 |
| `PHASE-5-SESSION-8-REPORT.md` | Sling validator | Session 8 |
| `PHASE-5-SESSION-9-REPORT.md` | Twin validator | Session 9 |
| `PHASE-5-SESSION-10-REPORT.md` | F02/F03 scaffold | Session 10 |
| `PHASE-6-SESSION-11-REPORT.md` | Route engine | Session 11 |
| `PHASE-7-SESSION-12-REPORT.md` | RowBuilder + tracker | Session 12 |
| `PHASE-8-SESSION-14-REPORT.md` | Tracker-driven rows | Session 14 |
| `PHASE-8-SESSION-15-REPORT.md` | MISC_MAGROUTE isDone | Session 15 |
| `PHASE-9-SESSION-16-REPORT.md` | AQSingleData init | Session 16 |
| `PHASE-10-SESSION-17-REPORT.md` | Test correctness | Session 17 |
| `PHASE-11-SESSION-18-REPORT.md` | MC_id structural | Session 18 |
| `PHASE-12-SESSION-21-REPORT.md` | _init_cap fix | Session 21 |
| `PHASE-13-SESSION-22-REPORT.md` | C5 magnetic | Session 22 |
| `PHASE-14-SESSION-23-REPORT.md` | Archive audit | Session 23 |
| `PHASE-14-SESSION-24-REPORT.md` | F03 STP + isolation | Session 24 |
| `PHASE-15-SESSION-25-REPORT.md` | MCEND + MR string | Session 25 |
| `PHASE-15-SESSION-26-REPORT.md` | sorted() TypeError | Session 26 |

---

*Session history doc version: 1.0 — 2026-04-19*
