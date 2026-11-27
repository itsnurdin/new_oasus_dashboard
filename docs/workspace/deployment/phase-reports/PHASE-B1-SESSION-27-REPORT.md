# Phase B1 — System B (AQ Single Story) Scaffold & Spec Map

> **Date:** 2026-04-19
> **Session:** 27
> **Phase Status:** PARTIAL (B1–B3 + B8 complete; B4 minimal; B5–B7 deferred)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Opened System B work with a full specification map of `main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines), baseline parity measurement across all 6 pairs, and a TDD-built `AQSingleEngine` seam that replaces direct `AQSingleState.snapshot()` usage in the harness. Delivered `VAProcessor` zone-detection helpers (both `determine_zone_set` and `determine_zone` variants) as the first isolated port from aqsingle.py.

**Key finding:** Across all 6 pairs, every row in the current 10-row parity windows carries the **identical initial `AQSingleData`** state — no VA counters increment, no AC/AO triggers fire, and zone detection never flips the cycle state. Current parity is already at 98–100% per pair; the Phase 9 Session 16 initial-state port already satisfies parity tests. Full VA/Xpip/AC/AO logic port (≈2,000 lines) won't change parity scores for these windows and is deferred to later sessions once parity windows are extended to cover AQ-active candle ranges.

| Metric                        | Before  | After   |
|-------------------------------|---------|---------|
| Parity (aeth)                 | 100.0%  | 100.0%  |
| Parity (abtc)                 | 99.2%   | 99.2%   |
| Parity (fxeth)                | 100.0%  | 100.0%  |
| Parity (fxbtc)                | 98.1%   | 98.1%   |
| Parity (peth)                 | 100.0%  | 100.0%  |
| Parity (pbtc)                 | 100.0%  | 100.0%  |
| Parity-suite tests passing    | 247     | 247     |
| AQ engine tests passing       | 0       | 23      |
| Total tests passing           | 247     | 270     |

---

## 2. Objectives

From the Phase B brief:

- [x] **B1** — Map aqsingle.py spec (`docs/ECC/AQ-SINGLE-SPEC-MAP.md`)
- [x] **B2** — Baseline parity measurement for all 6 pairs
- [x] **B3 scaffold** — `AQSingleEngine` class with `process() / snapshot() / reset()` API
- [x] **B4 minimal** — `VAProcessor` zone detection (`detect_zone_set`, `detect_zone_offset`)
- [ ] **B5** — Xpip accumulation (deferred)
- [ ] **B6** — AC trigger logic (deferred)
- [ ] **B7** — AO trigger logic (deferred)
- [x] **B8** — Wire `AQSingleEngine.process()` into `refactor_runner.py`
- [x] **B9** — Parity verification + session report

---

## 3. Files Changed

| File | Type | Lines | Notes |
|------|------|-------|-------|
| `docs/ECC/AQ-SINGLE-SPEC-MAP.md` | ADDED | 273 | Full 13-section spec map covering AQlogic, globalvar_instances, dataTemp, zone detection, VA/FrA/Fpfa, AC/AO, line-number index, 14 gotchas |
| `refactor_crypto/aq/engines/__init__.py` | ADDED | 8 | Package export for `AQSingleEngine` |
| `refactor_crypto/aq/engines/aq_single_engine.py` | ADDED | 103 | `AQSingleEngine` class — the port seam for `aqsingle.AQlogic()` |
| `refactor_crypto/aq/processors/__init__.py` | ADDED | 8 | Package export for `VAProcessor` |
| `refactor_crypto/aq/processors/va_processor.py` | ADDED | 64 | Zone detection (stateless); VA0/VA1/VA2 deferred |
| `refactor_crypto/tests/test_aq_single_engine.py` | ADDED | 123 | 23 TDD tests covering zone detection + engine contract + parity-with-state |
| `refactor_crypto/tests/harness/refactor_runner.py` | MODIFIED | +9/-3 | Replace `AQSingleState` direct use with `AQSingleEngine.process()` |
| `docs/deployment/phase-reports/PHASE-B1-SESSION-27-REPORT.md` | ADDED | this file | Session report |

---

## 4. Logic Refactored — Before vs After

### 4.1 AQSingleData row attachment

**Source (main_crypto canonical):** `main_crypto/modules/cycles/__init__.py:1834`
```python
AQSinggleData = {
    'MainSS': copy.deepcopy(misc.aqsingle.globalvar_instances['ShadowSS-AQH'].AQglobal),
    'ShadowSS-AQH': copy.deepcopy(misc.aqsingle.globalvar_instances['MainSS'].AQglobal),
}
```
main_crypto mutates a module-level `globalvar_instances` dict each call to
`AQlogic()` and attaches a deep copy of `MainSS.AQglobal` to each emitted row.

**Before (refactor, Phase 9 Session 16):** `refactor_crypto/tests/harness/refactor_runner.py`
```python
from refactor_crypto.aq.state.aq_single_state import AQSingleState
...
aq_single_state = AQSingleState()
...
t_row["AQSingleData"] = aq_single_state.snapshot()     # initial state only
...
"AQSingleData": aq_single_state.snapshot(),            # cross fallback path
```
`AQSingleState` is a pure initial-state factory; `snapshot()` always returns
the same zero/null dict.  There is no per-candle context, no per-pair
isolation guarantee, and no seam through which future AQ logic can be
introduced.

**After (refactor, Phase B3):** `refactor_crypto/tests/harness/refactor_runner.py`
```python
from refactor_crypto.aq.engines.aq_single_engine import AQSingleEngine
...
aq_engine = AQSingleEngine(pair=pair)   # per-pair state, resettable
...
aq_snapshot = aq_engine.process(
    row=point, dataindex=i - 1, xlabels=xlabels, time_config=None,
)
for t_row in tracker_rows:
    t_row["AQSingleData"] = aq_snapshot
...
"AQSingleData": aq_engine.process(
    row=point, dataindex=i - 1, xlabels=xlabels, time_config=None,
),
```
The engine owns instance-level state (no module globals) and exposes the
same argument surface as `AQlogic()`, so future phases can add mutations
inside `AQSingleEngine.process()` without changing the harness or the
rows' output shape.

### 4.2 Zone detection extraction

**Source (main_crypto canonical):** `aqsingle.py:476` and `aqsingle.py:1673`
```python
# determine_zone_set — aqsingle.py:476
def determine_zone_set(timestamp_str):
    hour = int(timestamp_str.split(" ")[1].split(":")[0])
    post_zone_range = range(0, 17)
    pre_zone_range  = range(17, 24)
    return "PostZone" if hour in post_zone_range else "PreZone"

# determine_zone — aqsingle.py:1673  (OFFSET variant — note hour 0 → PreZone)
def determine_zone(timestamp_str):
    hour = int(timestamp_str.split(" ")[1].split(":")[0])
    post_zone_range = range(1, 17)
    pre_zone_range  = list(range(17, 24)) + list(range(0, 1))
    return "PostZone" if hour in post_zone_range else "PreZone"
```
Two near-identical functions differing only in whether hour 00 is
PreZone or PostZone. Both are preserved in the refactor.

**After (refactor, Phase B4 minimal):** `refactor_crypto/aq/processors/va_processor.py`
```python
class VAProcessor:
    @staticmethod
    def detect_zone_set(timestamp: TimestampLike) -> str:
        hour = _to_hour(timestamp)
        return "PostZone" if hour in range(0, 17) else "PreZone"

    @staticmethod
    def detect_zone_offset(timestamp: TimestampLike) -> str:
        hour = _to_hour(timestamp)
        pre_zone_hours = set(range(17, 24)) | {0}
        return "PreZone" if hour in pre_zone_hours else "PostZone"
```
Accepts `datetime` **or** `'YYYY-MM-DD HH:MM:SS'` string inputs (main_crypto
uses the string form universally; refactor's harness uses datetime).

---

## 5. Testing Report

### 5.1 New tests — `refactor_crypto/tests/test_aq_single_engine.py`

**23 tests, all passing.** Grouped into three classes:

- `TestVAProcessorZoneSet` (8 tests) — boundary hours 0, 1, 10, 16, 17, 18, 23 plus string-input acceptance.
- `TestVAProcessorZoneOffset` (7 tests) — same hour coverage, validates hour-0 crossover (PreZone in offset, PostZone in set).
- `TestAQSingleEngineContract` (6 tests) — pair storage, initial state, deep-copy semantics, snapshot isolation across calls, reset restore.
- `TestAQSingleEngineParityWithState` (2 tests) — engine/state produce same snapshot shape; all top-level keys present.

### 5.2 Full parity suite

```
pytest refactor_crypto/tests/test_parallel_parity.py \
       refactor_crypto/tests/test_aq_single_engine.py
→ 270 passed in 415.42s
```

No regressions. All 247 pre-existing parity tests continue to pass.

### 5.3 Parity engine verdicts

```
aeth:  PASS  100.0%
abtc:  PASS   99.2%
fxeth: PASS  100.0%
fxbtc: PASS   98.1%
peth:  PASS  100.0%
pbtc:  PASS  100.0%
```

Identical to the pre-change baseline — the seam is behaviorally transparent.

---

## 6. Bugs Found and Fixed

No bugs introduced or fixed in this session. The scaffold is a pure
refactoring seam.

---

## 7. Non-Obvious Discoveries

### D-047: Current parity windows never exercise AQ mutations

Inspection of `refactor_crypto/tests/harness/results/*_main_crypto.json`
for all 6 pairs shows that **every** emitted row has the identical
default `AQSingleData`:

- `AQcnt.{PostTotal, PreTotal, VA0num, VA1num, VA2num, Xpip, FrA}` all 0
- `{vGVAFlag, VA2Flag, cMC-id, cMR-id, cCycle, DomainName, GTAtype, route.type}` all `None`/`False`

This matches Phase 9 Session 16's observation about aeth and extends it
to abtc, fxeth, fxbtc, peth, pbtc. Parity tests therefore cannot
distinguish between "engine returns initial state" and "engine runs full
AQlogic()" for the current 10-row windows. Full logic port is only
empirically validatable once parity windows span candle ranges that
actually trigger AC/AO events in main_crypto (first Transferdata_tablereal
row typically appears at candle ~322; AQ triggers likely require later
candles).

### D-048: `AQlogic()` re-seeds `globalvar_instances` every call — mutations survive via the kwargs dict

At aqsingle.py:312–362, `AQlogic()` creates 3 fresh `GlobalDataSingleton`
instances keyed `MainSS`, `ShadowSS-VA0`, `ShadowSS-AQH` every invocation,
each with `deepcopy(dataTemp())` as initial data. Persistent state across
candles is held in the **module-level** `globalvar_instances` dict itself
(not re-initialized — only its contents are overwritten on entry).  This
means refactoring to instance-level state on `AQSingleEngine` is safe
**provided** the engine is constructed once per pair run and not per
candle. The runner wiring already satisfies this (one `AQSingleEngine`
per `_stage_cycle_engine` invocation).

### D-049: Two zone-detection functions differ only on hour 00

`determine_zone_set` (aqsingle.py:476) treats hour 0 as PostZone.
`determine_zone` (aqsingle.py:1673) treats hour 0 as PreZone.
The difference is subtle but material — some branches (e.g. `OAOCValidation`)
use the offset variant to include midnight in the pre-zone. Both are
preserved as separate methods (`detect_zone_set` / `detect_zone_offset`)
rather than collapsed.

### D-050: `AQSingleState` is still used via back-compat import

Rather than delete `AQSingleState`, the runner imports it with
`# noqa: F401` so the existing `aq/state/__init__.py` export surface is
preserved for anything outside the harness that may depend on it. The
engine now owns the `data_temp()` call, so future callers should prefer
`AQSingleEngine.snapshot()`.

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Session |
|------|-----------------|----------------|
| B4 — VA0/VA1/VA2 increment logic | Not exercised by current 10-row parity windows; would require ~400 lines porting `Zone02Check` / `Zone12Check` / `VA2Validation` | Multi-session (when parity windows extended) |
| B5 — Xpip accumulation + reset | Not exercised by current parity windows; ~300 lines across `SeacrhnlockIdMagCycle`, `VA2Validation`, `ValidFrAPreCheck` | Multi-session |
| B6 — AC logic (`timecheck` + `{OA: False, CA: False}` emit) | Trigger depends on `process_orders` + hour ∈ [11, 17]; not observed in current windows | Multi-session |
| B7 — AO logic (`FirstAO*` family, ~300 lines) | Trigger depends on `cCycle ∈ {Z0, Z1, Z1.1, Z3, Z6}` which never advances in current windows | Multi-session |
| Shadow tracks (`ShadowSS-VA0`, `ShadowSS-AQH`) | Never surface in `Transferdata_tablereal`; not needed for parity | Post-B7 |
| `abtc` (99.2%) / `fxbtc` (98.1%) residual gap | Pre-existing MC_id / non-AQ fields — not System B scope | See Session 19–25 notes |

---

## 9. Next Phase Preview

**Recommended next action:** Extend the parity windows to cover a
longer candle range (suggested: first 200 rows or a date window
covering at least one PreZone → PostZone → PreZone cycle) so that real
AQ mutations can be observed and tested against. Without extended
windows, B4–B7 implementation cannot be empirically validated against
main_crypto behavior.

Once windows are extended, port in this order:

1. **B4** — Port `Zone02Check` (aqsingle.py:1200–1400) and `Zone12Check`
   (1500–1603) into `VAProcessor`. Start with Z0 VA0 increment; validate
   `AQcnt.VA0num` vs main_crypto candle-by-candle.
2. **B5** — Port Xpip reset/set sites into `XpipProcessor`. Cross-check
   `AQcnt.Xpip` at first `SeacrhnlockIdMagCycle` call.
3. **B6** — Port `timecheck` gate into `ACProcessor`; verify emitted
   `CA=False` rows match main_crypto.
4. **B7** — Port `FirstAOFrAHit` and `FirstAOFpfaHit` into `AOProcessor`;
   verify `OA=True` rows.

---

## 10. Checklist Verification

### Phase B Deliverables

- [x] Spec map (`docs/ECC/AQ-SINGLE-SPEC-MAP.md`) — 13 sections, all line numbers referenced
- [x] Baseline parity captured for all 6 pairs (aeth/abtc/fxeth/fxbtc/peth/pbtc)
- [x] `AQSingleEngine` class with `process() / snapshot() / reset()` API
- [x] `VAProcessor.detect_zone_set` and `detect_zone_offset` with full boundary test coverage
- [x] Tests written before implementation (TDD RED → GREEN verified)
- [x] No `print()` calls — all logging via `logging.getLogger(__name__)`
- [x] Type annotations on all function signatures
- [x] Docstrings reference aqsingle.py line numbers
- [x] All 247 pre-existing parity tests still pass
- [x] 23 new AQ engine/processor tests added
- [x] Parity verdict unchanged across all 6 pairs (no regression)
- [x] Session report created (this file)
- [x] PROGRESS.md references this report

### Gold-standard gates

- [ ] VA0/VA1/VA2 counters match main_crypto in extended parity window (PENDING B4)
- [ ] Xpip values match in extended window (PENDING B5)
- [ ] AC triggers produce identical events (PENDING B6)
- [ ] AO triggers produce identical events (PENDING B7)
- [ ] Engine documented in `refactor_crypto/CLAUDE.md` aq/ section (follow-up)

---

**Phase B1 Status: PARTIAL — scaffold + spec map + zone detection delivered; full logic port deferred to later sessions pending parity-window extension.**
