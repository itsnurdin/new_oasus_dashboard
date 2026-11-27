# F-024 — magroute n1stC handler omitted the RR-branch MP-progression (incomplete port of Magroute :1099-1106)

**Status:** ✅ FIXED + VALIDATED (Session 118). Faithful port of monolith `:1099-1106`; net-positive across
3 pairs, zero regression. Third R-A fix this session (after F-022, F-023).
**Date:** 2026-06-17 (Session 118)
**Affects:** fxeth (+6.2), aeth (+2.4), pbtc (+0.4) 5-col.
**Severity:** HIGH win — the biggest single-fix gain after F-022; the n1stC RR-branch is needed across
multiple magroute tracks (ETH pairs especially).

## The bug (dual-run proven)

The monolith `Magroute` n1stC handler (`__init__.py:1091-1114`) does, after the 4 setup lines:
```python
if trackActive(TrackObj.id) == False and magroute['2ndAction'] == "RR":   # :1099
    data['MP'] += 1                                                          # :1100
    data['TpPdL']['RR']['fn'] = data['PdLMag']['nPdL']                       # :1101
    data['TpPdL']['RR']['magbuy'] = 1 if fn > MSPdL else 2                   # :1102
    MAG_INSERT = MISC_MAGROUTE(RR, n2nC), _for=TP_ON_NEXT_2ND_CROSS          # :1103
    retValue = {DeleteTrack: True, maginsert: MAG_INSERT}                    # :1104
elif trackActive==True and EntryLogType(magroute['AQ'],MP).split('-')[0]!="":# :1105
    retValue = {DeleteTrack: True}                                          # :1106
```
The pipe's n1stC handler (`_magroute_main.py:216-221`) ported **only** the 4 setup lines (fC / nnMdH /
nnPdH / n1stC_route) and **OMITTED** `:1099-1106`. So at the n1stC the pipe never incremented MP nor
re-routed → the route lagged one MP-step.

### Dual-run (fxeth, `trace_magroute_fxeth.py` + CSV bisect)

The key track (anchor TpPdLtime 2025-05-02 06:47, key 3) is byte-identical for 2 crosses, then:
| candle | monolith | pipe (pre-fix) |
|--------|----------|----------------|
| 07:05 n1stC Magbuy | MP **0→1** (`:1100`) | MP stays **0** |
| 07:23 +2ndC | MP=1 | MP=0 |
| 07:30 n1stC | `right route` MR=**2** (MP=1) | `TPRMS,RR` **MR1END** (close, MP=0) |
| 08:58 onward | MR=**2** | MR=**3** (over-progressed after re-open) |

The monolith MP increment at 07:05 → it takes `right route` (continue) at 07:30; the pipe stayed MP=0 →
closed early (MR1END) then re-opened and over-progressed → the whole 07:23→08:58+ block diverged.

## The fix (faithful, R5)

`_magroute_main.py:216` n1stC handler — append the `:1099-1106` branch, mirroring the EXISTING 2xn1stC
RR pattern (`:442-462`):
- `if not _prev_active and magroute.get("2ndAction") == "RR":` → `MP += 1`; set `TpPdL['RR']` fn/magbuy
  (using **`nPdL`** per monolith `:1101`); `insert_track = Track(track.id, MISC_MAGROUTE,
  TP_ON_NEXT_2ND_CROSS, self._make_magroute_data("RR", cross, data, track_data))`; `delete_track=True`.
- `elif _prev_active and self._magroute_entry_log_has_prefix(magroute.get("AQ"), MP):` → `delete_track=True`.

**Two interacting-flag subtleties handled (why it wasn't a one-liner):**
1. **Row MR must stay pre-increment** (07:05 Magbuy = MR1, not MR2). Set `_is_rr_transition = True` →
   the row-build uses `mr_val = _track_mp_at_entry` (`:1079`); `action_needs_mr_close("Magbuy")==False`
   so no close-marker patch fires → row stays numeric MR=1.
2. **No Site-B close companion** — the `is_magroute_main` delete block (`_core.py:373`) would emit a
   companion (driven by `is_mr_close`). The monolith emits none for the Magbuy re-route (ref CSV = one
   row). Set `skip_site_b_close = True` to suppress it.

Confirmed pipe infra: `_make_magroute_data("RR", …)` IS the `MAGROUTE_DATA(…,'RR','n2nC')` variant
(`_magroute_builders.py:248`); `_prev_active` = `TrackerQuery.track_active(track.id)` (`:204`);
`_magroute_entry_log_has_prefix` (`:243`); `magroute['2ndAction']` (used at `:290`).

## Validation

- **TDD:** `main_crypto/tests/test_f024_n1stc_rr_branch.py` — n1stC + `_prev_active==False` +
  `2ndAction=="RR"` → MP 0→1, `delete`, `insert_track` MISC_MAGROUTE, `skip_site_b_close`, Magbuy row
  kept. RED without the fix (revert-probe: 1 failed), GREEN with it.
- **Parity (all 6 regen, `compare_5col_coldstart all --limit 300`):** **fxeth 86.5→92.7** (+6.2),
  **aeth 80.9→83.3** (+2.4), **pbtc 86.7→87.1** (+0.4); abtc 97.0 / fxbtc 97.3 / **peth 100%** held.
  Global **MR 99→82** (−17), **TpPdLnum 57→53**, crossnum 0; triple-aligned 1618→1654.
- **Suite:** 419 pass / 2 pre-existing fail + the new F-024 test = **420/2**. Zero new failures, zero regression.

## Session 118 R-A tally (THREE faithful fixes)

F-022 (fxbtc nn1stC-range Lowest typo → fxbtc 91.3→97.3, abtc 96.0→97.0) · F-023 (DoubleTrack capinsert
invalidCap marking → fxeth 83.3→86.5) · F-024 (n1stC RR-branch MP-progression → fxeth 86.5→92.7, aeth
80.9→83.3, pbtc 86.7→87.1). **Combined: global MR 125→82 (−43), peth 100% held throughout, zero
regression.** All three overturned the "R-A is Phase-4, no single edit" verdict for their roots — each
fell to: bisect cheapest/earliest track → dual-run → trace the surviving track FORWARD → cite the exact
monolith line → faithful port.

## Remaining to 100%

- **F-020** (~41%, gated on the `MRCEnd_data` architecture decision A1/A2) — the single biggest lever.
- **R-A** residuals: aeth key-3@09:16 (creation-timing), pbtc earliest fork — bisect next.
- **R-B / R-D / R-E** small. Tools kept: `trace_magroute_fxeth.py`, `inspect_fxeth.py`.
