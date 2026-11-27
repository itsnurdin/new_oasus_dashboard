# F-007 — Fresh-Engine Replay Fixes pbtc B3 State Carry-Over

**Date:** 2026-06-11
**Status:** CONFIRMED
**Repo(s):** main_aqsingle (System B harness)
**Related:** F-004, F-005, F-006, L-177

## Claim

Stored JSON snapshots in `compare_vs_reference.py` include **pre-window engine state**
because the pipeline runs from candle 0 while reference CSV row 0 is mid-stream.
Replaying pipeline tracker rows from reference `t0` with a **fresh** `AQSingleEngine`
removes this carry-over and restores pbtc pre-zone parity on the first four rows.

## Evidence

```bash
python main_aqsingle/tests/replay_compare.py all --limit 300
```

| Pair | Stored JSON exact | Replay exact | Replay % | Stored % |
|------|------------------:|-------------:|---------:|---------:|
| peth | 24/124 | 24/124 | 19.4% | 19.4% |
| **pbtc** | **0/126** | **4/126** | **3.2%** | **0.0%** |
| aeth | 0/9 | 0/9 | 0.0% | 0.0% |

pbtc rows 0–3 after replay (all exact, all `cCycle=None`):

```
row=0 time=2025-05-02 08:29:00  ref_cCycle=None  replay_cCycle=None
row=1 time=2025-05-02 08:31:00  ref_cCycle=None  replay_cCycle=None
row=2 time=2025-05-02 08:35:00  ref_cCycle=None  replay_cCycle=None
row=3 time=2025-05-02 08:39:00  ref_cCycle=None  replay_cCycle=None
```

Before replay (stored JSON at row 0): `replay_cCycle=Z1` vs `ref_cCycle=None` —
engine had already transitioned via `VAProcessor.init_ccycle()` during pre-window
candles (pipeline starts 03:20, reference starts 08:29).

peth unchanged (19.4% = 19.4%) — its exact rows were already in pre-zone state;
carry-over was not the limiting factor for peth.

## Consequence

- B3 "engine stuck at Z1" on pbtc aligned rows is **partially** a harness artifact,
  not purely a B-side logic bug.
- `replay_compare.py` is the correct comparison mode for B-side zone-init bisection.
- Remaining pbtc divergences (122/126 replay-aligned, non-exact) are dominated by
  A-side tracker payload differences (F-006), not B engine state init.

## Action Taken

- Built `replay_compare.py` + `test_replay_compare.py` (10 tests, all GREEN).
- Extended `baseline_analysis.py` with replay-window metrics per pair.
- P2 B3 bisection closed for state-carry-over; further work is A-side (B1/F-006).
