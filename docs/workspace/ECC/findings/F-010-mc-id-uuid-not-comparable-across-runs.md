# F-010 — MC_id Is UUID4 and Not Comparable Across Independent Runs

**Date:** 2026-06-11
**Status:** CONFIRMED
**Repo(s):** main_crypto, reference_main_crypto
**Related:** F-006, F-008, L-181

## Claim

`MC_id` is assigned via `uuid4()` at track-creation time on **both** reference and
refactor (`tracker/_cap_handlers.py`, `reference_main_crypto/modules/cycles/__init__.py`).
Two independent cold-start runs will **never** share MC_id prefixes, even when
5-column tracker logic is identical.

## Evidence

```bash
# peth first 300 ref rows vs full pipeline CSV
python3.10 -c "..."  # MC_id prefix overlap count
```

Result: **0 overlapping MC_id prefixes** between `{pair}_orginal_main.csv` and
`{pair}_may2025_rows.csv` for peth (top-10 ref IDs vs top-10 pipe IDs — disjoint sets).

Reference row-0 track `277d866f` does not appear anywhere in pipeline output; pipeline
uses `76c56fed` / `0e508e73` (post re-run) for the same triple-key rows.

Both sides use:
```python
newid = str(uuid4()) + ":" + xlabels[i].strftime('%Y-%m-%d%H-%M%S:')
```

## Consequence

- **Strict alignment** `(time, crossnum, action, MC_id[:8], MR)` is not a valid
  parity metric for cross-run comparison — it will always be 0%.
- Correct parity metrics: **triple-key 5-col** (A-side) and **triple-key AQSingleData**
  (B-side replay). Do not gate progress on MC_id equality.
- MR/TpPdLnum divergences on triple-aligned rows reflect **track lifecycle timing**
  (different tracks at same key), not UUID mismatch alone.

## Action Taken

- Documented in Session 101 track-creation investigation.
- Strict-align reporting retained as diagnostic only (expected 0%).
- P4 target reframed: 100% triple-key 5-col + AQSingleData, not MC_id match.
