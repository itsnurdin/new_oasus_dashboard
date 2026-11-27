# Phase B26.7 — Port of `AnoAO` (Section 2.4 Missing-Function #1)
> **Date:** 2026-05-21
> **Session:** 70
> **Phase Status:** COMPLETE
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 70 pivoted to deterministic structural work per Session 69's recommendation, targeting
Section 2.4 missing-function ports. Audited the 11 functions listed in `DEPLOYMENT-CHECKLIST.md`
§2.4 against actual production call sites:

| Function | Spec line | Callers | Status |
|----------|-----------|---------|--------|
| `Zone0A2Check` | 648 | 0 | DEAD (commented out at dispatcher line 1995) |
| `checkActiveAO` | 623 | 0 | DEAD (defined never called) |
| `setlockIDMRMC` | 1841 | 0 | DEAD |
| `EZregSVAFlag` | 1044 | 0 | DEAD |
| `Fpfa2FrA` | 1050 | 0 | DEAD |
| **`AnoAO`** | **1605** | **1** | **PORTED Session 70** |
| `FirstAOeGVA` | 1861 | 1 | Already ported as `AOProcessor.egva_update` (Session 64 audit error) |
| `AQfn` | 157 | 8 | LIVE — next target |
| `AQNumCheck` | 246 | 1 | LIVE |
| `MRCEnd_data` | 270 | 1 | LIVE |
| `round_up_two_decimals` | 300 | 1 | LIVE |

**5 of 11 are DEAD code (commented-out / orphaned); 1 was already ported; 5 remain live.**

This session ported `AnoAO` and wired it into the Layer 3 harness with zero parity regression.

| Metric | Before | After |
|--------|--------|-------|
| Layer 1 tests | 620 + 4 xfail | **628 + 4 xfail** (+8) |
| Layer 2 integrity | 47/47 | 47/47 |
| Layer 3 aeth | 100% | **100%** (no regression) |
| Layer 3 abtc | 41.0% | 41.0% (preserved) |
| Layer 3 peth | 27.0% | 27.0% |
| Layer 3 pbtc | 40.5% | 40.5% |
| Layer 3 fxeth | 52.0% | 52.0% |
| Layer 3 fxbtc | 56.0% | 56.0% |
| Section 2.4 ports | 0 / 11 | **2 / 11** (`egva_update` already done + new `compute_ano_ao_real_action`) |

---

## 2. Files Changed

| File | Change | Lines |
|------|--------|-------|
| `main_aqsingle/aq/processors/ao_processor.py` | Added `compute_ano_ao_real_action` static method + B26 phase docstring | +56 |
| `main_aqsingle/tests/compare_output.py` | Compute `_ano_ao` via new helper; pass to `engine.process` at TP-path call site | +14 |
| `main_aqsingle/tests/test_b26_ano_ao_real_action.py` | NEW — 8 TDD tests | 154 |
| `docs/deployment/phase-reports/PHASE-B26-SESSION-70-REPORT.md` | NEW — this document | — |
| `docs/ECC/PROGRESS.md` | Session 70 entry | +4 |
| `docs/ECC/LESSONS-LEARNED.md` | L-144 — DEAD-vs-LIVE function audit before "100% coverage" claims | +18 |
| `main_aqsingle/docs/ECC/DEPLOYMENT-CHECKLIST.md` | Mark `AnoAO` complete; correct audit (5 DEAD, 1 already done) | +3 |

---

## 3. Logic Refactored — Before vs After

### 3.1 Production spec (aqsingle.py:1605-1622)

```python
def AnoAO(tmp_orders, AQ_data_orders, AQ_data):
    MagIdValid = AQ_data_orders['OA']['orderdata']['id_mag'] \
        if AQ_data_orders['OA'] is not None else None
    MagTimeValid = parser.parse(AQ_data['tpaction'][0]['CloseTime']).replace(tzinfo=None)
    hasil = False
    for dataO in tmp_orders:
        if dataO['orderdata']['id_mag'] == MagIdValid \
                and dataO['orderdata']['OpenTime'].replace(tzinfo=None) == MagTimeValid:
            hasil = True
        else:
            hasil = False
    return hasil
```

**Source quirk:** `hasil` is overwritten on every iteration, so the final return reflects the
**LAST entry only** (not an OR-reduction across the list). This is a production source bug but
preserved verbatim for parity.

### 3.2 Our port (ao_processor.py:80-130)

```python
@staticmethod
def compute_ano_ao_real_action(
    tmp_orders: list[dict[str, Any]],
    process_orders: dict[str, Any],
    aq_data: dict[str, Any],
) -> bool:
    """Compute the ``AnoAORealAction`` flag (port of aqsingle.py:1605-1622)."""
    oa = process_orders.get("OA")
    mag_id_valid = oa["orderdata"]["id_mag"] if oa is not None else None
    close_time = aq_data["tpaction"][0]["CloseTime"]
    if isinstance(close_time, str):
        mag_time_valid = datetime.fromisoformat(close_time).replace(tzinfo=None)
    else:
        mag_time_valid = close_time.replace(tzinfo=None)
    hasil = False
    for data_o in tmp_orders:
        od = data_o["orderdata"]
        open_time = od["OpenTime"]
        if isinstance(open_time, str):
            open_time_naive = datetime.fromisoformat(open_time).replace(tzinfo=None)
        else:
            open_time_naive = open_time.replace(tzinfo=None)
        if od["id_mag"] == mag_id_valid and open_time_naive == mag_time_valid:
            hasil = True
        else:
            hasil = False
    return hasil
```

**Deviations from spec:**
- `dateutil.parser` → `datetime.fromisoformat` (avoid extra dependency; same parsing for ISO-8601)
- Handle both `str` and `datetime` for `CloseTime` / `OpenTime` (harness stores str; production may store either)
- Return type narrowed from implicit `Optional[bool]` to `bool` (production returns False/True; the call-site `None` from the gate condition is replaced with `False` at our wiring site)

### 3.3 Harness wiring (compare_output.py:625-644)

```python
# B26 (Session 70): compute AnoAORealAction per aqsingle.py:1957 spec.
# Previously the harness always passed ``ano_ao_real_action=False``.
_tp_tmp_orders = acc.orders if group_has_open else None
_ano_ao = (
    AOProcessor.compute_ano_ao_real_action(
        _tp_tmp_orders, process_orders, aq_data
    )
    if (_tp_tmp_orders and process_orders is not None and aq_data)
    else False
)

our_snapshot = engine.process(
    ...
    tmp_orders=_tp_tmp_orders,
    ano_ao_real_action=_ano_ao,
)
```

Production: `AnoAORealAction = AnoAO(tmp_orders, process_orders, AQ_data) if tmp_orders and process_orders is not None else None`.

Our wiring matches the same gate. The only AO-path calls (Step 3b, Step 3c) are gated by
`process_orders is None`, so they correctly skip AnoAO computation per production.

---

## 4. Testing Report

### 4.1 New tests (`test_b26_ano_ao_real_action.py`)

| Test | Verifies | Result |
|------|----------|--------|
| `test_empty_tmp_orders_returns_false` | Empty list → loop never runs → `False` | PASS |
| `test_single_matching_order_returns_true` | One matching order → `True` | PASS |
| `test_single_non_matching_order_returns_false` | One non-matching order → `False` | PASS |
| `test_last_iteration_wins_match_first_nonmatch_last` | Production quirk: match-then-non-match → `False` | PASS |
| `test_last_iteration_wins_nonmatch_first_match_last` | Production quirk: non-match-then-match → `True` | PASS |
| `test_oa_none_makes_magidvalid_none` | `OA=None` → `MagIdValid=None` → all entries fail match | PASS |
| `test_time_mismatch_returns_false` | id_mag matches but OpenTime ≠ CloseTime → `False` | PASS |
| `test_timezone_naive_comparison` | tzinfo strip works correctly | PASS |

### 4.2 Full suite

```
628 passed, 4 xfailed in 2.04s
```

Was 620 + 4. Net +8 (all new B26 AnoAO tests). Zero regressions.

### 4.3 Layer 2 integrity

```
OK: All 47 integrity rules passed.
```

### 4.4 Layer 3 parity (no regressions, no improvements)

| Pair | Pre | Post |
|------|-----|------|
| aeth | 100.0% | 100.0% |
| abtc | 41.0% | 41.0% |
| peth | 27.0% | 27.0% |
| pbtc | 40.5% | 40.5% |
| fxeth | 52.0% | 52.0% |
| fxbtc | 56.0% | 56.0% |

The AnoAO wiring produces zero parity change in the first-200-row window — expected because
AnoAO returns `True` only when the LAST tmp_orders entry has `OpenTime == tpaction.CloseTime`,
which is rare in our harness (orders typically open at a different timestamp than they're TP'd).
The mutations gated on `AnoAORealAction=True` (Zone02Check 'Invalid VA0', Zone3Check
'waitFpfaHRHit') don't fire on any first-200 row currently divergent.

---

## 5. Non-Obvious Discoveries → LESSONS-LEARNED

### L-144: Audit DEAD-vs-LIVE before claiming "100% function coverage" gaps

Session 64's DEPLOYMENT-CHECKLIST §2.4 listed 11 functions as "MISSING entirely." Session 70
audit revealed:

- **5 of 11 are DEAD code in production** (commented-out at the dispatcher OR defined but never
  called):
  - `Zone0A2Check` (line 648) — commented out at dispatcher line 1995
  - `checkActiveAO` (line 623) — defined never called
  - `setlockIDMRMC`, `EZregSVAFlag`, `Fpfa2FrA` — 0 callers per `grep -n "fn_name(" aqsingle.py`

- **1 of 11 was ALREADY PORTED** under a different name: `FirstAOeGVA` (line 1861) is exactly
  `AOProcessor.egva_update` in our codebase. The Session 64 audit missed the rename.

- **5 of 11 are LIVE and remain unported**: AnoAO (DONE Session 70), AQfn, AQNumCheck,
  MRCEnd_data, round_up_two_decimals.

**Practical rule for refactor coverage audits:**
1. For each "missing" function, run `grep -n "<fname>(" aqsingle.py` to count actual call sites
   (not substring matches — `AnoAO` substring matches `AnoAORealAction` which is a parameter,
   not a call).
2. For each spec function, search the port for **semantic equivalents under different names** —
   port-renames are common.
3. Don't port DEAD code unless explicitly required for symmetry. Dead-code ports inflate the
   "coverage" metric without affecting behaviour and add maintenance debt.

Refined coverage estimate: of the 11 originally-listed missing functions, only **5 are
production-relevant unports**. The "70% by function count" metric in DEPLOYMENT-CHECKLIST.md
§2.0 understates true coverage by about 5 percentage points.

---

## 6. Status of Section 2.4 After Session 70

- [x] AnoAO (Session 70 — DONE; wired with zero regression)
- [x] FirstAOeGVA (already ported as `egva_update`; Session 64 audit error)
- [ ] AQfn (currency-specific formula — LIVE, 8 callers; next target)
- [ ] AQNumCheck (LIVE, 1 caller)
- [ ] MRCEnd_data (LIVE, 1 caller)
- [ ] round_up_two_decimals (LIVE, 1 caller)
- [N/A] Zone0A2Check (DEAD)
- [N/A] checkActiveAO (DEAD)
- [N/A] setlockIDMRMC (DEAD)
- [N/A] EZregSVAFlag (DEAD)
- [N/A] Fpfa2FrA (DEAD)

**Remaining production-relevant work: 4 functions** (AQfn / AQNumCheck / MRCEnd_data /
round_up_two_decimals). Each is a small, deterministic port.

---

## 7. Next Phase Preview

**Recommended Session 71 target:** `AQfn` (aqsingle.py:157-196).

Currency-specific AQ formula. 8 callers in production. Likely affects parity output across all
6 pairs (currency-specific behaviour is per-pair-relevant). Test against expected outputs for
each of the 6 currency codes (ethusd, btcusd in three feeds: amarkets/poly/fx).
