# OASUS Trading System — Troubleshooting Guide

> Catalog of known errors, their root causes, and exact fixes.  
> Updated every session when new errors are resolved.  
> **Purpose:** Resolve recurring issues in under 5 minutes.

---

## Error Index

| Code | Error | Component | Phase Found |
|------|-------|-----------|-------------|
| E-001 | `TypeError: 'list' object is not callable` | base_indicator.py | Phase 0 |
| E-002 | `IndexError: xlabel index N out of range` | GlobalState / CycleEngine | Phase 0 |
| E-003 | `FileNotFoundError: *_may.npy not found` | Static data loader | Any |
| E-004 | `ImportError: cannot import name X from refactor_crypto` | Stub files | Phase 0/1 |
| E-005 | Parity score 0.0 — no overlapping MACD values | Indicator parity test | Phase 0 |
| E-006 | `KeyError: 'macd'` on candle dict | Indicator engine | Phase 2+ |
| E-007 | Pair 2 output looks identical to pair 1 | State reset missing | Any |
| E-008 | `ImportError: C extension: None not built` (pandas) | data/processors/__init__.py | Phase 1 |
| E-023 | `cannot import name 'DatabaseMigrations'` | database/__init__.py after creating migrations/ package | Session 19 |
| E-024 | `column "mr" of relation "X" does not exist` | Migration DDL quoted column names vs. unquoted INSERT | Session 19 |
| E-025 | `invalid input syntax for type smallint: "END"` | MR column typed SMALLINT but cycle engine emits "END" string | Session 19 |
| E-026 | `db_user and db_pass environment variables must be set` (with empty password) | Password guard blocked trust auth (`if not user or not password`) | Session 19 |
| E-027 | abtc/peth/pbtc have 0% timestamp parity vs main_crypto in db_compare | MISC_CAP_BUY TpPdL conditions differ → track emits 471+ candles late | Session 19 |
| E-028 | `Error extracting MACD/Signal... signal=None` from `_extract_macd_signal` | Warmup candles in abtc/peth/pbtc have macd set but signal=None; cross() not cross_pure() called | Session 19 |
| E-029 | `TypeError: 'TrackerManager' object is not iterable` in tracker guards | `tracker` is the TrackerManager singleton; use `tracker.tracker` for the list | Session 22 |
| E-030 | peth/pbtc rows at wrong timestamps — TpPdLtime 07:05 instead of 12:19 | `should_start_c5_magnetic()` stubbed to False; MISC_MAGROUTE never created | Session 22 |
| E-031 | Chained MISC_STP_F03 rows 8-9 missing — silent TypeError in process_active_tracks | `dict.get("nPdL", inf)` returns `None` when key exists with value `None`; `float < None` raises TypeError caught silently | Session 24 |
| E-032 | Contaminated parity scores when running multiple pairs in same Python process | GlobalState singleton carries over; use isolated subprocess per pair | Session 24 |
| E-033 | MR field shows "END" in refactor but "MCEND" in MC output | MC's dataTransferDetail converts string MR→"MCEND"; refactor must emit "MCEND" not "END" for MRnum=3 | Session 25 |
| E-034 | DoubleHIT MCEND never fires — doublehit stays at 1 instead of 2 | MP-doublehit timing bug: `_make_fo3_hit_data` bakes stale doublehit=0; must patch `mag_ins["MAGDATA"]["MP-doublehit"]` after update | Session 25 |
| E-035 | abtc parity 86.4% — wrong pPdL vs nPdL in `_compute_f03_mag_hit` HIT path | `_make_fo3_hit_data` call passed `p_pdl` but MC passes `n_pdl` (one level deeper) | Session 25 |
| E-009 | `cycle_engine` probe returns False despite file loading fine in isolation | harness WORKSPACE_ROOT wrong path | Phase 1 |
| E-010 | `ModuleNotFoundError: No module named 'tabulate'` in TestIndicatorParity | test imported modules package (not base_indicator directly) | Phase 2 |
| E-011 | `NameError: name 'MAIN_SR_BREACHED' is not defined` | sr_manager.py isbreach()/breach_old() | Phase 3 |
| E-012 | SR `mainSR` mismatch between main_crypto and refactor_crypto | setlines() had `break` (wrong last-match behavior) | Phase 3 |
| E-013 | `AttributeError: 'dict' object has no attribute 'to_legacy_dict'` | status_processor.py | Phase 4 |
| E-014 | Pair N+1 cross detection is wrong (inherits pair N state) | Module-level `_last_cross` not reset between pair runs | Phase 4 |
| E-015 | `ImportError: attempted relative import with no known parent package` loading main_crypto cross.py | Relative import requires parent package setup in sys.modules | Phase 4 |
| E-016 | `ImportError: cannot import name 'global_state' from 'refactor_crypto.utils.helpers'` | Tandem handlers in status_processor.py | Phase 4 |
| E-017 | `GlobalState().reset_to_defaults()` silently does nothing | `_initialized` guard prevents `__init__()` re-run | Phase 4 |
| E-018 | `IndexError: xlabel index N out of range` in `process_cycle_status` | xlabels not populated, logging code runs before xlabels are set | Phase 4 |
| E-019 | Status machine processes only ONE handler per candle (wrong parity) | Dict-dispatch pattern vs. main_crypto's sequential `if` chain | Phase 4 |
| E-020 | `TestCrossDetectionParity` passes in isolation but fails in full suite (wrong first-cross candle) | `modules/__init__.py` shadows `modules.cross` submodule; `import modules.cross as x` returns function, not module; `last_cross` reset silently fails | Phase 5 |
| E-021 | `sling_validator.qualify()` misses patterns when C3MdL == C4MdL | Used `>` instead of `>=`; also `qualify_c2` had wrong optional arg signature | Phase 5 |
| E-022 | `AttributeError: 'bool' object has no attribute 'tandem_mdl'` | `global_state.tandem = False` overwrites TandemState dataclass with bool primitive | Phase 5 |
| E-036 | Aeth candle 16:49 row dropped silently | `sorted()` TypeError on Track (equal insert index) in `tracker_processor.py` | Session 26 |
| E-037 | A -> B replay gives 0 rows / empty B CSVs on a fresh Windows clone | `rows_sept_nmc_A_raw/*_V5_maincrypto.csv` are 23-24-byte symlink placeholders | 2026-10-28 (fixed 2026-11-12) |
| E-038 | `[REFUSED] <repo>: N file(s) hold content the hub lacks` from `sync_workspace_docs.py --apply` | no-data-loss guard: a mirror was edited | 2026-11-12 hand-off |
| E-039 | `The '<' operator is reserved for future use.` (PowerShell) | PowerShell 5.1 has no stdin redirection; pipes re-encode | 2026-11-10..12 VM loads |
| E-040 | `git clone` / `git ls-remote` of `new_main_aqset_story-`: `Repository not found` | account not a collaborator on that private repo, or the trailing dash missing | 2026-11-12 new-PC setup |
| E-041 | `AttributeError: 'NoneType' object has no attribute '__dict__'` loading a tool script by path | `@dataclass` + postponed annotations need the module in `sys.modules` | 2026-11-12 hub tools tests |
| E-042 | git `LF will be replaced by CRLF` / `CRLF will be replaced by LF` warnings | mixed EOL policy across PCs; `.sh` hooks break on CRLF | 2026-11-12 hand-off |

---

> Note: entries E-001..E-035 (and the "Diagnostic Commands" section) are old Mac layout history: their `/Users/nurdin/...`
> commands and `refactor_crypto/` / `main_crypto/` paths do not exist on a current PC; there use `<ROOT>/<repo>/...` paths
> (`<ROOT>` = the folder that holds the five repos). Entries E-037 and later are written for the current layout.

## E-036: `sorted()` TypeError — Aeth candle 16:49 row dropped silently (Session 26 / L-066)

**Symptom:** aeth parity 94.9%; row 9 shows `time=2024-02-29 19:43:00` instead of the expected `16:49:00 action=-2ndC`; no error
message. MISC_MAGROUTE fires isDone and emits the `-2ndC` row, but it never reaches `rows_produced`.

**Root cause:** `tracker_processor.py process_active_tracks` inserted new tracks with
`for insert_idx, new_track in sorted(tracks_to_insert, reverse=True):`. Two tuples with the same `insert_idx` fall through to
comparing `Track` objects (no `__lt__`) -> `TypeError` outside the per-track try/except, caught by the runner's
`except Exception: tracker_rows = []` -> all rows of that candle dropped. At aeth 16:49 MISC_MAGROUTE_MAIN and MISC_C4_CAP were
both inserted at index 2.

**Exact fix:** sort on the index only: `sorted(tracks_to_insert, key=lambda x: x[0], reverse=True)`
(legacy `refactor_crypto/cycles/processors/tracker_processor.py` ~line 367). Full entry: `../main_A_HLOC/07-troubleshooting.md` E-036.

**General rule:** any `sorted()` on tuples containing custom objects MUST use `key=` to avoid falling through to object
comparison (LESSONS-LEARNED L-066).

---

## E-013: `AttributeError: 'dict' object has no attribute 'to_legacy_dict'`

**Full symptom:**
```
AttributeError: 'dict' object has no attribute 'to_legacy_dict'
```
Status processor silently fails; `_stage_cycle_engine` loop catches exception, continues with 0 rows for all candles with cross events.

**Root cause:** `status_processor.py` called `context.point.to_legacy_dict()` and `context.point.macd`, `context.point.low`, `context.point.high` as object attribute accesses. When `context.point` is a plain dict (from harness `alldata`), these raise `AttributeError`.

**Fix:** Add `_point_dict(context)` static method to `StatusProcessor`:
```python
@staticmethod
def _point_dict(context) -> dict:
    pt = context.point
    if isinstance(pt, dict): return pt
    if hasattr(pt, 'to_legacy_dict'): return pt.to_legacy_dict()
    return {'i': getattr(pt,'i',None), 'o': getattr(pt,'o',None), ...}
```
Replace all occurrences of `context.point.to_legacy_dict()` with `self._point_dict(context)`.

**File:** `refactor_crypto/cycles/processors/status_processor.py`

---

## E-014: Pair N+1 cross detection inherits state from pair N

**Full symptom:** Pair 2 (abtc) shows cross events at candle indices matching pair 1 (aeth) patterns. Or: cross events happen too early or with wrong values for pairs processed after the first.

**Root cause:** `refactor_crypto/indicators/cross.py` uses `global _last_cross` as module-level state. Each pair run in the same Python process inherits the `_last_cross` value left by the previous pair.

**Fix:**
```python
# In refactor_runner._stage_cycle_engine(), at start of each pair:
from refactor_crypto.indicators.cross import reset_cross_state, cross_pure
reset_cross_state()   # reset module global (safety net)

_pair_last_cross = None  # per-pair state variable

# Per candle:
cross_result, _pair_last_cross = cross_pure(lastpoint, point, _pair_last_cross)
```

**Diagnostic:** Run two pairs sequentially and compare cross event candle indices — if pair 2 cross indices match pair 1 indices, state is leaking.

---

## E-015: `ImportError: attempted relative import with no known parent package` for main_crypto/modules/cross.py

**Full symptom:**
```
ImportError: attempted relative import with no known parent package
```
When loading `cross.py` with `importlib.util.spec_from_file_location("mc_cross", path)`.

**Root cause:** `cross.py` has `from .base_indicator import macd, signal` (relative import). Relative imports require `__package__` to be set to a known package name AND that package must exist in `sys.modules`.

**Fix:** Set up fake parent package before loading:
```python
import types, importlib.util as _ilu, sys

# 1. Load base_indicator into a namespace package
bi_spec = _ilu.spec_from_file_location("mc_test_modules.base_indicator", str(bi_path))
bi_mod = _ilu.module_from_spec(bi_spec); bi_mod.__package__ = "mc_test_modules"
bi_spec.loader.exec_module(bi_mod)
sys.modules["mc_test_modules.base_indicator"] = bi_mod

parent = types.ModuleType("mc_test_modules")
parent.base_indicator = bi_mod
sys.modules["mc_test_modules"] = parent

# 2. Load cross.py with __package__ set
mc_spec = _ilu.spec_from_file_location("mc_test_modules.cross", str(mc_cross_path))
mc_cross = _ilu.module_from_spec(mc_spec); mc_cross.__package__ = "mc_test_modules"
mc_spec.loader.exec_module(mc_cross)

# Note: main_crypto uses `last_cross` (not `_last_cross`) as the module variable name
mc_cross.last_cross = None  # reset state
```

---

## E-009: `cycle_engine` probe returns False — silently, no traceback

**Full symptom:**
```
probe_capabilities():
  OK: base_indicator
  OK: sr_manager
  FAIL: cycle_engine     ← fails silently, no stack trace visible
  OK: processing_ctx
  OK: cycle_state
```
Also see:
```
Warning: Could not import CycleEngine: C extension: None not built.
```
But importing `cycle_engine` in a FRESH Python process works fine.

**Root cause chain:**
1. Harness files (`refactor_runner.py`, `main_crypto_runner.py`) use `Path(__file__).resolve().parents[4]` to compute `WORKSPACE_ROOT`
2. `parents[4]` is `/Users/nurdin/Documents/SERVER_OASUS/` (wrong — one level too high)
3. `sys.path.insert(0, str(WORKSPACE_ROOT / "refactor_crypto"))` adds the OLD un-fixed copy of refactor_crypto to sys.path
4. When `core/engine/__init__.py` is imported, it tries `from refactor_crypto.core.engine.cycle_engine import CycleEngine`
5. cycle_engine's dependency `data/processors/__init__.py` resolves from the OLD copy, which still imports pandas
6. Pandas fails (numpy version), leaving `sys.modules['refactor_crypto.core.engine.cycle_engine'] = None`
7. All subsequent import attempts see `None` sentinel and raise `ImportError` immediately

**Fix:** Change `parents[4]` → `parents[3]` in both runner files:
```python
# Before (WRONG — points to SERVER_OASUS/)
WORKSPACE_ROOT = Path(__file__).resolve().parents[4]   # oasus_dev/

# After (CORRECT — points to oasus_dev/)
WORKSPACE_ROOT = Path(__file__).resolve().parents[3]   # oasus_dev/
```

**Verification:**
```bash
python3 -c "from pathlib import Path; p=Path('/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/tests/harness/refactor_runner.py'); [print(f'parents[{i}] = {p.parents[i]}') for i in range(5)]"
# parents[3] = /Users/nurdin/Documents/SERVER_OASUS/oasus_dev  ← correct
```

**Diagnostic command if re-encountered:**
```python
# In a Python session, after importing the harness runner:
import sys
print(sys.modules.get('refactor_crypto.core.engine.cycle_engine'))  # None = poisoned
# Then check which refactor_crypto is on sys.path:
[p for p in sys.path if 'refactor_crypto' in p or 'SERVER_OASUS' in p]
```

---

## E-010: `ModuleNotFoundError: No module named 'tabulate'` in TestIndicatorParity

**Context:** When `TestIndicatorParity` tries to import `modules.base_indicator` from main_crypto:
```python
import modules.base_indicator as mc_bi
```
Python first imports `modules/__init__.py` which does:
```python
from modules.cycles.news import checkNews
```
which imports `news.py`:
```python
from tabulate import tabulate  # tabulate not installed in aq-api-ss
```

**Fix:** Import `base_indicator.py` directly using `importlib.util` — bypasses the `modules` package entirely:
```python
import importlib.util as _ilu
_spec = _ilu.spec_from_file_location(
    "mc_base_indicator",
    str(WORKSPACE_ROOT / "main_crypto" / "modules" / "base_indicator.py"),
)
mc_bi = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(mc_bi)
```

**Rule:** Whenever you need to import a SINGLE file from `main_crypto/modules/` in isolation,
use `importlib.util.spec_from_file_location` instead of `import modules.x`, because
`modules/__init__.py` has heavy transitive imports.

---

## E-011: `NameError: name 'MAIN_SR_BREACHED' is not defined` in sr_manager

**Full error:**
```
NameError: name 'MAIN_SR_BREACHED' is not defined
  File "refactor_crypto/types_setup/managers/sr_manager.py", line 87, in isbreach
    elif h > self.o_mainSR > l: return MAIN_SR_BREACHED
```

**Root cause:**
`refactor_crypto/types_setup/managers/sr_manager.py` uses `MAIN_SR_BREACHED` and
`MAIN_SR_BREACHED__NEXTS` as names in `isbreach()`, `breach()`, and `breach_old()`, but
never defined them.  In `main_crypto/modules/types.py`, these are defined at module level:
```python
MAIN_SR_BREACHED = 0x01       # = 1
MAIN_SR_BREACHED__NEXTS = 0x02  # = 2
```

Additional symptom: `breach()` returned string literals `"MAIN_SR_BREACHED"` instead of
the integer constant `1`. Any caller doing `if result == 1` would fail to match.

**Fix:**
Add to top of `refactor_crypto/types_setup/managers/sr_manager.py`:
```python
MAIN_SR_BREACHED = 0x01
MAIN_SR_BREACHED__NEXTS = 0x02
```
Change `breach()` to use the constants: `return MAIN_SR_BREACHED` not `return "MAIN_SR_BREACHED"`.

**Prevention:** Whenever porting a return value from main_crypto, trace all constant names
used in the function body and verify they are defined in the target module's scope.

---

## E-012: SR `mainSR` mismatch — `setlines()` `break` vs no-break

**Symptom:**
```
AssertionError: [aeth] mainSR mismatch: main_crypto=3302.27 refactor=3302.27
# (values matched in this test, but for wide candles they would differ)
```
Or more specifically: after `setlines()` on the same candle data, `mainSR` or `mainSRi`
differs between main_crypto and refactor_crypto.

**Root cause:**
`main_crypto/modules/types.py SRManager.setlines()` has NO `break` in the inner loop
over SR lines. All lines j are checked for each candle i; the LAST matching pair wins.
If a candle's price range (h-l) spans two or more SR lines ($35 spacing for ETH), the
HIGHEST matching SR line is selected.

`refactor_crypto/types_setup/managers/sr_manager.py` had `break` after the first match
per candle — causing the LOWEST matching SR line to be selected when multiple lines fall
within a candle's range.

**Fix:**
Remove the `break` from `setlines()` inner loop.  The line is after the `self.mainSRi = j`
assignment.  Add a comment explaining why:
```python
# NO break — matches main_crypto which processes all lines per candle
```

**Verification:**
```bash
pytest refactor_crypto/tests/test_parallel_parity.py::TestSRParity::test_setlines_parity -v
```
All 6 pairs must show PASSED.

---

## E-008: `ImportError: C extension: None not built` (pandas) on cycle_engine import

**Full error:**
```
ImportError: C extension: None not built. If you want to import pandas from the source
directory, you may need to run 'python setup.py build_ext' to build the C extensions first.
```

Preceded by:
```
ImportError: this version of pandas is incompatible with numpy < 1.22.4
your numpy version is 1.21.4.
```

**Root cause:** `refactor_crypto/data/processors/__init__.py` was eagerly importing `RawDataProcessor` and `DataCombiner`. Both files do `import pandas as pd` at module level. In the `aq-api-ss` conda environment, numpy==1.21.4 is installed, but the pandas version requires numpy≥1.22.4. This causes a cascade:
```
cycle_engine.py
  → data/processors/data_table_processor.py
  → data/processors/__init__.py         ← was importing RawDataProcessor
  → data/processors/raw_processor.py
  → import pandas as pd                  ← FAILS
```

**Fix:** Remove the two pandas-dependent eager imports from `data/processors/__init__.py`:
```python
# REMOVED from __init__.py:
# from .raw_processor import RawDataProcessor
# from .data_combiner import DataCombiner

# These must now be imported DIRECTLY from their submodules:
from refactor_crypto.data.processors.raw_processor import RawDataProcessor
from refactor_crypto.data.processors.data_combiner import DataCombiner
```

**File fixed:** `refactor_crypto/data/processors/__init__.py` — kept only 5 non-pandas processors.

**Also fix:** Lazy-import `pandas` and `pytz` inside functions in harness runner files:
```python
# In combine_data_static():
import pandas as pd  # lazy: requires numpy>=1.22.4

# In run_pair() step 5:
import pytz  # lazy: bundled with pandas-dependent env
```

**Environment note:** `aq-api-ss` has numpy==1.21.4. Upgrading numpy would also solve this, but may break main_crypto which depends on specific numpy behavior. Fix at the import level instead.

---

## E-001: `TypeError: 'list' object is not callable`

**Full error:**
```
TypeError: 'list' object is not callable
  File "main_crypto/modules/base_indicator.py", line 263, in writeRequiredProperties
    data[i]['macd'] = macd(data[:i])
```

**Root cause:**  
The reset function executed `bi_mod.macd = []` or `bi_mod.signal = []`, overwriting the `macd()` and `signal()` function objects with empty lists. On the next call to `writeRequiredProperties()`, `macd(data[:i])` tries to call a list as a function.

**Fix:**
```python
# WRONG — overwrites functions:
import modules.base_indicator as bi_mod
bi_mod.macd = []      # ❌ Overwrites function!
bi_mod.signal = []    # ❌ Overwrites function!

# CORRECT — reset only the actual state variables:
bi_mod.intial_sma = True
bi_mod.latest_ema12 = None
bi_mod.latest_ema26 = None
# macd and signal are functions — never touch them
```

**Prevention:** In `reset_main_crypto_state()`, explicitly document which variables are functions vs state.

---

## E-002: `IndexError: xlabel index N out of range (max: -1)`

**Full error:**
```
IndexError: xlabel index 26 out of range (max: -1)
  File "refactor_crypto/utils/helpers.py", line X, in get_xlabel
    return GlobalState().xlabels[index]
```

**Root cause:**  
`GlobalState` is a singleton. Its `.xlabels` list defaults to `[]`. `CycleEngine` tries to look up xlabel at a candle index before the list has been populated.

**Fix:**
```python
# Before creating CycleEngine, populate GlobalState.xlabels:
from refactor_crypto.cycles.state.global_state import GlobalState

# Build xlabels list (same format as main_crypto xlabel_set())
xlabels = [format_xlabel(candle) for candle in all_candles]

# Set on singleton BEFORE creating engine
gs = GlobalState()
gs.xlabels = list(xlabels)

# Now safe to create engine
engine = CycleEngine(processing_context)
```

**Prevention:** The `ProcessingContext` factory should always populate GlobalState.xlabels as part of initialization.

---

## E-003: `FileNotFoundError: datastatic/output_ohlc_{pair}_may.npy not found`

**Full error:**
```
FileNotFoundError: [Errno 2] No such file or directory:
  'datastatic/output_ohlc_aeth_may.npy'
```

**Root cause:**  
`loaddatastatic()` in `main_crypto/main1.py` uses hardcoded "may" file paths. The may files are stubs (278 bytes each) that contain no real data.

**Fix:**  
Bypass `loaddatastatic()` and load march files directly:
```python
import numpy as np

pair = "aeth"
ohlc = np.load(f"main_crypto/datastatic/output_ohlc_{pair}_march.npy", allow_pickle=True)
bidask = np.load(f"main_crypto/datastatic/bidask_{pair}_march.npy", allow_pickle=True)
```

**In the harness:** `main_crypto_runner.py::load_march_ohlc()` and `load_march_bidask()` do this correctly — use those functions.

---

## E-004: `ImportError: cannot import name X from refactor_crypto`

**Full error examples:**
```
ImportError: cannot import name 'tracker_manager' from 'refactor_crypto.cycles'
ImportError: cannot import name 'add_to_history' from 'refactor_crypto.cycles.processors.cycle_processor'
ImportError: cannot import name 'single_engine' from 'refactor_crypto.aq.engines'
```

**Root cause:**  
Phase 1 work incomplete. Empty stub files or missing function definitions.

**Fix (Phase 1):**  
For each missing import:
1. Find where the function SHOULD be defined (follow the import path)
2. If the file exists but is empty: add a stub with `NotImplementedError`
3. If the file doesn't exist: create it with the stub

```python
# Stub pattern — explicit, traceable, not silently wrong:
def add_to_history(data: dict, history: list) -> list:
    """Add entry to history. [Phase 1 stub — implement in Phase 4]"""
    raise NotImplementedError(
        "add_to_history is a Phase 4 task. "
        "See docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md Phase 4."
    )
```

**List of known missing imports** (as of Phase 0 end):
- `tracker_manager` — should be in `refactor_crypto/cycles/processors/tracker_processor.py`
- `add_to_history` — should be in `refactor_crypto/cycles/processors/cycle_processor.py`
- `_update_pdh_tracking` — should be in `refactor_crypto/cycles/processors/status_processor.py`
- `single_engine` — file exists but is empty: `refactor_crypto/aq/engines/single_engine.py`
- `collection_engine` — file exists but is empty: `refactor_crypto/aq/engines/collection_engine.py`
- `storage` — file exists but is empty: `refactor_crypto/aq/data/storage.py`
- `adapters` — file exists but is empty: `refactor_crypto/aq/data/adapters.py`

---

## E-005: Parity score 0.0 — no overlapping MACD values to compare

**Pytest output:**
```
SKIP [pair] No overlapping MACD values to compare in 60-candle dataset
```

**Root cause (version 1):**  
The test was comparing snapshot row 0 from main_crypto (candle ~322) against snapshot row 0 from refactor_crypto (candle ~35). These are different candles; MACD values naturally differ.

**Root cause (version 2):**  
The 60-candle test slice starts at candle 0. MACD is not available until candle ~35 (needs EMA warmup). The loop `for i in range(35, len(main_candles))` may produce zero comparisons if both implementations return None for all MACD values in that range.

**Fix:**  
Verify both implementations compute MACD on the same 60-candle slice:
```python
# Diagnostic: print MACD values at index 35-45
for i in range(35, 45):
    print(f"candle {i}: main={main_candles[i].get('macd')}, refactor={refactor_candles[i].get('macd')}")
```

If `refactor_crypto` returns None: check that `reset_indicator_state()` was called before `rc_wrp()` and that `stream_data=True` is passed.

---

## E-006: `KeyError: 'macd'` on candle dict

**Full error:**
```
KeyError: 'macd'
  File "refactor_crypto/cycles/processors/cycle_processor.py", line X
    macd_val = ctx.candle['macd']
```

**Root cause:**  
Accessing `candle['macd']` before `writeRequiredProperties()` has been called, or for a candle index < 35 where MACD hasn't been computed yet.

**Fix:**
```python
# Use .get() with a default:
macd_val = ctx.candle.get('macd')
if macd_val is None:
    return  # Not enough candle history yet

# Or check index:
if ctx.candle_index < 35:
    return  # EMA warmup period
```

**Prevention:** The indicator engine should always run FIRST in the pipeline. Use `process_candle()` method that enforces engine order.

---

## E-007: Pair 2 output looks identical to pair 1 (wrong results, no error)

**Symptom:**  
When running multiple pairs in sequence, pair 2's `Transferdata_tablereal` rows show the same values as pair 1. No exception is raised.

**Root cause:**  
State reset between pairs was incomplete. Module-level globals from pair 1's run contaminate pair 2's run.

**Diagnosis:**
```python
# Before pair 2 run, check these are reset:
import modules.cycles as cy_mod
print(f"Transferdata_tablereal len before pair 2: {len(cy_mod.Transferdata_tablereal)}")
# Should be 0 after reset
```

**Fix:**  
Ensure `reset_main_crypto_state()` resets ALL globals. Add a verification step:
```python
def reset_main_crypto_state():
    import modules.base_indicator as bi
    import modules.cycles as cy
    import modules.dummy as dm

    # base_indicator state
    bi.intial_sma = True
    bi.latest_ema12 = None
    bi.latest_ema26 = None

    # cycles globals (check __init__.py for full list)
    cy.Transferdata_tablereal = []
    cy.allTrackData = []
    cy.allcycledata = []
    cy.crossdetect = False
    cy.cross_val = 0.0
    cy.countC = 0
    # ... ALL cycle globals must be reset

    # dummy globals
    dm.allOrders = []
    dm.allTracker = []
    dm.allData = []
```

---

## Diagnostic Commands

### Run parity harness for one pair
```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
python refactor_crypto/tests/harness/main_crypto_runner.py aeth --rows 3
python refactor_crypto/tests/harness/refactor_runner.py aeth --rows 3
python refactor_crypto/tests/harness/diff_engine.py aeth
```

### Run all parity tests
```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
pytest refactor_crypto/tests/test_parallel_parity.py -v
pytest refactor_crypto/tests/test_parallel_parity.py -v -k aeth
pytest refactor_crypto/tests/test_parallel_parity.py -v --capture=no  # see logs
```

### Check what refactor_crypto can import
```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
python -c "
from refactor_crypto.tests.harness.refactor_runner import probe_capabilities
caps = probe_capabilities()
for k, v in caps.items():
    print(f'  {k}: {\"OK\" if v else \"FAIL\"}')"
```

### Check for stub files (empty but exist)
```bash
find /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto -name "*.py" -empty
```

### Verify march data files exist and have content
```bash
ls -lh /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/datastatic/*march*.npy
```

---

## Template for New Entries

```markdown
## E-NNN: [Short error description]

**Full error:**
\```
[paste actual error text]
\```

**Root cause:**
[explanation]

**Fix:**
\```python
[code]
\```

**Prevention:** [how to avoid in future]

---

## E-016: `ImportError: cannot import name 'global_state' from 'refactor_crypto.utils.helpers'`

**Full symptom:**
```
ImportError: cannot import name 'global_state' from 'refactor_crypto.utils.helpers'
```
Occurs in `_handle_c4_tandem_transition`, `_handle_c5_tandem_transition`, `_handle_c6_tandem_transition`, `_process_status_12`.

**Root cause:** These handlers had `from ...utils.helpers import global_state`. `helpers.py` only exports functions — it does NOT export any `global_state` object.

**Fix:**
```python
# WRONG
from ...utils.helpers import global_state
global_state.last_tandem = C4_C2

# CORRECT
from refactor_crypto.cycles.state.global_state import GlobalState
GlobalState().tandem.last_tandem = C4_C2
```

**Prevention:** Never import state objects from `helpers.py`. Always use `GlobalState()` singleton for state access.

---

## E-017: `GlobalState().reset_to_defaults()` silently does nothing

**Full symptom:** Tests that call `GlobalState().reset_to_defaults()` still see stale state from previous tests. The GlobalState singleton carries status, pdh_pn, cycle data from the previous test.

**Root cause:** `reset_to_defaults()` calls `self.__init__()`, but `__init__()` starts with `if self._initialized: return` — so it returns immediately without resetting anything.

**Fix:**
```python
# In GlobalState.reset_to_defaults():
def reset_to_defaults(self):
    with self._lock:
        self._initialized = False   # Allow __init__ to re-run
        self.__init__()
```

**Prevention:** When writing or modifying singleton `reset` methods that call `__init__`, always verify that `__init__` can actually re-run (clear any `_initialized` guards first).

---

## E-018: `IndexError: xlabel index N out of range` in `process_cycle_status`

**Full symptom:**
```
IndexError: xlabel index 5 out of range (max: -1)
```
Occurs in `process_cycle_status` logging block when xlabels is empty.

**Root cause:** `process_cycle_status` calls `xlabels(context.i)` for logging before xlabels are populated in GlobalState.

**Fix:** Guard the xlabels call:
```python
if context.cross:
    try:
        from ...utils.helpers import get_xlabel as xlabels
        ctime = xlabels(context.i)
    except (IndexError, Exception):
        ctime = f"candle_{context.i}"
```

**Prevention:** When writing logging code that accesses GlobalState, always guard against IndexError / empty state — especially during unit testing where xlabels may not be populated. Alternatively, pre-populate xlabels in test helpers.

---

## E-019: Status machine processes only ONE handler per candle (wrong behavioral parity)

**Full symptom:** Parity tests fail — C1 state transitions don't match main_crypto timing. Status transitions happen one candle late compared to main_crypto.

**Root cause:** `process_cycle_status()` used dict dispatch:
```python
handler = status_handlers.get(self.status)
if handler:
    result = handler(context, cycle_state)
```
Only ONE handler runs per candle. But main_crypto uses sequential `if` blocks:
```python
if status == 0 and not timeskip: ...  # can set status=1
if status == 1 and not timeskip: ...  # runs SAME CANDLE if 0→1 above!
```
When status transitions 0→1 within a candle, status_1 also fires on that same candle.

**Fix:** Replace dict dispatch with sequential `if` chain (all plain `if`, NOT `elif`):
```python
if self.status == 0: result = self._process_status_0(context, cycle_state)
if self.status == 1: result = self._process_status_1(context, cycle_state)
if self.status == 2: result = self._process_status_2(context, cycle_state)
# ... through 12
global_state.status = self.status
```

**Prevention:** Any code ported from `main_crypto/modules/cycles/__init__.py` that has sequential `if status == N` blocks MUST use sequential `if` (not `elif`) in the refactored version.

---

## E-020: `TestCrossDetectionParity` passes in isolation but fails in full suite

**Full symptom:**
```
FAIL: test_cross_events_match_main_crypto[aeth]
  AssertionError: main_crypto first cross at candle 52, refactor first cross at candle 41
  (or vice versa — they differ only when run after TestMainCryptoPipeline)
```

**Root cause:** `main_crypto/modules/__init__.py` line 6 does `from .cross import cross`. This adds the cross **function** as the `cross` attribute of the `modules` package. When `TestCrossDetectionParity.setup_method` calls:
```python
import modules.cross as cross_mod
cross_mod.last_cross = None
```
Python resolves `modules.cross` via `getattr(modules, 'cross')` which returns the **function**, NOT the module. Setting `last_cross` on a function object silently does nothing. The real module (`sys.modules['modules.cross']`) still has `last_cross = 1` from the previous 44,489-candle pipeline run.

**Fix:** Use `sys.modules.get("modules.cross")` to access the true module:
```python
cross_module = sys.modules.get("modules.cross")
if cross_module is not None and hasattr(cross_module, "last_cross"):
    cross_module.last_cross = None
```

**Location:** `refactor_crypto/tests/test_parallel_parity.py` — `TestCrossDetectionParity.setup_method` and `_compute_main_crypto_cross_events`.

**Diagnostic:** Run `TestCrossDetectionParity` alone → PASSES. Run full suite → FAILS. Confirms module-level state contamination from earlier test in same process.

---

## E-021: `sling_validator.qualify()` misses equal-MDL patterns; `qualify_c2` wrong signature

**Full symptom:**
Sling patterns not detected when `C3MdL == C4MdL` (prices at same level). `StatusProcessor` calls to `SlingValidator().qualify_c2()` raise `TypeError: qualify_c2() takes 3 positional arguments but 4 were given`.

**Root cause (part 1):** `qualify()` used `>` instead of `>=`:
```python
# Wrong:
return C3MdL > C4MdL  # misses C3 == C4 case

# Correct (main_crypto behavior):
return C3MdL >= C4MdL
```

**Root cause (part 2):** `qualify_c2()` was defined with optional `C4MdL` parameter:
```python
# Wrong:
def qualify_c2(C2MdL, C3MdL=None, C4MdL=None) -> bool:

# Correct (matching main_crypto):
def qualify_c2(C2MdL: float, C3MdL: float) -> bool:
    return C2MdL >= C3MdL
```

**Fix:** Updated `refactor_crypto/cycles/validators/sling_validator.py` with `>=` throughout and correct `qualify_c2` signature.

**Rule:** When porting comparison logic from main_crypto, always verify `>` vs `>=`. Use equality checks in test cases: `qualify(5.0, 5.0)` must return `True`.

---

## E-022: `AttributeError: 'bool' object has no attribute 'tandem_mdl'`

**Full symptom:**
```
AttributeError: 'bool' object has no attribute 'tandem_mdl'
```
Raised on the candle AFTER a tandem reset in `cycle_engine.py`.

**Root cause:** `_handle_tandem_logic()` contained:
```python
self.global_state.tandem = False       # BUG: overwrites TandemState object!
self.global_state.tandem_mdl = {}      # BUG: flat attribute (doesn't exist)
```
`GlobalState.tandem` is a `TandemState` dataclass. Assigning `= False` replaces the entire dataclass with a boolean primitive. On the next candle, `global_state.tandem.tandem_mdl` raises `AttributeError: 'bool' object has no attribute 'tandem_mdl'`.

**Fix:** Assign to the FIELDS of the TandemState dataclass:
```python
self.global_state.tandem.tandem = False      # set the bool FIELD
self.global_state.tandem.tandem_mdl = {}     # set the dict FIELD
self.global_state.tandem.tandem_pdl = {}
self.global_state.tandem.last_tandem = C7_C2
```

**Location:** `refactor_crypto/core/engine/cycle_engine.py` — `_handle_tandem_logic()`.

**Rule:** Never assign `global_state.<sub_object> = primitive`. Always assign to the nested field. GlobalState sub-objects (tandem, pdh_tracking, capacity_route, aq_variables) are all dataclasses.

---

## E-023: `cannot import name 'DatabaseMigrations' from 'refactor_crypto.database.migrations'`

**Full symptom:**
```
ImportError: cannot import name 'DatabaseMigrations' from 'refactor_crypto.database.migrations'
```

**Root cause:** `database/__init__.py` had `from .migrations import DatabaseMigrations`. When only `database/migrations.py` existed, `.migrations` resolved to the module file which had `DatabaseMigrations` defined. After creating `database/migrations/` as a package (directory), Python resolves `.migrations` to the package instead — which has no `DatabaseMigrations` export. Python always prefers packages over same-named modules.

**Fix:** Remove `from .migrations import DatabaseMigrations` from `database/__init__.py` and remove `'DatabaseMigrations'` from `__all__`. The migrations CLI is invoked directly via `python -m refactor_crypto.database.migrations.run_migrations`, not via the package API.

**Files:** `refactor_crypto/database/__init__.py` (lines 9, 22)

**Rule:** When converting `module.py` → `module/` package, audit all sibling `__init__.py` files for `from .module import X`. The conversion is non-backward-compatible.

---

## E-024: `column "mr" of relation "X" does not exist` (DB write fails after migration)

**Full symptom:**
```
Database error: column "mr" of relation "poly_eurusd_result" does not exist
LINE 6: ...('pk_value','2024-03-29 16:21:00','3xn2ndC',1,'082808db'...
```

**Root cause:** Migration 001 used quoted column names in DDL (`"MR"`, `"MC_id"`, `"EntryType"`). PostgreSQL stores quoted identifiers as case-sensitive. The INSERT in `DatabaseHandler._get_insert_query()` uses unquoted column names (`MR`, `MC_id`, `EntryType`) which PostgreSQL folds to lowercase (`mr`, `mc_id`, `entrytype`). The lowercase names do not match the case-sensitive `"MR"` column. Result: column not found.

**Fix:** Create migration 002 that drops all 18 tables and recreates them with all-lowercase unquoted column names: `mr`, `mc_id`, `entrytype`, `exittype`, `aqnum`, `aqgtatype`, `ms_cbs_tppdl`, `tppdlnum`, `tppdltime`, `aqsingledata`, `aqsingledataaqh`.

```bash
db_user=<user> db_pass='' python -m refactor_crypto.database.migrations.run_migrations
# Applied 002_fix_column_case.sql
```

**Files:** `refactor_crypto/database/migrations/002_fix_column_case.sql`

**Rule:** Always use lowercase unquoted column names in PostgreSQL DDL. Never mix quoted DDL names with unquoted INSERT names. If application code uses mixed-case dict keys (e.g. `row["MR"]`), handle the casing in Python — not in SQL.

---

## E-025: `invalid input syntax for type smallint: "END"` (MR column type wrong)

**Full symptom:**
```
Database error: invalid input syntax for type smallint: "END"
LINE 6: ...808db___27a17fa4','2024-03-29 16:21:00','3xn2ndC','END','082...
```
Affects peth and fxbtc pairs only. aeth/abtc/fxeth/pbtc work fine (their MR values are always integers in the test window).

**Root cause:** `mr` column was `SMALLINT`. The cycle engine emits `MR = "END"` as a sentinel string for route termination. `SMALLINT` rejects non-numeric strings. Not all pairs trigger the "END" sentinel in the same test candle window.

**Fix:** Create migration 003: `ALTER COLUMN mr TYPE TEXT` on all 18 tables. Text preserves both integer route IDs (`"1"`, `"2"`) and sentinel strings (`"END"`).

```bash
db_user=<user> db_pass='' python -m refactor_crypto.database.migrations.run_migrations
# Applied 003_fix_mr_column_type.sql
```

**Files:** `refactor_crypto/database/migrations/003_fix_mr_column_type.sql`

**Rule:** Check ALL 6 pairs' data before assigning numeric types to cycle engine output columns. MR (Magnetic Route) carries integer IDs during active routes AND string sentinels at route boundaries. Use TEXT to preserve all valid values.

---

## E-026: `db_user and db_pass environment variables must be set` (trust auth blocked)

**Full symptom:**
```
Exit code 1: db_user and db_pass environment variables must be set
```
Occurs when running with `db_pass=''` on local Homebrew PostgreSQL.

**Root cause:** Connection guard was `if not user or not password:`. Empty string `""` is falsy in Python. Local Homebrew PostgreSQL uses trust authentication — no password is required or provided. `db_pass=""` is the correct value for trust auth, but the guard rejected it.

**Fix:** Change guard to `if not user:` — only username is structurally required. Password may legitimately be empty for trust auth.

**Files:** 
- `refactor_crypto/database/migrations/run_migrations.py` — `_connect()` function
- `refactor_crypto/runners/static_runner.py` — `_build_db_config()` function

**Rule:** Never guard on empty password in PostgreSQL setup code. Trust auth (passwordless) is standard for local development, CI, and Docker-internal networking. Only guard on missing username.

---

## E-027: abtc/peth/pbtc have 0% timestamp parity vs main_crypto in db_compare

**Full symptom:**
```
abtc: Timestamp matches: 0/3
peth: Timestamp matches: 0/3
pbtc: Timestamp matches: 0/3
```
Main_crypto fires rows at e.g. `15:41, 15:49, 16:05` but none of these timestamps appear in the DB.

**Root cause:** The MISC_CAP_BUY track in refactor emits 471+ candles later than main_crypto due to TpPdL path divergence:
1. For abtc: MISC_CAP_BUY track created at candle 314 (15:13). First `+2ndC` cross at candle 332 sets TpPdL entries. But at fC candle 342 (cross=-1), TpPdL['6']/['4'] Active conditions are not met → no MISC_MAGROUTE transition.
2. Track persists, emitting only at candle 813 (23:32, cross=-0.1) — 471 candles late.
3. aeth is aligned because both systems create the critical MISC_C4_CAP at the same candle → same MC_id timing.

**Diagnostic commands:**
```bash
# See the timestamp gap clearly
python refactor_crypto/tests/harness/db_compare.py abtc --verbose
# See which cross triggers each system's first row
python refactor_crypto/tests/harness/diff_engine.py abtc
```

**Fix (pending):** Requires deep audit of:
1. What `buy_price` / `bbs` / `cbp_valid` values are at the first `+2ndC` cross for abtc
2. Why TpPdL['6'] or ['4'] isn't Active when `fC=-1` fires at candle 342
3. Cross-check against main_crypto lines 2737-2847 (buy_price==False, positive 2ndC branch)

**Files to investigate:**
- `refactor_crypto/cycles/processors/tracker_processor.py` — `_run_cap_buy()`, lines 696-762
- `main_crypto/modules/cycles/__init__.py` — lines 2737-2847 (buy_price path), 2889-3013 (fC=-1 path)

---

## E-028: `Error extracting MACD/Signal... signal=None` spam in CycleEngine logs

**Full symptom:**
```
Error extracting MACD/Signal from {..., 'macd': 167.21, 'signal': None}: float() argument must be a string or a real number, not 'NoneType'
```
Dozens of these during abtc/pbtc warmup phase (candles 25-42).

**Root cause:** For abtc/pbtc, `writeRequiredProperties()` populates `macd` before `signal` is available (EMA warmup period takes slightly longer for signal). `CycleEngine._init_validation_cross()` calls `cross()` (stateful, not cross_pure) internally. The cross() function → `_extract_macd_signal()` → float(None) → TypeError.

**Effect:** Non-fatal — cross detection falls back to False. The error prints are from `_extract_macd_signal()` debug logging, not from cross_pure (which correctly guards `if macd is None`).

**Fix:** Add `if signal is None: return False, last_cross` guard in `cross_pure` (already present) and suppress the print in `_extract_macd_signal` by converting to a proper None check before the float conversion.

**File:** `refactor_crypto/indicators/cross.py` — `_extract_macd_signal()` function

---

## E-029: `NameError: name 'c4_mdl_maac' is not defined` (silent, caught by try/except)

**Full symptom:** No error visible in logs. `peth`/`pbtc` parity stays at ~56%. TrackerProcessor silently returns `[]` for all candles where `status==7 and cross==-1`.

**Root cause:** Typo in `_init_cap()` method: `c4_mdl_maac` instead of `c4_mdl_macd`. The method is called inside `process_active_tracks` which is wrapped in `try: ... except Exception as _tp_exc: log.warning(...)`. The NameError is caught and logged as a warning, but the warning is at INFO level — hidden in normal log output.

**Fix:** Change `c4_mdl_maac` → `c4_mdl_macd` (2 occurrences in logic, 1 in comment) in `_init_cap()`.

**File:** `refactor_crypto/cycles/processors/tracker_processor.py` — `_init_cap()` static method

**Prevention:** After any edit to `_init_cap`, run: `grep -n "c4_mdl_ma" tracker_processor.py` to verify the variable name is correct.

---

## JSONDecodeError at multi-GB char offset in test_parity_vs_reference / test_replay_compare (System B)

**Symptom:** L1 suite reds (19) all in `test_parity_vs_reference.py` + `test_replay_compare.py`:
`json.decoder.JSONDecodeError: Expecting property name … (char 5433575238)` (~5.4 GB into the file).

**Cause:** the harness reads `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_full.json`; the `aeth`
(5.2 GB) + `fxeth` (9.4 GB) files are bloated+corrupt. Bloat = the LEVER-1 `MCMRByKey` ledger
(`{candle}|{cMC-id}` → `MCMR*id_mag`) deep-copied into EVERY per-row snapshot during a prior regeneration
→ quadratic growth → truncated JSON. See F-056.

**Fix:** regenerate those two row JSONs (or delete the corrupt ones — untracked, needs user OK per R7). The
row serializer must project only the per-candle `MCMR` transient, NOT the `MCMRByKey` ledger (keep the ledger
in a single run-scoped side map). NOT a System-B logic regression — integrity 47/47 + cold gates stay green.

**Prevention:** when building the per-row `aq_single_output` serializer, assert the emitted payload contains
no `MCMRByKey` (F-055/F-056 boundary).

---

## E-030: `AttributeError: 'SRManager' object has no attribute 'nextS'` on poly — stale `.env` allsr bracket

**Full symptom:** Engine crashes on the first poly candle with `AttributeError: 'SRManager' object has no attribute 'nextS'`. Amarkets and fx pairs run fine; only poly (ethusd/btcusd) crashes.

**Root cause:** `reference_main_crypto2/.env` `allsr_ethusd_poly` (and `allsr_btcusd_poly`) contain SR lines from a prior price regime. When the current spot price falls below the minimum SR line in the list, `SRManager.setlines` cannot find a bracketing line → internal `nextS`/`prevS` pointers are never set → AttributeError on the first candle.

**Fix:** Override the stale `allsr_*` env values with `sr_config` static brackets that cover the current price:
- ETH: `ETH_SR 1495–5012`
- BTC: `BTC_SR 40000–113500`

On the live server (2026-06-30): all 6 `allsr_*` env vars set to sr_config values; original values commented `#SR_BAK_20260630` (not deleted). See L-199.

**Prevention:** Before any engine run, verify the minimum SR line in the `.env` allsr block is below the current spot price. If spot is outside the SR bracket, update to `sr_config` values.

---

## E-031: Poly output ~40% short / stops mid-month — wrong candle feed direction

**Full symptom:** Poly pair output contains only ~40–60% of expected rows and stops well before the end of the date range (e.g., peth stops Jun 23 instead of Jun 25). Amarkets and fx pairs are unaffected.

**Root cause:** `reference_main_crypto2/main1.py` contains `dataRaw = dataRaw[::-1]` for poly only — it expects the poly feed in DESCENDING order (matching the live Polygon `get_aggs(sort=desc)` API). If the local npy was fetched with `list_aggs` (which returns ASCENDING), feeding it directly gives the engine a backwards-ordered series → MACD/EMA/cycles computed in reverse → short/mismatched output.

**Fix:** Reverse the poly npy before feeding it to the engine: `feed = list(raw_poly)[::-1]` so the engine's built-in reversal restores correct chronological ascending order. See L-200.

**File:** `pipeline_runs/may_2025_A_to_B/gen_v2_dashboard_csv.py` (poly branch). Amarkets/fx do NOT need reversing (engine has no `[::-1]` for those providers).

**Prevention:** Whenever feeding poly npy into `reference_main_crypto2`, always check whether the npy was fetched ascending or descending and feed DESCENDING so the engine's reversal is a no-op producing ascending output.

## E-032: `main_aqsingle` L1 shows "7 failed, 890 passed" (test_b27_1 / test_b28_1, `'None'.endswith` AssertionError)

**Full symptom:** `python3.10 -m pytest main_aqsingle/tests/ -q` reports 7 failures in `TestSiteBPureCloseEmitMissing` (test_b27_1_pure_close_emit.py) and `TestCloseRowRedesign` (test_b28_1_close_row_redesign.py), e.g. `AssertionError: <built-in method endswith of str object> = 'None'.endswith`.

**Root cause:** These are **not** System-B bugs. Both files are **untracked** TDD-RED scaffolds that test **System A** (`main_crypto`'s `TrackerProcessor._emit_close_row`), belong to `docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md` (the descoped A+B close-row fusion, F-020/F-026), and are RED by explicit docstring design because `_emit_close_row` was never implemented in System A. They are inconsistently skip-guarded (only `test_placeholder` has `@pytest.mark.skip`). See F-063, L-201.

**Fix (do NOT weaken assertions):** Classify first (untracked + docstring RED + imports `main_crypto`). Recommended disposition: add module-level `pytestmark = pytest.mark.skipif(not _EMIT_SITE_B_PURE_CLOSE, reason="P1.3/B28 out-of-scope for System B; F-020/F-026")`, or relocate both files to `main_crypto/tests/`. Not applied automatically — it's a System-A/Option-B hygiene call.

**Prevention:** The System-B verdict is the cold oracle (b) + L2 integrity + L3 peth prod gate — all green (F-062). Do not read these 7 out-of-scope reds as a System-B faithfulness failure.

---

## E-037: A -> B replay gives 0 rows / empty B CSVs on a fresh Windows clone (V5 symlink placeholders)

**Full symptom:** `pipeline/sept_runners/gen_full_columns_csv.py` (or `tools/replay_A_into_B.py`) writes B CSVs with no data rows;
`data_source/rows_sept_nmc_A_raw/<pair>_V5_maincrypto.csv` are 23-24 bytes each (the target file name). `bootstrap_workspace.py` prints
`[warn] 6 placeholder file(s) instead of symlinks: ...`.

**Root cause:** the six V5 files are git symlinks (mode 120000) to `<pair>_new_maincrypto.csv`. With `core.symlinks=false` (Windows
default) git checks them out as text files holding the link target. Before 2026-11-12 an in-repo run would have overwritten the
tracked B output with empty files (LAPTOP2-S1, 2026-10-28, used a scratch `OASUS_ROOT`). See L-204.

**Fix:** since A `52429f1` the runners (`gen_full_columns_csv.py` `source_file()`, `replay_A_into_B.py` `a_rows_file()` /
`read_a_rows()`, `snap_b_state.py`) read `<pair>_new_maincrypto.csv` when the V5 file is under 200 bytes and refuse an input without rows.
Optional: `git config --global core.symlinks true` (Windows Developer Mode) before cloning (`NEW-PC-SETUP.md` section 3).

**Prevention:** run `bootstrap_workspace.py --fetch` on every new PC; check the row counts of a replay against the committed
`data_source/rows_sept_nmc_newaq_full_B/` before trusting it. Raw A rows are never edited (R13).

---

## E-038: `[REFUSED] <repo>: N file(s) hold content the hub lacks; merge it into the hub (or rerun with --force to discard it)`

**Full symptom:** `py -3.10 tools/workspace/sync_workspace_docs.py --apply` (hub) skips a mirror repo with that line and exits non-zero;
`--check` reports drift.

**Root cause:** the no-data-loss guard (`sync_workspace_docs.py`, hub `b36a0db`): a file under `docs/workspace/` or a shared rule in the
mirror holds non-blank lines the hub copy lacks (compared with CRLF normalised to LF), i.e. somebody edited the mirror. See L-203.

**Fix:** `sync_workspace_docs.py --check --verbose` and read every `MIRROR-ONLY CONTENT` line; move real facts into the hub file; run
`--apply` again. Only when the remaining mirror-only lines are superseded wording, run `--apply --force` and say so in the commit
message (done once, for the first sync of 2026-11-12: B `7aa4c3c`, dashboard `66f00ff`, C-legacy `8030c8c`).

**Prevention:** edit workspace docs and shared rules only in the hub (`.claude/rules/workspace-ssot.md`, R17); end every session with
`--check` = in sync.

---

## E-039: `The '<' operator is reserved for future use.` (PowerShell 5.1, piping SQL into ssh/psql)

**Full symptom:** `ssh oasusserver "docker exec -i postgres_container psql ..." < migration.sql` typed in PowerShell 5.1 fails to parse
(`RedirectionNotSupported`). Using `Get-Content file | ssh ...` or `... > backup.csv` instead runs, but re-encodes the text (UTF-16 / BOM).

**Root cause:** PowerShell 5.1 has no stdin redirection operator, and its pipe and `>` go through .NET strings with their own encoding,
so the bytes sent to psql or written to a backup are not the file's bytes. See L-210.

**Fix:** go through `cmd` (or Git Bash), exactly as in runbook `Progress/13c` steps 4, 6, 7, 8:
`cmd /c "ssh oasusserver ""docker exec -i postgres_container psql -U myuser -d forex -v ON_ERROR_STOP=1"" < new_main_dashboard\backend\migrations\045_update_sst_sept89_from_c.dryrun.sql"`
and `cmd /c "echo COPY (SELECT * FROM sst ORDER BY id) TO STDOUT WITH CSV HEADER; | ssh oasusserver ""docker exec -i postgres_container psql -U myuser -d forex"" > <file>"`.

**Prevention:** use the runbook commands verbatim on Windows; record row count + md5 of every backup and note the line endings.

---

## E-040: `Repository not found` when cloning or `git ls-remote` of `itsnurdin/new_main_aqset_story-`

**Full symptom:** `git clone https://github.com/itsnurdin/new_main_aqset_story-.git new_main_aqset_story` (or `git ls-remote` of that URL)
fails with GitHub's `remote: Repository not found.`

**Root cause:** the repos are private; GitHub answers "not found" (not "forbidden") when the logged-in account has no access. A
collaborator account must be added to every repo, including `new_main_aqset_story-` (`NEW-PC-SETUP.md` section 1: the first laptop's
collaborator account needed it too). A URL without the trailing dash is the wrong repository: `repos.json` records the remote as
`https://github.com/itsnurdin/new_main_aqset_story-.git` (that it then also answers "not found" is inferred).

**Fix:** the owner adds the account as collaborator on `new_main_aqset_story-` (or log in as the owner through Git Credential Manager);
clone with the dash in the URL and without it in the folder name (`NEW-PC-SETUP.md` section 4).

**Prevention:** after cloning, `bootstrap_workspace.py --fetch` must list all five repos present and not behind.

---

## E-041: `AttributeError: 'NoneType' object has no attribute '__dict__'` when a test loads a tool script by path

**Full symptom:** a test imports `tools/workspace/sync_workspace_docs.py` (or `backend/migrations/gen_sst_from_c.py`) with
`importlib.util.spec_from_file_location` + `spec.loader.exec_module(module)` and fails inside `dataclasses` while the module defines its
`@dataclass` classes. Reproduced 2026-11-12 on Python 3.10 with a two-line module (`from __future__ import annotations` + a dataclass):
unregistered -> this error, registered -> loads.

**Root cause:** with postponed annotations `dataclasses` resolves the string annotations through `sys.modules[cls.__module__]`; a module
built by `module_from_spec` is not in `sys.modules` until it is registered, so the lookup returns `None`. Both tools start with
`from __future__ import annotations`.

**Fix:** register before executing (as `tests/unit/test_workspace_tools.py` `_load_from()` and the dashboard `test_sst_from_c.py` do):
```python
module = importlib.util.module_from_spec(spec)
sys.modules[module_name] = module
spec.loader.exec_module(module)
```

**Prevention:** load scripts by path only through such a helper; prefer a package import where the folder allows it.

---

## E-042: git warnings `LF will be replaced by CRLF` / `CRLF will be replaced by LF`, hooks failing after checkout

**Full symptom:** `git add` / `git status` print, per file, `warning: in the working copy of '<file>', LF will be replaced by CRLF the next
time Git touches it` (or the CRLF -> LF form, depending on `core.autocrlf`); on Windows a `.claude/hooks/*.sh` checked out with CRLF makes
the PreToolUse hook exit 2 and blocks every Bash command (`known-patterns.md` "Hook scripts need LF").

**Root cause:** PCs with different `core.autocrlf` settings. The warnings alone change nothing in the repository content; bash, however,
fails on CRLF scripts, and byte compares / md5 of CSV copies differ by line endings only (L-210).

**Fix:** `git config --global core.autocrlf input` before cloning (`NEW-PC-SETUP.md` section 3, set on laptop 2 since 2026-10-28);
`.gitattributes` with `*.sh text eol=lf` (hub `2a8ebc9`, also added in C `f32cc2a`; data files are deliberately not renormalised); the mirror sync compares
CRLF-normalised text, so EOL alone is not drift.

**Prevention:** compare CSV tables as row sets (or normalise EOL first) and state the line endings with any md5 (`DEPLOYMENT-PLAN.md`).
