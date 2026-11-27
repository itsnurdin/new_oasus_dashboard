# PHASE P7 REPORT — new_main_crypto: Tracker Dispatch Loop (the hard core)

> Session: 2026-06-27. Spec: `reference_main_crypto2/` (READ-ONLY). Parity = byte-identical modulo uuid.
> **Commit/push MANUAL (user only).** Port delegated to a focused Opus agent; gate re-verified by lead on all 6.

## 1. Executive Summary
Ported `process()` §A+B+C (the tracker dispatch loop, lines 2042–3443, **minus** the AQ pass 3468–4106) — the
largest, most coupled region of the engine. The per-candle System-A in-memory state
(orders / history / tracker / LatestData / TPAction) now matches the reference EXACTLY.

**P7 GATE: PASS — 0 divergences on ALL 6 pairs** (independently re-verified by lead):

| pair | candles | divergences |
|---|---|---|
| aeth | 36,208 | 0 |
| peth | 35,613 | 0 |
| abtc | 36,205 | 0 |
| pbtc | 35,613 | 0 |
| fxeth | 35,989 | 0 |
| fxbtc | 35,989 | 0 |

Full unit suite **584 passed** (578 + 6 new). Gate proven **sensitive** (reports 0 on identical traces, 2 on a
2-field perturbation; trace is non-trivial — 352 distinct history digests over 36k candles).

## 2. Files written/edited
| File | Type | Lines | Note |
|---|---|---|---|
| `domain/tracker_loop.py` | new | 901 | §A loop (2042–3443) verbatim + to_remove_tracker cleanup |
| `domain/cycle_engine.py` | new | 58 | `step()` — full per-candle order |
| `domain/table_emission.py` | new | 78 | `tableinfo` + `routecheck` (build LatestData rows; needed in the loop) |
| `harness/probe_tracker_loop.py` | edit | — | `--gate` (replay+compare), AQ-disable, digest identity-normalization |
| `tests/unit/test_tracker_loop.py` | new | 153 | 6 tests |

## 3. Per-candle engine order (cycle_engine.step, i≥36)
CROSS = cross(state.cross, lastpoint, point) → if CROSS: last_cross=CROSS → `tandem_rehydrate` (preamble
1993–2004) → `to_remove_tracker.clear()` + insertnewcap=False + `addCross(CROSS, False)` → **`tracker_loop`**
(§A + cleanup) → **`transition`** (§F, P6). DataDetailTable / Transferdata / AQ pass are NOT P7 (P8 / excluded).

## 4. The gate's System-A-only reference (key correctness point — L-029, F-059 corrected)
F-059 originally claimed the full reference == System-A-only because the AQ TPAction filter (3468) is inert
(measured 0 impact). **That was incomplete:** the AQ pass also CLOSES System-A orders (`close()` at 3571/3629),
which fire on June data. So the gate compares against an **AQ-disabled** reference, achieved WITHOUT editing the
read-only source (G2): a frame-aware `orders` subclass whose `.copy()` returns `[]` only when called from the
cycles `process()` frame (the AQ pass's `orders_copy = orders.copy()`) — `dummy.close()`'s own `.copy()` is
unaffected. Two earlier "divergences" were digest artifacts (per-run memory addresses of the inert SRManager /
`cross` fn embedded in `track.data`) — normalized in the digest to class/function-name tokens (not parity data).

## 5. Faithful-port risks reproduced (atlas R-1..R-11)
R-1 live-tracker enumerate-during-mutation + deferred removal; R-2 sequential `if` (source order, not elif);
R-3 `CrossCap['fC']/['sC']` counters; R-4/R-9 `var_dhistorymag` + `index==len(tracker)-1` post-mutation
`d_history` append + `dhistory()` `$`-split; R-6 `insert(0,…)` vs `insert(index+1,…)`; R-7 capture at the
line-3433 moment (pre-cleanup); R-10 MRCEnd RRPZ fast-path; R-11 `insertnewcap` dead flag. The 3 System-A
MRCEnd sites (3347/3364/3370) ported; AQ-pass MRCEnd (4043/4096) excluded. `mint_track_id` format verified
byte-identical to the reference uuid f-string.

## 6. Verification (lead, independent)
- Re-ran `--gate` for all 6 pairs → 0 div each (ref==replay candle counts, full coverage, no skips).
- Sensitivity test: gate's compare returns 0 on identical, 2 on a deliberate 2-field perturbation.
- Confirmed the gate flags only-in-ref / only-in-replay candles (can't pass by skipping).
- Suite 584 pass.

## 7. Known issues / deferred
- One verbatim NameError-prone reference line (`trackActive(TrackObj.id)` in the MISC_RR_F02 block, where
  `TrackObj` is undefined in the reference's own scope) is preserved with `# noqa: F821`; guarded by
  `if 'magentry' in Datatmp`, never fires on the 6 pairs. If it ever fires it raises exactly as the monolith.
- Gate compares per-candle digests (lengths + last-entry + tracker); full per-entry deep equality is implied by
  the digests but not separately dumped. The P9 `score_parity` row gate is the end-to-end byte check.

## 8. Next phase
**P8 — table emission:** `DataDetailTable("tracker")` (1831–1899) + `tableTransferCombine`/`dataTransferDetail`/
`closeAction` (C4Buy.py:128–253) + the Transferdata feed (4163–4304) → produce `Transferdata_tablereal` rows.
Gate: tracker-row 5-col parity vs the golden CSVs (feeds directly into the P9 `score_parity` 100%/6 target).

**Commit status:** NOTHING committed (G1). All changes staged for USER review.
