# F-072 — Serving new_main_crypto on :3000 + tz-normalized compare vs reference_static_data_aqsingle

**Date:** 2026-07-05 (S125-cont4) · **Status:** DONE · **Scope:** dashboard + static-golden diagnostic
**Trigger:** user asked to (a) serve `new_main_crypto`'s output on `:3000`, and (b) tz-normalize the amarkets/fx
comparison so all 6 pairs are row-comparable against `reference_static_data_aqsingle`.

## (a) new_main_crypto served on :3000
`new_main_crypto`'s May output lives in `pipeline_runs/may_2025_A_to_B/rows_may_new/{pair}_V5_maincrypto.csv`
(symlinks to `{pair}_new_maincrypto.csv`; June canonical set = `rows_june_new/`, F-064). Repointed the dashboard
backend `PIPELINE_ROWS_DIR` → `rows_may_new`. Verified via the `:3000` proxy: all 6 pairs, 15135 rows, AQ columns
populated. Dashboard-compatible (all DISPLAY_COLS present). NOTE: `new_main_crypto` is the **A+B fused refactor of
`reference_main_crypto2`** (a different lineage than `main_crypto`+`main_aqsingle`); its `AQGTAtype` carries `'TBD'`
placeholders and `DomainName` is empty in this export.

## (b) tz-normalized comparison vs golden (all 6 pairs)
Root cause of the earlier ~190-row overlap for amarkets/fx: the golden CSVs and the refactor use a different tz
base for MT5 pairs (INC-001: MT5 offset −2h; `run_a_to_b_may2025.py:_MT5_TZ_OFFSET_MS = -2h`). Fix: auto-detect
the best per-pair hour-shift (max timestamp overlap), then align on `(time, action)`.

**Refactor A→B (`main_crypto` + `new_main_aqsingle`) — now all 6 pairs comparable (amarkets/fx shift −1h):**
| | crossnum | route | entrytype | tppdlnum | mr | aqnum | exittype | aqgtatype |
|--|--|--|--|--|--|--|--|--|
| GLOBAL | **99%** | **99%** | 94% | 86% | 77% | 46% | 48% | **2%** |

**`new_main_crypto` (A+B fused, ref2) vs golden:**
| | crossnum | route | entrytype | tppdlnum | mr | aqnum | exittype | aqgtatype |
|--|--|--|--|--|--|--|--|--|
| GLOBAL | **99%** | **99%** | 96% | 56% | 77% | 56% | **92%** | 16% |
(amarkets/fx align well ~1700–1900 rows; **poly pairs anomaly**: near-zero overlap ~115 rows in the May export —
new_main_crypto's canonical set is June `rows_june_new`, byte-exact per F-064, not May poly.)

## Key insight
**The golden `reference_static_data_aqsingle` is closest to the `new_main_crypto`/`reference_main_crypto2`
(SERVER) lineage** — on System-B columns it scores far higher there (`exittype` 48%→**92%**, `aqgtatype`
2%→16%, `aqnum` 46%→56%) than for the older-reference A→B refactor. This makes sense: the golden production
CSVs were exported by the SERVER (ref2) production system, so ref2's refactor tracks them more closely.

## Caveat (unchanged — F-001)
These are **warm-EMA production exports** vs **cold-start** refactors. This comparison is a **diagnostic, not a
gate**: the cross/route/entry keystones tracking ~99% is the meaningful signal; the capped `aqgtatype`/`aqnum`
are the expected warm-vs-cold + AQ-pass (F-020) + `'TBD'`-placeholder artifacts. The authoritative faithfulness
gates remain cold-vs-cold / cold-oracle: `main_crypto` vs `reference_main_crypto` 87–98% (crossnum 100%);
`new_main_aqsingle` vs monolith 100%/6; `new_main_crypto` vs `reference_main_crypto2` 100%/6 June byte-exact (F-064).

## Cross-refs
`docs/dashboard/PUSH-REFERENCE-RESULTS-TO-3000.md` · F-001 (warm-EMA) · F-010 (uuid) · F-020 (AQ-pass) · F-064
(new_main_crypto June 100%) · F-070/F-071 · INC-001 (tz offsets) · `docs/SYSTEM-LINEAGE-MAP.md`.
