# F-006 — Triple-Key Alignment Insufficient for Tracker Payload Parity

**Date:** 2026-06-11
**Status:** CONFIRMED
**Repo(s):** main_aqsingle (System B harness), main_crypto (System A)
**Related:** F-002, F-004, L-176

## Claim

Rows that align on `(time, crossnum, action)` frequently carry **different tracker
payloads** — `MC_id`, `MR`, and derived `process_orders` content differ between
reference and pipeline. Strict alignment requiring `MC_id[:8]` + `MR` yields **0/300
aligned rows on every pair**.

## Evidence

```bash
python main_aqsingle/tests/baseline_analysis.py --limit 300
python main_aqsingle/tests/replay_compare.py all --limit 300 --strict
```

Payload alignment (300 ref rows per pair):

| Pair | Triple aligned | Strict aligned | Strict % | MC_id mismatch on triple |
|------|---------------:|---------------:|---------:|-------------------------:|
| peth | 124 | 0 | 0.0% | 124 |
| pbtc | 126 | 0 | 0.0% | 126 |
| aeth | 9 | 0 | 0.0% | 9 |

Example — pbtc row 0 (triple-aligned, payload differs):

```
ref  MC_id=573ce7e0…  MR=1       cCycle=None
pipe MC_id=22180f6f…  MR=MR1END  cCycle=Z1  (stored JSON snapshot)
```

peth's 24 exact-match rows also have different `MC_id` prefixes but match because
`cCycle=None` and all AQSingleData fields happen to agree at that pre-zone state.

## Consequence

- Triple-key alignment **overstates** comparability — "aligned" rows are often
  different magnetic tracks from System A, not the same trade lifecycle.
- B3 field divergences (`cMC-id`, `cMR-id`, `GTAtype`, VA counters) on aligned rows
  are largely **cascading from A-side track identity**, not independent B bugs.
- Parity harness must report payload alignment separately; strict mode is the
  honest A-side alignment metric.

## Action Taken

- Added `analyze_payload_alignment()` and `strict_align_key()` to baseline report.
- `replay_compare.py --strict` mode documents 0% strict alignment globally.
- P2 defers remaining B3 fixes to A-side track-creation parity (main_crypto).
