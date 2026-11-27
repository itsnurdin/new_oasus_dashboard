# F-048 — Cold B-vs-monolith oracle re-confirmed (gate green); Z3 is the residual outlier

**Status:** ✅ ground-truthed (Session 121-cont, post D-007). Read-only; no code changed.
**Repo:** main_aqsingle (System B) · **Family:** parity oracle · follows D-007 / F-045 / F-047.

## What was measured
Re-ran the cold oracle (`tests/harness/feed_compare_clean.py`, 10k candles, peth, authentic TPAction):

- **Gate GREEN:** `test_feed_compare_parity.py` = **14/14** (HARD fields = 100%, FLOOR fields ≥ floor).
- **Overall exact-row = 78.8%** (7,854/9,964); cCycle ACTIVE match = **98.6%**. TP 76.4% / AO 78.9%.
- **Per-zone exact-row:** Z6 **100%** · None 99.5% · Z1.1 92.3% · Z1 83.0% · Z0 70.2% · **Z3 24.3%** (208 candles; the clear outlier — note SVAcnt 100% (24/24) within Z3, so the HARD core is fine there).

## Z3 DECOMPOSED — it is NOT the drift fields (corrected; the harness already prints per-zone×per-field)
`feed_compare_clean.py` already emits a per-zone per-field table (lines 547–575); the earlier "drift"
read came from the divergence DUMP, which only samples a Z0 window. The actual Z3 breakdown (808 candles):

| Field (Z3) | match% | | Field (Z3) | match% |
|---|---|---|---|---|
| **AQcnt.Xpip** | **24.3%** (196/808) | | cCycle | 100% |
| **AQcnt.VA1num** | **24.3%** (196/808) | | DomainName | **100%** |
| cMR-id | 61.3% | | GTAtype | **100%** |
| cMC-id | 61.3% | | VA0num/VA2num/SVAcnt/MRFlag = 100% | |

**The Z3 killer is `AQcnt.Xpip` + `AQcnt.VA1num`, which fail on the EXACT same 612 candles** (identical
196/808) — and the classic version-drift fields (DomainName, GTAtype) are **100%** in Z3. So Z3's 24.3%
is **NOT version drift** — it's a structured Xpip/VA1 co-failure.

## Cross-zone pattern (the real lead — systemic, zone-localized)
| Zone | Xpip | VA1num | exact-row |
|---|---|---|---|
| Z1.1 | 100% | 100% | 92.3% |
| Z0 | 99.5% | 100% | 70.2% |
| **Z1** | **83.0%** | **83.0%** | 83.0% |
| **Z3** | **24.3%** | **24.3%** | 24.3% |

**`Xpip` & `VA1num` co-fail identically, concentrated in Z3 (worst) and Z1 — but are perfect in Z0/Z1.1.**
This is a real, zone-specific B divergence (candidate bug), MASKED at the global level: the D-007 FLOOR has
Xpip/VA1num ~92% because the Z0/Z1.1 bulk is perfect, so the guard passes 14/14 while Z3/Z1 are broken.

## Recommended next (the §4 loop — read-only first; this REPLACES "chase drift")
1. **Investigate the Xpip/VA1 co-failure in Z3+Z1.** VA1↔Xpip are coupled (VA1 counts, Xpip accumulates).
   Read the spec: `Zone3Check` (aqsingle.py:1346-1414) + `Zone12Check`/`VA2Validation`
   (:1416-1603, esp. the Z1-only Xpip reset :1535/:1545). Hypothesis: a per-candle Xpip/VA1 reset or
   accumulation path that fires (or doesn't) in Z3/Z1 but is correct in Z0/Z1.1. Confirm it's a genuine B
   bug vs feed/drift (L-193) BEFORE any edit; then TDD → faithful fix → re-gate (HARD=100%, no FLOOR drop).
   NOTE: distinct from B34/F-041 (that fixed Xpip `inf→None` SERIALIZATION; this is the VALUE diverging).
2. **Extend cold coverage beyond peth** (other pairs) so the gate is comprehensive (D-007 caveat).

## Bottom line
Cold gate GREEN/reproducible. The Z3/Z1 residual is **NOT drift** — it's a structured `Xpip`+`VA1num`
co-failure localized to Z3+Z1 (perfect in Z0/Z1.1), masked globally by the D-007 FLOOR. That co-failure
is the concrete, ground-truthed next lead (the §4 loop), superseding the earlier "chase drift" framing.
