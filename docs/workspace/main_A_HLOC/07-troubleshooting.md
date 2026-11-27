# System A — Troubleshooting Guide

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> All known errors and exact fixes. Sourced from LESSONS-LEARNED.md (L-001 through L-066) and TROUBLESHOOTING.md (E-001 through E-035).

---

## Error Index

| Code | Short Title | Component | Session |
|------|-------------|-----------|---------|
| E-001 | `TypeError: 'list' object is not callable` | base_indicator | Phase 0 |
| E-002 | `IndexError: xlabel index N out of range` | GlobalState | Phase 0 |
| E-003 | `FileNotFoundError: *_may.npy not found` | data loader | Any |
| E-004 | `ImportError: cannot import name X` | stub files | Phase 1 |
| E-005 | Parity score 0.0 — no overlapping MACD | indicator parity test | Phase 0 |
| E-006 | `KeyError: 'macd'` on candle dict | indicator engine | Phase 2 |
| E-007 | Pair 2 output identical to pair 1 | state reset | Any |
| E-008 | `ImportError: C extension: None not built` | pandas import | Phase 1 |
| E-009 | `cycle_engine` probe returns False silently | WORKSPACE_ROOT path | Phase 1 |
| E-010 | `ModuleNotFoundError: No module named 'tabulate'` | main_crypto import | Phase 2 |
| E-011 | `NameError: MAIN_SR_BREACHED not defined` | sr_manager | Phase 3 |
| E-012 | SR mainSR mismatch | setlines() had `break` | Phase 3 |
| E-013 | `AttributeError: 'dict' has no 'to_legacy_dict'` | status_processor | Phase 4 |
| E-014 | Pair N+1 cross state inherited from pair N | cross.py `_last_cross` | Phase 4 |
| E-015 | `ImportError: relative import with no parent` | main_crypto cross.py | Phase 4 |
| E-016 | `ImportError: cannot import global_state` | tandem handlers | Phase 4 |
| E-017 | `GlobalState().reset_to_defaults()` silently fails | `_initialized` guard | Phase 4 |
| E-018 | `IndexError: xlabel index N` in process_cycle_status | xlabels empty at log time | Phase 4 |
| E-019 | Status machine fires only one handler per candle | dict dispatch (wrong) | Phase 4 |
| E-020 | TestCrossDetectionParity fails in full suite | `modules/__init__.py` shadow | Phase 5 |
| E-021 | `sling_validator.qualify()` misses equal cases | used `>` instead of `>=` | Phase 5 |
| E-022 | `AttributeError: 'bool' has no 'tandem_mdl'` | `global_state.tandem = False` (wrong) | Phase 5 |
| E-023 | `cannot import DatabaseMigrations` | shadowed module file | Session 19 |
| E-024 | `column "mr" does not exist` | DDL quoted vs INSERT unquoted | Session 19 |
| E-025 | `invalid input syntax for type smallint: "END"` | MR column type | Session 19 |
| E-026 | `db_user and db_pass must be set` with empty password | trust auth blocked | Session 19 |
| E-027 | abtc/peth/pbtc 0% timestamp parity | MISC_CAP_BUY timing divergence | Session 19 |
| E-028 | `signal=None` warmup extraction error | `cross()` not `cross_pure()` | Session 19 |
| E-029 | `TypeError: 'TrackerManager' not iterable` | `tracker` vs `tracker.tracker` | Session 22 |
| E-030 | peth/pbtc rows at wrong timestamps | `should_start_c5_magnetic` stubbed | Session 22 |
| E-031 | Chained MISC_STP_F03 rows 8-9 missing | `dict.get("key", default)` with None value | Session 24 |
| E-032 | Contaminated parity in multi-pair runs | GlobalState singleton | Session 24 |
| E-033 | MR "END" vs "MCEND" | dataTransferDetail conversion | Session 25 |
| E-034 | DoubleHIT MCEND never fires | MP-doublehit timing | Session 25 |
| E-035 | abtc 86.4% — wrong pPdL vs nPdL | `_make_fo3_hit_data` param | Session 25 |
| E-036 | Aeth candle 16:49 row dropped silently | `sorted()` TypeError on Track | Session 26 |

---

## E-036: `sorted()` TypeError — Aeth Candle 16:49 Row Dropped Silently (Session 26 / L-066)

**Symptom:**
Aeth parity at 94.9%; row 9 shows `time=2024-02-29 19:43:00` instead of expected `16:49:00 action=-2ndC`. No error message. Debug prints show MISC_MAGROUTE fires isDone correctly and emits the `-2ndC` row, but it never reaches `rows_produced`.

**Root cause:**
In `tracker_processor.py process_active_tracks`, the batch insertion uses:
```python
for insert_idx, new_track in sorted(tracks_to_insert, reverse=True):
```
When two tuples have the same `insert_idx`, Python's tuple comparison falls through to comparing `Track` objects element-wise. `Track.__lt__` is not defined, raising `TypeError`. This exception propagates OUTSIDE the per-track try/except (which only wraps the handler call), and is caught by `refactor_runner.py`'s `except Exception as _tp_exc: tracker_rows = []` — dropping ALL rows for the candle.

At aeth 16:49, both MISC_MAGROUTE_MAIN (from MISC_MAGROUTE isDone at 16:49) AND MISC_C4_CAP (DoubleTrack created by MISC_MAGROUTE_MAIN at 16:24) were inserted at index 2.

**Exact fix:**
`refactor_crypto/cycles/processors/tracker_processor.py` line ~367:
```python
# BEFORE:
for insert_idx, new_track in sorted(tracks_to_insert, reverse=True):
# AFTER:
for insert_idx, new_track in sorted(tracks_to_insert, key=lambda x: x[0], reverse=True):
```

**General rule:** Any `sorted()` on tuples containing custom objects MUST use `key=` to avoid falling through to object comparison.

**Where documented:** LESSONS-LEARNED.md L-066.

---

## E-032: GlobalState Contamination in Multi-Pair Runs (Session 24 / L-063)

**Symptom:**
Running 6 pairs sequentially in one Python process produces drastically wrong candle counts (e.g., abtc: 128 RF vs 433 MC). Parity scores are impossible (higher than reality or arbitrarily low).

**Root cause:**
`GlobalState` is a singleton. Once instantiated by pair 1, subsequent pairs in the same process re-use the same instance with stale `countC`, `tandem`, `xcross`, `last_cross`, and other fields.

**Exact fix:**
Run each pair as a separate subprocess:
```bash
for pair in aeth abtc fxeth fxbtc peth pbtc; do
    python refactor_crypto/tests/harness/refactor_runner.py $pair
done
```

Never do:
```python
for pair in ALL_PAIRS:
    run_pair(pair)   # same process — state leaks
```

**Detection signal:** If refactor candle count differs from main_crypto by >2× for the same pair, suspect contamination.

**Where documented:** LESSONS-LEARNED.md L-063.

---

## E-031: Chained MISC_STP_F03 Rows Silently Missing (Session 24 / L-062)

**Symptom:**
peth rows 8-9 are missing from refactor output but present in main_crypto. No error logged. diff_engine shows peth parity at 99.6% due to 2 missing rows.

**Root cause:**
`_run_stp_f03` in `tracker_processor.py` uses:
```python
cur_npdl = pdl_hit.get("nPdL", math.inf)
```
When `pdl_hit` was built by `_make_fo3_stp_data(..., "hit_hit")` with `{"nPdL": pdl_hit.get("next_nPdL")}` and `next_nPdL` doesn't exist, the dict has `{"nPdL": None}` — key EXISTS with value None. `.get("nPdL", inf)` returns None (not inf). Then `data["l"] < None` raises `TypeError: '<' not supported between instances of 'float' and 'NoneType'`. This TypeError is silently caught by `process_active_tracks`'s `except Exception` handler, logged as `logger.error(...)`, and the track stops emitting.

**Exact fix (4 locations in `_run_stp_f03`):**
```python
# WRONG:
cur_npdl = pdl_hit.get("nPdL", inf)

# CORRECT:
_cur_raw = pdl_hit.get("nPdL")
cur_npdl = _cur_raw if _cur_raw is not None else inf
```

**General rule:** `dict.get("key", default)` returns `None` when key EXISTS with None value — the default is NOT used. Always use explicit None check after `.get()`.

**Where documented:** LESSONS-LEARNED.md L-062.

---

## E-033: MR "END" vs "MCEND" (Session 25 / L-064)

**Symptom:**
Refactor emits `MR="END"` but main_crypto Transferdata_tablereal shows `MR="MCEND"`. Parity tests fail on the MR field for rows where `MP=3`.

**Root cause:**
main_crypto's `tableinfo()` produces `MR="END"` for `MP+1==4`. But downstream `tableTransferCombine` calls `dataTransferDetail(None, LatestData, "MR")`. When `LatestData['MR']` is a string (`isinstance("END", str)`), `dataTransferDetail` returns `"MCEND"`. So `"END"` never appears in final MC output — always `"MCEND"`.

**Exact fix:**
`refactor_crypto/cycles/processors/row_builder.py` `_mr_field(3)` and `route_engine.py` `mr_field_value(3)`:
```python
# WRONG:
if next_val == 4:
    return "END"

# CORRECT:
if next_val == 4:
    return "MCEND"
```

**General rule:** Always compare refactor output to main_crypto's FINAL output (Transferdata_tablereal), not intermediate dicts. `tableinfo()` is an intermediate; `dataTransferDetail()` transforms the output before it reaches the table.

**Where documented:** LESSONS-LEARNED.md L-064.

---

## E-034: DoubleHIT MCEND Never Fires (Session 25 / L-065)

**Symptom:**
For fxbtc, the DoubleHIT MCEND never triggers. doublehit counter stays at 1 forever (should reach 2).

**Root cause:**
At F03 call sites (2x/3x/4x/5xn1stC in `_run_magroute_main`):
1. Code sets `track_data["MP-doublehit"] = {MP: {doublehit: 0}}`
2. Calls `_compute_f03_mag_hit()` → `_make_fo3_hit_data` bakes `MP-doublehit=0` into MISC_HITFN_F03's MAGDATA
3. If route=="HIT", code updates `track_data["MP-doublehit"]` to `{doublehit: 1}`
4. **BUT** `mag_ins["MAGDATA"]` was already created with stale doublehit=0
5. Later, MISC_RR_F02's DoubleHIT branch increments by 1 → reaches 1 (should be 2)

**Exact fix (4 locations — 2xn1stC, 3xn1stC, 4xn1stC, 5xn1stC):**
```python
# After f03_result["route"] == "HIT" check:
mag_ins["MAGDATA"]["MP-doublehit"] = track_data.get("MP-doublehit")
```

This propagates the updated {doublehit:1} into the MAGDATA dict before it's used downstream.

**Where documented:** LESSONS-LEARNED.md L-065.

---

## E-035: abtc 86.4% — pPdL vs nPdL in `_compute_f03_mag_hit` (Session 25 / L-066)

**Symptom:**
abtc parity stuck at 86.4%. Row 6 diverges. The `_compute_f03_mag_hit` HIT branch produces wrong PdL values.

**Root cause:**
In `_compute_f03_mag_hit` HIT path, code calls:
```python
_make_fo3_hit_data(track_data, point, cross, pdh_shrt, mdh_shrt, p_pdl, False)
```
But main_crypto (line 776) passes `n_pdl` (the deeper nnnPdL value), not `p_pdl` (nnPdL).

**Exact fix:**
```python
# WRONG:
_make_fo3_hit_data(track_data, point, cross, pdh_shrt, mdh_shrt, p_pdl, False)

# CORRECT:
_make_fo3_hit_data(track_data, point, cross, pdh_shrt, mdh_shrt, n_pdl, False)
```

**Impact:** abtc 86.4% → 99.2% after this one-char fix.

**Where documented:** LESSONS-LEARNED.md L-066.

---

## E-029: TrackerManager Iterator Bug (Session 22 / L-056)

**Symptom:**
Tracker-based guards (`should_start_capacity`, `should_start_c5_magnetic`, `_remove_capacity_trackers`) return wrong values. Strategies always return True (fail-open) or always return False. Tracks appear / disappear incorrectly.

**Root cause:**
Multiple strategy files imported `tracker` from `tracker_manager` and iterated it directly:
```python
from refactor_crypto.trading.tracking.tracker_manager import tracker
for item in tracker: ...    # WRONG — tracker is the TrackerManager singleton, not iterable
tracker.insert(0, new)      # WRONG — same reason
```
This raises `TypeError: 'TrackerManager' object is not iterable`, caught silently by `except Exception`, and strategies default to fail-open / fail-closed behavior.

**Exact fix pattern:**
```python
from refactor_crypto.trading.tracking.tracker_manager import tracker as _mgr
tracks = _mgr.tracker       # the Tracker MutableSequence — iterable
for item in tracks: ...
tracks.insert(0, new_track)
tracks.remove(old_track)
```

**Detection:** If a tracker condition always returns the same value regardless of tracker state, suspect this bug.

**Where documented:** LESSONS-LEARNED.md L-056.

---

## E-030: peth/pbtc Rows at Wrong Timestamps (Session 22 / L-057)

**Symptom:**
peth rows at TpPdLtime 07:05 instead of expected 12:19. 5-hour offset. peth parity ~56%.

**Root cause:**
`should_start_c5_magnetic()` in `magnetic_strategies.py` was stubbed to return False (Phase 5 stub). Status=9 fired at the correct candle (12:19) with `sling_valid=True`, matching main_crypto. But the stub prevented MISC_MAGROUTE from being created. Without MISC_MAGROUTE, the old MISC_C4_CAP track from status=7 kept accumulating and produced rows 5 hours too early.

**Exact fix:**
Implement `should_start_c5_magnetic()` (main_crypto `cycles/__init__.py:4110` guard) and `create_c5_magnetic_data()` (lines 4116-4127 MAG_DATA dict) in `magnetic_strategies.py`. Also call `_remove_capacity_trackers()` (lines 4140-4152).

**Lesson:** When a strategy method is stubbed to return False, verify it doesn't suppress critical cleanup operations that should run unconditionally.

**Where documented:** LESSONS-LEARNED.md L-057.

---

## E-009: cycle_engine Probe Returns False Silently (Phase 1 / L-002)

**Symptom:**
`probe_capabilities()` shows `FAIL: cycle_engine`. No traceback. Importing `cycle_engine` in a fresh Python process works fine.

**Root cause chain:**
1. Harness files use `Path(__file__).resolve().parents[4]` for `WORKSPACE_ROOT`
2. `parents[4]` resolves to `/Users/nurdin/Documents/SERVER_OASUS/` (one level too high)
3. `sys.path.insert(0, str(WORKSPACE_ROOT / "refactor_crypto"))` adds the WRONG refactor_crypto copy
4. The OLD copy still has pandas imports in `data/processors/__init__.py`
5. Pandas fails → `sys.modules['refactor_crypto.core.engine.cycle_engine'] = None`
6. All subsequent imports see None sentinel and raise ImportError

**Exact fix:**
`refactor_crypto/tests/harness/refactor_runner.py` AND `main_crypto_runner.py` line ~38:
```python
# WRONG:
WORKSPACE_ROOT = Path(__file__).resolve().parents[4]  # /SERVER_OASUS/

# CORRECT:
WORKSPACE_ROOT = Path(__file__).resolve().parents[3]  # /SERVER_OASUS/oasus_dev/
```

**Verification:**
```python
from pathlib import Path
p = Path('/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/tests/harness/refactor_runner.py')
print(p.parents[3])  # should print /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
```

---

## E-014: Pair N+1 Cross State Inherited from Pair N (Phase 4)

**Symptom:**
Pair 2 (abtc) shows cross events at candle indices matching pair 1 (aeth) patterns. Cross events happen too early or with wrong values.

**Root cause:**
`refactor_crypto/indicators/cross.py` uses `global _last_cross` as module-level state. Each pair run in the same Python process inherits the `_last_cross` value left by the previous pair.

**Exact fix:**
```python
# In refactor_runner._stage_cycle_engine(), at start of each pair:
from refactor_crypto.indicators.cross import reset_cross_state, cross_pure
reset_cross_state()             # reset module global (safety net)

_pair_last_cross = None         # per-pair state variable

# Per candle:
cross_result, _pair_last_cross = cross_pure(lastpoint, point, _pair_last_cross)
```

**Alternative:** Use isolated subprocesses (preferred — also fixes GlobalState contamination, see E-032).

---

## E-017: `GlobalState().reset_to_defaults()` Silently Does Nothing (Phase 4)

**Symptom:**
Resetting GlobalState between pairs doesn't actually reset. Fields carry over.

**Root cause:**
`GlobalState.__init__` has `_initialized` guard. When `GlobalState()` is called second time, `_instance` exists, so `__new__` returns existing instance. `__init__` is still called BUT guards: `if self._initialized: return`. Thus reset logic inside `__init__` never runs.

**Exact fix:**
```python
def reset_to_defaults(self):
    # Bypass _initialized guard
    self._initialized = False
    self.__init__()
    # Or: directly reset each field explicitly
```

---

## E-019: Status Machine Fires Only One Handler Per Candle (Phase 4)

**Symptom:**
C1-C6 transitions don't happen at correct candles. Parity drops when multiple status transitions should happen in one candle.

**Root cause:**
Original implementation used dict dispatch:
```python
HANDLERS = {0: _process_status_0, 1: _process_status_1, ...}
handler = HANDLERS.get(status)
if handler:
    return handler(ctx)   # only one handler fires
```

But main_crypto uses sequential if-chain — multiple handlers can fire in one candle:
```python
def process_cycle_status(ctx):
    if status_0_conditions(ctx):
        self._process_status_0(ctx)
    if status_1_conditions(ctx):
        self._process_status_1(ctx)
    # ... all 13 checks in sequence
```

**Exact fix:** Convert dispatch to sequential if-chain. Each `_process_status_N` method checks its own preconditions.

---

## E-021: Sling qualify() Misses Equal Cases (Phase 5 / L-021)

**Symptom:**
Sling detection misses some valid patterns. TestSlingValidatorParity fails.

**Root cause:**
Original used `>`:
```python
def qualify(C3mdl, C4mdl):
    return C3mdl > C4mdl   # misses C3mdl == C4mdl
```

main_crypto uses `>=`.

**Exact fix:**
```python
def qualify(C3mdl, C4mdl):
    return C3mdl >= C4mdl   # correct
```

Also: `qualify_c2` had wrong optional arg signature — check the three-level variant carefully.

---

## E-022: TandemState Corruption (Phase 5 / L-058-related)

**Symptom:**
`AttributeError: 'bool' object has no attribute 'tandem_mdl'`

**Root cause:**
Code did `global_state.tandem = False` to reset tandem. But `global_state.tandem` is a `TandemState` dataclass, not a bool. Assigning False overwrites the entire dataclass with a primitive bool.

**Exact fix:**
```python
# WRONG:
global_state.tandem = False

# CORRECT:
global_state.tandem.tandem = False   # only flip the inner .tandem bool field
```

---

## E-024: Migration Column Case Mismatch (Session 19 / L-049)

**Symptom:**
```
ERROR: column "mr" of relation "poly_eurusd_result" does not exist
```

**Root cause:**
Migration DDL used `"MR"`, `"MC_id"` (double-quoted). PostgreSQL stores quoted identifiers case-sensitively. INSERT uses unquoted `MR`, `MC_id` which PostgreSQL folds to lowercase (`mr`, `mc_id`).

**Exact fix:**
Use all-lowercase unquoted column names in BOTH DDL and INSERT. Never mix.

```sql
-- WRONG:
CREATE TABLE t ("MR" TEXT, "MC_id" TEXT);
INSERT INTO t (MR, MC_id) VALUES (...);  -- lowercase — fails

-- CORRECT:
CREATE TABLE t (mr TEXT, mc_id TEXT);
INSERT INTO t (mr, mc_id) VALUES (...);
```

Application-level case preservation (row dict keys) is handled in Python, not SQL.

---

## E-025: `smallint: "END"` Type Mismatch (Session 19 / L-050)

**Symptom:**
```
ERROR: invalid input syntax for type smallint: "END"
```

**Root cause:**
`mr` column defined as `SMALLINT`. Works for integer route IDs. But peth and fxbtc emit rows with `MR = "END"` (later converted to "MCEND").

**Exact fix:**
```sql
ALTER TABLE ALL TABLES ALTER COLUMN mr TYPE TEXT;
```
(Migration 003)

**General rule:** Always check full value range across ALL pairs before picking a numeric type. Sentinel strings in integer-looking columns are common in legacy business logic.

---

## E-026: Empty Password Rejected by Trust Auth Guard (Session 19 / L-051)

**Symptom:**
Local Homebrew PostgreSQL (trust auth, no password) rejected:
```
db_user and db_pass environment variables must be set
```

**Root cause:**
Guard was `if not user or not password:` — blocks empty password even when trust auth is valid.

**Exact fix:**
```python
# WRONG:
if not user or not password:
    raise SystemExit("db_user and db_pass environment variables must be set")

# CORRECT:
if not user:
    raise SystemExit("db_user environment variable must be set")
# Password may legitimately be empty for trust auth
```

---

## Common Error Diagnosis Patterns

### Pattern 1: "Silently Missing Rows"
→ Exception in `process_active_tracks` caught by runner's try/except.
→ Check: run with `print` injected at the top of the suspected method to verify control flow.
→ Known cases: E-031 (STP_F03), E-036 (sorted TypeError).

### Pattern 2: "Parity Swings Wildly Between Runs"
→ GlobalState contamination (E-032).
→ Fix: Always use subprocess isolation.

### Pattern 3: "Strategy Always Returns Same Value"
→ TrackerManager iteration bug (E-029).
→ Check for `for item in tracker` (wrong) vs `for item in tracker.tracker` (correct).

### Pattern 4: "Field Type Mismatch in DB"
→ Column type too narrow (E-025) OR case mismatch (E-024).
→ Prefer TEXT for fields with mixed int/string values.

### Pattern 5: "Pair 2 Behaves Like Pair 1"
→ Module-level state not reset (E-014) OR singleton contamination (E-032).
→ Use isolated subprocess.

### Pattern 6: "Import Works in Python but Fails in Harness"
→ WORKSPACE_ROOT path wrong (E-009).
→ Verify `parents[N]` resolves to `oasus_dev/`.

---

*Troubleshooting doc version: 1.0 — 2026-04-19*
