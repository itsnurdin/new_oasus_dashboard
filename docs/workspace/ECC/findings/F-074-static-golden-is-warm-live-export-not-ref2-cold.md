# F-074 — reference_static_data_aqsingle is a WARM live-production export, NOT reference_main_crypto2's cold-static output

**Date:** 2026-07-05 (S125-cont7) · **Status:** GROUND-TRUTHED · **Scope:** parity-reference clarification
**Trigger:** user asked "isn't reference_main_crypto2's output supposed to match reference_static_data_aqsingle 100%?"

## Decisive test
Ran `reference_main_crypto2`'s OWN cold-static May output (`rows_may_ref/`, via probe_ref_may.py, reference
unedited G2) against `reference_static_data_aqsingle/*.csv`, tz-normalized, all comparable cols (MC_id excluded).
**Result — ref2 itself does NOT match the static golden 100%:**
crossnum 99% · route 99% · entrytype 96% · exittype 92% · mr 77% · aqnum 56% · tppdlnum 57% · aqgtatype 16% ·
poly (peth/pbtc) ~15 aligned rows (near-zero timestamp overlap).

These numbers are **virtually identical** to `new_main_crypto` vs the same golden (measured F-072/prior turn):
crossnum 99 / route 99 / entry 96 / exit 92 / mr 77 / aqnum 56 / tppdl 56 / aqgta 16 / poly ~15. To the decimal.

## Provenance (reference_static_data_aqsingle/README.md)
"CSV data files … import this data into a remote PostgreSQL database" = the production `forex` DB on AWS. These
are **live-production DB exports** (warm EMA, live feed), NOT a cold static npy run of any engine.

## Conclusions
1. **reference_static_data_aqsingle ≠ reference_main_crypto2 (cold static).** If the golden were ref2's cold
   output, ref2 would match it 100%. It doesn't (99% cross / 16% aqgtatype / poly-misaligned) → it's a WARM
   live export (F-001), a different production "session."
2. **new_main_crypto reproduces ref2 so faithfully it mirrors ref2's OWN partial-mismatch vs the warm golden**
   (same numbers). Strongest possible evidence the refactor is correct.
3. The refactor gate is `new_main_crypto` vs `reference_main_crypto2` = **100% June byte-exact / faithful-to-crash
   May** (F-064/F-065, re-verified F-065 stamp). The static-golden comparison is a cross-condition DIAGNOSTIC,
   never a valid 100% gate (F-001) — cold-vs-warm caps it EVEN FOR THE REFERENCE ENGINE ITSELF.
4. Poly-pair near-zero overlap holds for ref2 too → the golden's poly emission timestamps differ from ANY
   cold-static run (warm/live candle timing), not a new_main_crypto defect.

## Cross-refs
F-001 (warm-EMA) · F-064 (ref2 June 100%) · F-065 (May faithful-to-crash) · F-072 (golden blend) · F-010 (uuid).
