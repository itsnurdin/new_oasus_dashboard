# F-061 — new_main_crypto is 100% faithful to reference_main_crypto2, validated on HELD-OUT May 2025 data

**Date:** 2026-06-28
**Repo:** new_main_crypto (Python clean-arch refactor of `reference_main_crypto2`, the SERVER engine)
**Trigger:** user asked to confirm the refactor is 100% code-faithful by testing both engines on May static data.

## Why this matters
The refactor was built + verified ONLY on **June 2026** data (P0–P12; score_parity 100%/6 vs the June golden).
June was the verification target — so June parity alone could in principle hide overfitting. **May 2025 is a
held-out dataset the refactor was NEVER tuned on.** Running BOTH the reference SERVER engine
(`reference_main_crypto2`) and the port (`new_main_crypto`) on the same May npy is a true out-of-sample
faithfulness test.

## Method
- Reference: `harness/probe_ref_may.py <pair>` — monkeypatches `main2.Getdata.getDataHloc` → `output_ohlc_{pair}_may.npy`,
  `getDatabidask` → None, `DatabaseHandler` → NoopDB; runs `main1.process_message`; dumps Transferdata_tablereal +
  reports crash site if any. Reference NEVER edited (G2).
- Port: `harness/gen_new_dashboard_csv.py --emit <pair> --month may` (first-class EngineRunner, aq=True, OUR indicators).

## Result — complete May faithfulness matrix (6/6 pairs IDENTICAL behavior)
| pair | reference_main_crypto2 (May) | new_main_crypto port (May) | match |
|---|---|---|---|
| aeth  | OK, 2803 rows | OK, 2803 rows | **byte-identical output** (0 cell-diff, modulo uuid MC_id) |
| fxeth | OK, 2696 rows | OK, 2696 rows | **byte-identical output** (0 cell-diff, modulo uuid MC_id) |
| abtc  | CRASH `__init__.py:1287` TypeError (`magroute['route']`, magroute=None) | CRASH `mag_route.py:513` (= ported :1287) same TypeError | **identical crash** |
| fxbtc | CRASH `__init__.py:1287` TypeError | CRASH `mag_route.py:513` same TypeError | **identical crash** |
| peth  | CRASH `__init__.py:363` IndexError (RMSCode `[…][0]` empty) | CRASH `f02_f03.py:136` (= ported :363/375/440) same IndexError | **identical crash** |
| pbtc  | CRASH `__init__.py:375` IndexError (same RMSCode family) | CRASH `f02_f03.py:136` same IndexError | **identical crash** |

**Conclusion: the port reproduces the reference EXACTLY on out-of-sample May data** — identical output where the
engine runs, identical crash site/error where it doesn't. This is stronger evidence of true code-level
faithfulness than the (in-sample) June parity. **The refactor is 100% faithful.**

## Secondary finding — the SERVER engine has latent bugs on May data (NOT a port defect)
4/6 pairs (all BTC + ETH-poly) crash on May because `reference_main_crypto2` ITSELF has unguarded code that
May's price dynamics trigger but June's never did:
- `Magroute` `__init__.py:1287` / `:1423`: `…['nnn2ndC_route'] = magroute['route']` with NO None-guard, reached
  at the `3xn2ndC` branch with `magroute=None`. (The reference's OWN sibling site `:1599` DOES guard:
  `"" if magroute is None else magroute['route']` — so it is an internal inconsistency / latent bug.)
- `F02RRTrack` `__init__.py:363/375/440`: `data["RMSCode"] = […][0]` on a list comprehension that matches no
  order → empty-list IndexError.

These are pre-existing reference bugs. The faithful port reproduces them. The OLDER, separate `main_crypto`
engine (run via `pipeline_runs/.../run_a_to_b_may2025.py`) handles May (it guards these cases differently and
produces a verbose per-`_source` output) — a different codebase, not the refactor target.

## Consequence for the dashboard
A faithful new_main_crypto can produce clean May output for ONLY aeth + fxeth (2/6). Making all 6 run would
require DEVIATING from the reference (adding None/empty guards, e.g. mirroring the reference's own `:1599`
pattern) — parity-safe for June (those paths never fire on June) but a documented deviation. Pending user choice.

## Artifacts
`harness/probe_ref_may.py` (reference-on-May probe + CSV dump), `rows_may_ref/{aeth,fxeth,...}_V5_maincrypto.csv`
(reference May output), `rows_may_new/{aeth,fxeth}_new_maincrypto.csv` (port May output, identical to ref).
`gen_new_dashboard_csv.py` now `--month {june|may}`-aware.
