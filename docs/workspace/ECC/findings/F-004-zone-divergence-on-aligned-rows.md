# F-004 — Zone/GTAtype Divergence on Aligned Rows (B3)

**Date:** 2026-06-11
**Status:** CONFIRMED
**Repo(s):** main_aqsingle (System B)
**Related:** L-175, F-002, L-155

## Claim

On the **269 aligned rows** (all pairs, 300 ref rows each), the engine frequently
shows `cCycle=Z1` and `GTAtype=GVA-Post` while reference shows `cCycle=None/Z3/Z6`
and domain-specific GTAtypes — even when tracker row keys match exactly.

## Evidence

```bash
python main_aqsingle/tests/baseline_analysis.py --limit 300
```

Global field divergence on aligned rows (269 total):

| Field | Diverge % |
|-------|----------:|
| cMC-id | 91.1% |
| GTAtype | 88.1% |
| cCycle | 84.0% |
| DomainName | 68.0% |

pbtc aligned-row cCycle confusion (126 aligned, 0 exact):

```
ref=None   ours=Z1     count=42
ref=Z3     ours=Z1     count=35
ref=Z1.1   ours=Z1     count=20
ref=Z6     ours=Z1     count=15
```

pbtc GTAtype mismatch top pattern:

```
ref='None'      ours='GVA-Post'  count=45
ref='cMCEhit'   ours='GVA-Post'  count=21
ref='eGVA'      ours='GVA-Post'  count=14
```

Contrast — **peth positive control**: 24/124 aligned rows are **exact** (19.4% row
parity), all at `cCycle=None` before zone transitions fire. Proves B engine matches
reference when aligned rows are in pre-zone cold-start state.

## Consequence

- Once zones activate, divergences cascade through GTAtype, DomainName, lock IDs,
  and VA counters — even on "aligned" rows.
- Root cause is likely **combined**: (a) tracker row content differs subtly at same key
  (different MR/TpPdL state from A), causing different zone dispatch; (b) possible
  B-side zone transition timing.
- P2 must bisect per aligned-row divergence starting with pbtc (126 align, 0 exact)
  before claiming any single B-side fix.

## Action Taken

- Classified as blocker B3 in P1 baseline (`state_init` category: 949 field-diffs).
- `analyze_field_divergences()` reports cCycle confusion matrix per pair.
- P2 TDD target: pbtc row where ref=None, ours=Z1 — isolate first zone-fire candle.
