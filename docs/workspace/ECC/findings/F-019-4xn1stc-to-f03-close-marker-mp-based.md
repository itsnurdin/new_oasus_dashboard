# F-019 — 4xn1stC "to F03" close marker is MP-based (was hardcoded MCEND)

**Status:** FIXED + VALIDATED (Session 117). Faithful port; zero regression.
**Affects:** fxeth 07:16 (and any 4xn1stC→F03 transition at MP≠2).

## The mechanism (monolith)

In `Magroute` the 4xn1stC F03-41PRb branch (`__init__.py:1552-1566`) hands off the
MAGROUTE_MAIN track to F03 (`mag_hit`) and deletes it (`DeleteTrack`), **without
incrementing MP**. The to-F03 row's displayed MR therefore reflects the track's MP at the
transition — the close marker is `MRxEND` for the leg = MP:

| track MP | close marker |
|---------:|--------------|
| 0 | MR1END |
| 1 | MR2END |
| 2 | MCEND  |

(`row_builder.patch_mr_close(n)`: 0→MR1END, 1→MR2END, ≥2→MCEND.)

## The bug (pipe)

`_magroute_main.py` **hardcoded `2`** at both 4xn1stC to-F03 sites:
- the F03-41PRb branch: `close_mr_num = 2` (≈ line 867)
- the row-emit branch: `row_builder.patch_mr_close(row, 2)` + `close_mr_num = 2` (≈ line 1137-1139)

This forced **MCEND** for every 4xn1stC to-F03, regardless of the track's MP. Correct for
MP=2 (peth) but wrong for MP=1 (fxeth 07:16 needs **MR2END**).

## The fix

Replace the hardcoded `2` with the captured `_track_mp_at_entry` (module-local, set from
`track_data.get("MP", 0)` at `_magroute_main.py:61`) at both sites:
- `close_mr_num = _track_mp_at_entry`
- `row_builder.patch_mr_close(row, _track_mp_at_entry)`

MP=1 → MR2END (fxeth 07:16), MP=2 → MCEND (peth, unchanged).

## Validation (dual-run, May 2025 cold-start, --limit 300)

- **fxeth 82.4% → 83.3%** (07:16 MISC_MAGROUTE_MAIN + AQlogicAC both now `to F03 MR2END`,
  matching ref `to F03 MR2END` / `SA(c)-MR2END`).
- **Global MR diffs 127 → 125.**
- **peth 100% held**; abtc 96.0, fxbtc 91.3, pbtc 86.7, aeth 80.9 all held. crossnum 100%.
- Full suite: **416 passed / 2 pre-existing failed** (reset/state tests, unrelated).

## Residual (separate root cause, not F-019)

fxeth `row=130` ref=MR1END vs pipe=MR2END: the monolith's track MP=0 there but the pipe's
MP=1 — an **upstream MP-progression divergence**, not the close-marker mapping. Was already
a diff before F-019 (hardcoded MCEND, more wrong); now MR2END (off-by-one). File separately
when chasing MP-progression parity.
