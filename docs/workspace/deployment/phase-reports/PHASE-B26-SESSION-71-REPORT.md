# Phase B26.8 — Port of `AQfn` (Currency-specific AQ Formula)
> **Date:** 2026-05-21
> **Session:** 71
> **Phase Status:** COMPLETE
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 71 ports `AQfn` (aqsingle.py:157-193) — the currency-specific AQ pip formula used
inside `AQlogic` to derive the `AQnum` value passed to the engine. Like Session 70's `AnoAO`
port, this is a **completeness port for future Kafka mode**; the current Layer 3 harness reads
the precomputed `aqnum` directly from the reference CSV column, so this port doesn't change
parity output.

| Metric | Before | After |
|--------|--------|-------|
| Layer 1 tests | 628 + 4 xfail | **665 + 4 xfail** (+37) |
| Layer 2 integrity | 47/47 | 47/47 |
| Layer 3 aeth | 100% | 100% (no regression) |
| Section 2.4 LIVE ports | 2 / 5 (AnoAO, egva_update) | **3 / 5** (+AQfn) |

---

## 2. Files Changed

| File | Change |
|------|--------|
| `main_aqsingle/aq/processors/va_processor.py` | Added `compute_aq_num` static method + `_BTC_CURRENCIES` / `_ETH_CURRENCIES` frozensets + `from math import inf` |
| `main_aqsingle/tests/test_b26_aq_formula.py` | NEW — 37 TDD tests covering BTC/ETH × 5 actions + 4 edge cases |
| `docs/deployment/phase-reports/PHASE-B26-SESSION-71-REPORT.md` | NEW — this document |
| `docs/ECC/PROGRESS.md` | Session 71 entry |
| `main_aqsingle/docs/ECC/DEPLOYMENT-CHECKLIST.md` | AQfn ticked complete |

---

## 3. Logic Refactored — Before vs After

### 3.1 Production spec (aqsingle.py:157-193)

```python
def AQfn(action, data, point, currency):  # [1] bid and [0] = ask
    if currency in ('fx-btcusd', 'a-btcusd', 'p-btcusd'):
        if action == "SA":
            AQ = (point['bidaskdata'][-1][1] if 'bidaskdata' in point and point['bidaskdata'] != "None" else inf)*.1 \
                 - (data['orderdata']['AQ']['SA']['Ask'])*.1
            AQ = AQ * -1 if AQ > 0 else AQ * -1  # both branches negate
        elif action == "SA-EA":
            AQ = (point['bidaskdata'][-1][1] if 'bidaskdata' in point and point['bidaskdata'] != "None" else inf)*.1 \
                 - (data['orderdata']['AQ']['SA-EA']['Ask'])*.1
            AQ = AQ * -1 if AQ > 0 else AQ * -1
        elif action == "BA":
            AQ = (point['bidaskdata'][-1][0] if 'bidaskdata' in point and point['bidaskdata'] != "None" else inf)*.1 \
                 - (data['orderdata']['AQ']['BA']['Bid'])*.1
        elif action == "BA-EA":
            AQ = (point['bidaskdata'][-1][0] if 'bidaskdata' in point and point['bidaskdata'] != "None" else inf)*.1 \
                 - (data['orderdata']['AQ']['BA-EA']['Bid'])*.1
        elif action == "FSA-EA" or action == "FSA":
            AQ = 0
        return AQ
    elif currency in ('fx-ethusd', 'a-ethusd', 'p-ethusd'):
        # Same logic, no 0.1 scaling
        ...
```

### 3.2 Our port (va_processor.py)

```python
_BTC_CURRENCIES = frozenset(("fx-btcusd", "a-btcusd", "p-btcusd"))
_ETH_CURRENCIES = frozenset(("fx-ethusd", "a-ethusd", "p-ethusd"))

@staticmethod
def compute_aq_num(action, data, point, currency) -> Optional[float]:
    if currency in _BTC_CURRENCIES:
        scale = 0.1
    elif currency in _ETH_CURRENCIES:
        scale = 1.0
    else:
        return None

    bidaskdata = point.get("bidaskdata") if "bidaskdata" in point else None
    if bidaskdata is None or bidaskdata == "None":
        bid_now = inf
        ask_now = inf
    else:
        ask_now = bidaskdata[-1][0]
        bid_now = bidaskdata[-1][1]

    order_aq = data["orderdata"]["AQ"]
    if action == "SA":
        aq = bid_now * scale - order_aq["SA"]["Ask"] * scale
        aq = aq * -1 if aq > 0 else aq * -1  # both branches negate (preserved)
        return aq
    # ... (SA-EA, BA, BA-EA, FSA, FSA-EA branches)
```

### 3.3 Source quirks preserved verbatim

| Quirk | Location | Effect | Preserved by |
|-------|----------|--------|--------------|
| `aq * -1 if aq > 0 else aq * -1` | aqsingle.py:164,171,182,186 | SA/SA-EA: always negate (positive becomes neg, negative becomes pos) | Same ternary in port |
| `bidaskdata != "None"` (string literal) | aqsingle.py:163,170,173,175 etc. | inf fallback only on string "None", not keyword None | `bidaskdata == "None"` check |
| No return for unknown currency / action | aqsingle.py:194 (implicit) | Production would crash on unknown action (UnboundLocalError); unknown currency returns None | Explicit `return None` at boundaries |
| BA / BA-EA use `bidaskdata[-1][0]` | aqsingle.py:173,175 | BA reads the [0]=ask field (convention: buy at ask) | Same indexing in port |

---

## 4. Testing Report

### 4.1 Coverage by category

| Category | Tests | Result |
|----------|-------|--------|
| BTC group × 5 actions × 3 currencies | 18 | PASS (parametrized) |
| BTC SA negative-raw quirk | 3 | PASS |
| ETH group × 5 actions × 3 currencies | 9 | PASS |
| Edge cases (missing bidaskdata, "None", unknown currency, unknown action) | 7 | PASS |
| **TOTAL** | **37** | **37 PASS** |

### 4.2 Full suite

```
665 passed, 4 xfailed in 2.05s
```

Was 628 + 4. Net +37 (all new B26.8 AQfn tests). Zero regressions.

### 4.3 Layer 2 integrity & Layer 3 parity

```
Layer 2: OK: All 47 integrity rules passed.
Layer 3 aeth: 100.0% (200/200 rows exact) — preserved
```

The current harness reads `aqnum` from the reference CSV column (precomputed by
production), so `compute_aq_num` is not yet wired into the engine call. The port is
ready for any future Kafka/real-time mode that needs to compute aqnum in-process.

---

## 5. Status of Section 2.4 After Session 71

- [x] AnoAO (Session 70)
- [x] FirstAOeGVA (already ported as `egva_update`)
- [x] **AQfn** (**Session 71** — this report)
- [ ] AQNumCheck (LIVE, 1 caller) — recommended next
- [ ] MRCEnd_data (LIVE, 1 caller)
- [ ] round_up_two_decimals (LIVE, 1 caller)
- [N/A] Zone0A2Check / checkActiveAO / setlockIDMRMC / EZregSVAFlag / Fpfa2FrA (DEAD)

**Remaining production-relevant work: 3 functions** — small, deterministic, ~1 session each.

---

## 6. Next Phase Preview

**Recommended Session 72 target:** `AQNumCheck` (aqsingle.py:246-268).

Called from `AQlogic` immediately after `AQfn` (line 336). Takes the AQfn-computed value
and additional context (close price, dataOrderType, datapoint, currency) and returns the
final `AQnum`. Likely contains threshold / rounding / capping logic. Same completeness-port
character as AQfn.

After AQNumCheck, `MRCEnd_data` and `round_up_two_decimals` complete Section 2.4.
