# Phase B26.6 + B26.3 — Auto-Detect Warm-Start for Mid-Stream Reference CSVs
> **Date:** 2026-05-21
> **Session:** 68
> **Phase Status:** COMPLETE
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 68 implemented automatic warm-start detection in the Layer 3 parity harness. Both
`amarkets_btcusd.csv` (abtc) and `fx_btcusd.csv` (fxbtc) reference CSVs begin **mid-cycle** —
row 0's `aqsingledata` already has `cCycle='Z0'` with `cMR-id` and `cMC-id` populated from a
prior production candle that predates the snapshot window. The other 4 pairs (aeth, peth, pbtc,
fxeth) start cold.

A 17-line helper `_should_warm_start` now classifies row 0 and seeds the engine state when
mid-stream signal is present (cCycle or cMC-id non-None). The harness's existing `--seed-from-ref`
flag is preserved as an explicit override.

The Session 64 diagnostic mislabeled this as "abtc MRFlag.cMR set too eagerly" — the MRFlag.cMR
diffs were a SYMPTOM of warm-start, not the root cause. Session 52's L-120 had marked warm-start
"DISPROVED" but had only tested aeth (cold-start) — Session 68 supersedes L-120.

| Metric | Before | After | Δ |
|--------|--------|-------|---|
| Layer 1 tests | 607 + 4 xfail | **620 + 4 xfail** | +13 |
| Layer 2 integrity | 47/47 | 47/47 | 0 |
| Layer 3 aeth | 100.0% | **100.0%** | 0 (no regression) |
| Layer 3 abtc | 24.0% | **41.0%** | **+17.0** |
| Layer 3 peth | 27.0% | 27.0% | 0 (cold, no change) |
| Layer 3 pbtc | 40.5% | 40.5% | 0 (cold, no change) |
| Layer 3 fxeth | 52.0% | 52.0% | 0 (cold, no change) |
| Layer 3 fxbtc | 55.5% | **56.0%** | **+0.5** |
| **Average parity** | 49.83% | **52.75%** | **+2.92** |

---

## 2. Investigation Method

1. **Audit row 0 of every reference CSV** — confirmed only abtc + fxbtc carry mid-stream signal:

   | Pair | Row 0 cCycle | Row 0 cMR-id | Mid-stream? |
   |------|--------------|--------------|-------------|
   | aeth | None | None | NO (cold) |
   | abtc | Z0 | 2 | **YES (warm)** |
   | peth | None | None | NO (cold) |
   | pbtc | None | None | NO (cold) |
   | fxeth | None | None | NO (cold) |
   | fxbtc | Z0 | 5 | **YES (warm)** |

2. **Confirm hypothesis via the existing `--seed-from-ref` flag** — both abtc + fxbtc improved
   when seeded; aeth was unaffected (matches L-120's cold-start finding).

3. **TDD cycle:** 13 tests (7 unit + 6 per-pair classification) — RED before adding helper,
   GREEN after.

---

## 3. Files Changed

| File | Change | Lines |
|------|--------|-------|
| `main_aqsingle/tests/compare_output.py` | Added `_should_warm_start` helper + refactored warm-start logic to auto-detect | +33 (net) |
| `main_aqsingle/tests/test_b26_6_warm_start_auto_detect.py` | NEW — 13 TDD tests | 124 |
| `docs/deployment/phase-reports/PHASE-B26-SESSION-68-REPORT.md` | NEW — this document | — |
| `docs/ECC/PROGRESS.md` | UPDATED — Session 68 entry | +4 |
| `docs/ECC/LESSONS-LEARNED.md` | UPDATED — L-142 (warm-start auto-detect supersedes L-120) | +14 |

---

## 4. Logic Refactored — Before vs After

### 4.1 `_should_warm_start` helper (NEW)

```python
def _should_warm_start(first_row_aqsingledata: Optional[dict]) -> bool:
    """Return True when reference row 0 indicates mid-stream production state.

    Both ``abtc`` and ``fxbtc`` reference CSVs begin mid-cycle — their row 0
    ``aqsingledata`` already shows ``cCycle='Z0'`` with ``cMR-id`` / ``cMC-id``
    populated from a prior production candle that predates the snapshot window.
    ...
    Detection rule: row 0 has mid-stream signal iff ``cCycle is not None`` OR
    ``cMC-id is not None``. ``DomainName`` alone is NOT sufficient.
    """
    if not first_row_aqsingledata:
        return False
    return (
        first_row_aqsingledata.get("cCycle") is not None
        or first_row_aqsingledata.get("cMC-id") is not None
    )
```

### 4.2 Warm-start invocation (BEFORE)

```python
# Old: only fires when explicit --seed-from-ref flag is passed
if seed_from_ref and all_rows:
    first_raw = all_rows[0][1].get("aqsingledata", "") or ""
    if first_raw.strip():
        try:
            first_aq = ast.literal_eval(first_raw)
            engine._state.clear()
            engine._state.update(first_aq)
            print(...)
        except (ValueError, SyntaxError) as exc:
            print(...)
```

### 4.3 Warm-start invocation (AFTER)

```python
# New: parse row 0 once, then warm-start if auto-detect OR explicit flag fires
first_aq: Optional[dict] = None
if all_rows:
    _first_raw = all_rows[0][1].get("aqsingledata", "") or ""
    if _first_raw.strip():
        try:
            first_aq = ast.literal_eval(_first_raw)
        except (ValueError, SyntaxError) as exc:
            print(f"[{pair}] WARNING: could not parse reference row 0 aqsingledata: {exc}")

if (seed_from_ref or _should_warm_start(first_aq)) and first_aq is not None:
    engine._state.clear()
    engine._state.update(first_aq)
    print(...)
elif seed_from_ref:
    print(f"[{pair}] WARNING: seed_from_ref=True but row 0 has no aqsingledata")
```

---

## 5. Testing Report

### 5.1 Layer 1 — Unit tests

```
620 passed, 4 xfailed (was 607 + 4 xfail; +13 new B26.6 tests)
```

13 new tests (all PASS first try after implementation):

| Class | Test | Verifies |
|-------|------|----------|
| `TestB26_6ShouldWarmStart` | `test_empty_aqsingledata_returns_false` | `{}` → cold-start |
| | `test_none_returns_false` | `None` input → cold-start (safe guard) |
| | `test_all_none_fields_returns_false` | All signal fields None → cold-start |
| | `test_ccycle_z0_returns_true` | cCycle='Z0' → warm-start |
| | `test_ccycle_z1_returns_true` | cCycle='Z1' → warm-start |
| | `test_ccycle_none_but_cmcid_set_returns_true` | cMC-id alone is sufficient |
| | `test_only_domainname_set_returns_false` | DomainName alone is NOT sufficient |
| `TestB26_6PerPairWarmStartDetection` | `test_aeth_row0_is_cold` | aeth row 0 → cold |
| | `test_peth_row0_is_cold` | peth row 0 → cold |
| | `test_pbtc_row0_is_cold` | pbtc row 0 → cold |
| | `test_fxeth_row0_is_cold` | fxeth row 0 → cold |
| | `test_abtc_row0_is_warm` | abtc row 0 → warm (cCycle=Z0, cMR-id=2) |
| | `test_fxbtc_row0_is_warm` | fxbtc row 0 → warm (cCycle=Z0, cMR-id=5) |

### 5.2 Layer 2 — Integrity check

```
OK: All 47 integrity rules passed.
```

### 5.3 Layer 3 — Reference parity (first 200 rows per pair)

```
aeth   parity: 100.0%  (200/200)  diffs=0      (unchanged)
abtc   parity:  41.0%  (82/200)   diffs=438    (+17 from 24%)  [warm-start applied]
peth   parity:  27.0%  (54/200)   diffs=1160   (unchanged)
pbtc   parity:  40.5%  (81/200)   diffs=547    (unchanged)
fxeth  parity:  52.0%  (104/200)  diffs=193    (unchanged)
fxbtc  parity:  56.0%  (112/200)  diffs=318    (+0.5 from 55.5%) [warm-start applied]
```

**abtc cCycle distribution post-fix (was confusion-heavy):**
```
Zone       Reference      Engine       Gap
None              10          10        +0
Z0                38          38        +0
Z1                16          16        +0
Z1.1              76          76        +0
Z3                22          22        +0
Z6                38          38        +0
```
Every zone gap is zero. The 11 rows of `ref=Z0 → engine=Z1` confusion from Session 64 is gone.

### 5.4 Layer 4 — Parity harness

`refactor_crypto/tests/test_parallel_parity.py` no longer exists (moved during a prior cleanup);
unable to run.

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root cause | Fix |
|--------|-------------|-----------|-----|
| **B26.6** | abtc 96 MRFlag.cMR diffs + 11 ref=Z0→engine=Z1 confusion rows | Reference row 0 begins mid-cycle (cCycle=Z0, cMR-id=2, FrA=-3.0, VA0num=7.0); engine started cold | Auto-detect warm-start when row 0 aqsingledata has cCycle/cMC-id non-None |
| **B26.3** | fxbtc row 0 mid-cycle mismatch | Same as B26.6 — fxbtc row 0 has cCycle=Z0, cMR-id=5 | Same auto-detect fix |

B26.6 and B26.3 were independently classified in Session 64 but turned out to be the **same bug
class** — mid-stream warm-start for BTC pairs. Both resolved by one fix.

---

## 7. Non-Obvious Discoveries → LESSONS-LEARNED

### L-142: Auto-detect warm-start supersedes L-120's "DISPROVED" verdict

L-120 (Session 52) marked `--seed-from-ref` "DISPROVED" because seeding aeth (cold-start)
produced identical parity to cold-start. The conclusion that "warm-start doesn't help" was true
for aeth but **invalid as a general principle**: it only tested 1 of 6 pairs, and the 2 BTC
pairs DO benefit substantially (abtc +17pp, fxbtc +0.5pp).

**Practical rule:** when a flag is disproved for one pair, test it on ALL pairs before
documenting the disprove. The cost of two more `compare_output.py <pair> --seed-from-ref`
runs is minutes; the cost of a misleading L-120 is sessions of confusion.

---

## 8. Known Issues / Deferred Items

| Item | Reason | Target |
|------|--------|--------|
| abtc remaining 59% (438 field diffs after warm-start) | Likely a mix of B26.1 cMR-id puzzle + B26.2 SVAcnt drift + new field-level bugs | Future B26.x |
| fxbtc remaining 44% (318 field diffs) | Dominant root cause is SVAcnt off-by-one drift (B26.2) | B26.2 |
| Layer 4 file moved/missing | `refactor_crypto/tests/test_parallel_parity.py` cleanup, not regression | Re-create or formally retire |

---

## 9. Next Phase Preview

**Recommended next session targets** (per `DEPLOYMENT-CHECKLIST.md` §2.6):

1. **B26.2** — SVAcnt double-increment audit (affects 4 pairs significantly)
2. **B10.2+** — Zone3Check full path completion (likely co-resolves peth + pbtc Z3 issues)
3. **B11** — Fpfa Fpcnt + waitFpfaHR (SVAcnt drift root cause for 4 pairs)

---

## 10. Checklist Verification

From `DEPLOYMENT-CHECKLIST.md` Section 2.6:

- [~] **B26.1** — fxeth DomainName stale-state — BLOCKED pending H1/H2/H3 (per Session 67 report)
- [ ] **B26.2** — SVAcnt double-increment — PENDING (recommended next)
- [x] **B26.3** — fxbtc warm-start — **COMPLETE** (auto-detected; +0.5pp gain)
- [ ] **B26.4** — pbtc Z3 entry — PENDING
- [ ] **B26.5** — peth Z3 over-fire — PENDING
- [x] **B26.6** — abtc MRFlag.cMR — **COMPLETE** (actually warm-start; +17pp gain)
