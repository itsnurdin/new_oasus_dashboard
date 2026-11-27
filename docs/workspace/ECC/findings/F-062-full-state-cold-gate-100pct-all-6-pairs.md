# F-062 — Full-STATE cold B-vs-monolith gate = 100% on ALL 6 pairs (MISSION #1 closed)

**Date:** 2026-07-02 · **System:** B (`main_aqsingle`) · **Status:** GROUND-TRUTHED
**Supersedes coverage of:** F-054 (peth-only full-state) → now proven on all 6 pairs.
**Gate:** `main_aqsingle/tests/test_feed_compare_multipair.py` (committed) via
`harness/feed_compare_clean.run_feed_compare(candle_limit=10000, pair=<p>, mrmc_truthiness=True)`.

---

## Claim

The System-B port reproduces the monolith **exactly** — on **every leaf state field**, on **every
emitted row**, for **all 6 pairs** — given the monolith's own authentic per-candle inputs on a cold run,
with the B26.1 `checkActiveMRMC` version drift neutralized (flip-corrected, test-only) and authentic-OA
feed. This is the D-007 number **(b)**, the authoritative "100% System B" faithfulness gate.

## Evidence (measured 2026-07-02, this session)

Per-pair, `candle_limit=10000`, `mrmc_truthiness=True` (the flip-corrected gate the multipair test uses):

| Pair | exact-row | all-state leaf-fields | below100 | HARD fields | b_errors |
|------|-----------|-----------------------|----------|-------------|----------|
| aeth | 9964/9964 = 100.00% | 697480/697480 = 100% | `{}` | all 100% | 0 |
| abtc | 9964/9964 = 100.00% | 697480/697480 = 100% | `{}` | all 100% | 0 |
| peth | 9964/9964 = 100.00% | 698177/698177 = 100% | `{}` | all 100% | 0 |
| pbtc | 9964/9964 = 100.00% | 697480/697480 = 100% | `{}` | all 100% | 0 |
| fxeth | 9964/9964 = 100.00% | 698095/698095 = 100% | `{}` | all 100% | 0 |
| fxbtc | 9964/9964 = 100.00% | 699732/699732 = 100% | `{}` | all 100% | 0 |

- **HARD fields** = `AQcnt.VA0num, AQcnt.VA2num, AQcnt.Fpfa.SVAcnt, MRFlag.cMR, MRFlag.nMR` — all 100% on every pair.
- **all-state** = every common leaf field of `snapshot()` vs the monolith's `MainSS.AQglobal`, walked via
  `_leaves()`; excludes only the documented sanitizer set (uuid `mc_id`/`cMC-id` per F-010; `inf`↔`None` per F-041).
- **Engine-only field** (not in the monolith AQglobal, correctly excluded): `AQcnt.ShadowVoidFraAO` (+ the
  LEVER-1 `MCMR`/`MCMRByKey` ledger). **Zero mono-only fields** on every pair.
- `below100 == {}` on every pair ⇒ no leaf field drops below 100%.

## Reproduce

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
# Committed gate — per-pair (memory-safe on 16GB; each pair ~190MB peak, ~18s):
for p in aeth abtc peth pbtc fxeth fxbtc; do
  python3.10 -m pytest main_aqsingle/tests/test_feed_compare_multipair.py -q -k "$p"
done
# Result: 3 passed, 15 deselected  (×6 pairs = 18 passed)
```

Confirmed independently three ways this session: (1) a fresh-subprocess-per-pair driver calling the same
`run_feed_compare(...)`; (2) 4 pairs via independent Sonnet-5 verifier subagents (dynamic workflow),
2 pairs (aeth/pbtc) directly; (3) the committed `test_feed_compare_multipair.py` pytest gate, per-pair.

## Significance

Turns "faithful (proven on peth + 12 output fields, F-052/F-054)" into **"faithful on all 6 pairs × all
~71 leaf state fields at full row count (9964)"** — the real 100%-faithfulness claim. The System-B
faithfulness question (D-007 number (b)) is **answered on the full matrix**. Production engine unchanged
(the flip is a TEST-ONLY `ZoneProcessor._MRMC_GATE_TRUTHINESS` toggle; production keeps `is not None`, D-007).

## What this is NOT

- NOT the warm-CSV diagnostic (a) — that stays ~46–68% (structurally capped: warm-EMA F-001 + uuid F-010 +
  lossy feed reconstruction F-047). See F-042. Do not chase it.
- NOT a live A→B (c) claim — that is capped by System A Blocker #1 (F-035); informational only.

## Cross-refs

D-007 · F-041 · F-052 · F-053 · F-054 · F-055 · F-010 · L-193/L-194.
