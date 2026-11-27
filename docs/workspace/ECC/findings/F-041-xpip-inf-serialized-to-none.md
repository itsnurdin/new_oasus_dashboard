# F-041 — Xpip `inf` is a faithful in-memory sentinel; production serializes it to `None`

**Status:** ✅ CONFIRMED + FIXED (Session 121, System B P0/B34). TDD; engine snapshot only — no monolith change.
**Repo:** main_aqsingle (System B) · **Family:** output-serialization fidelity (analogous to F-001 — measure the OUTPUT contract, not the in-memory value).

## What was confirmed

The monolith **faithfully** sets `AQglobal['AQcnt']['Xpip'] = inf` (`float('inf')`) at five sites:
`aqsingle.py:1194 / 1207 / 1212` (Zone6Check AQH paths), `:1311` (`resetDataGlobal`), `:1450`
(`Zone12Check`). `inf` is a real in-memory **sentinel**: the next `VA2Validation` pass collapses it to
`None` via the `PreTotal + Xpip + VA1num >= 20` threshold (`aqsingle.py:592-594`, since `inf >= 20`).

But the emitted `aqsingledata` is serialized to JSON/JSONB, where `float('inf')` is **not valid** and is
stored as `None`. Therefore the 6 golden CSVs **never contain `inf`** anywhere — verified two ways:
1. All 4,411 peth `aqsingledata` rows `ast.literal_eval`-parse with **zero** bare `inf` tokens; reference
   Xpip ∈ {None (2564), num (1156), 0 (691)}.
2. The exact `GTAtype='AQHValid'` row where the monolith does `Xpip = inf` (`:1207/:1212`) shows
   `'Xpip': None` in `poly_ethusd.csv`.

## The leverage (P0 finding)

`AQcnt.Xpip` was the **#1 field divergence** vs the golden reference — the dominant single-field root:

| | engine `inf` → ref `None` | of which Xpip-ONLY rows |
|---|---|---|
| peth | 795 | **462** (→ +462 exact rows) |
| fxbtc | (similar) | 378 |

Co-occurrence: Xpip diverged on only ~32% of rows where cCycle also diverged → **independent of zone**
(its own serialization bug, not a zone cascade). The 462 Xpip-only rows had cCycle matching → the zone
path fired correctly; only serialization differed.

## The fix (B34)

`AQSingleEngine.snapshot()` now passes the deepcopy through a recursive `_sanitize_non_finite`
(`inf`/`-inf`/`nan` → `None`) — mirroring production's JSON/JSONB serialization of `aqsingledata`. This is
an **OUTPUT-fidelity step only**; `self._state` keeps `inf` so the next-candle VA2 threshold sentinel stays
behaviorally faithful (R5). The internal logic reads `self._state["AQcnt"]["Xpip"]` directly (not via
`snapshot()`), so the sentinel survives.

## Why zero-regression by construction

The reference never contains `inf`, so no currently-exact row can rely on `engine Xpip=inf` matching
`ref=inf`. Converting `inf→None` in the OUTPUT can therefore only make rows exact or be neutral — never
un-match a previously-exact field. Empirically confirmed: every pair improved, none dropped.

| Pair | before | after | Δ |
|---|---|---|---|
| aeth | 50.1 | 68.4 | +18.3 |
| abtc | 43.6 | 53.1 | +9.5 |
| peth | 44.6 | 55.1 | +10.5 |
| pbtc | 40.1 | 47.8 | +7.7 |
| fxeth | 36.4 | 46.4 | +10.0 |
| fxbtc | 45.7 | 54.2 | +8.5 |

L1 838→844 pass / 0 fail; L2 47/47. TDD: `tests/test_b34_xpip_inf_serialization.py` (6).

## Actionable signature (for future roots)

When `engine=<non-finite or exotic in-memory sentinel>` vs `ref=None`, suspect an **output-serialization**
mismatch (the monolith's in-memory value never reaches the stored CSV verbatim) BEFORE suspecting a logic
bug. The reference CSV is the *serialized* contract, not the in-memory `AQglobal`. (Generalizes F-001:
don't measure across a serialization boundary using the in-memory representation.) The remaining
`engine=inf → ref=num` rows (251 peth) are a SEPARATE bug — the engine should have recomputed a number
(missing VA2 re-run or a different path) — tracked for a later root.
