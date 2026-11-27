# F-027 — `action_needs_mr_close` missed the space variant of the RR token → 4xn1stC MR-progression off-by-one

**Status:** FIXED (Session 118) · **Repo:** main_crypto (System A) · **Family:** R-A (magroute MP-progression, F-024 sibling)

## Symptom (scoped 5-col parity)

Two of the genuine in-scope R-A MR diffs were the *same shape* on the *same candle*:
- **aeth 2025-05-02 16:03** — ref `MR=3` / pipe `MR2END`
- **fxeth 2025-05-02 16:03** — ref `MR=3` / pipe `MR2END`

The close was **one event late** in the pipe:

```
            16:00 4xn1stC 'TPRMS, RR'        16:03 n2ndC '-2ndC'
REF:        MR2END (close MP-leg, RR→MP++)   MR=3   (new leg's first 2nd-cross)
PIPE:       MR=2   (NOT closed)              MR2END (closes here, 1 candle late)
```

## Root (string-match bug)

Dual-run (`trace_magroute_fxeth.py aeth 2025-05-02 15:58 16:06`): at 16:00 the monolith classifies
`MagCrossType=4xn1stC`, `mag_route='RR-41PRa'`, `mag_action='TPRMS, RR'`. The pipe's 4xn1stC RR-41PRa
branch (`_magroute_main.py:837`) DOES fire — `MP+=1`, insert `MISC_MAGROUTE`, `delete_track=True` — but
it sets `close_mr_num` only `if RowBuilder.action_needs_mr_close(action)`. That gate
(`row_builder.py:162`) checked `",RR"` (no space) / `startswith("RR,")` / `== "RR"`, but the
route_engine action for `RR-41PRa` is **`'TPRMS, RR'`** — comma-**SPACE**-RR (`route_engine.py:33`).
So the gate returned **False** → no `close_mr_num` → the deleted MP-leg emitted a numeric `MR=2`
instead of `MR2END`, and the MR2END slipped to the next cross (16:03).

The monolith has no such gate — its 4xn1stC `RR-41PRa` branch (`__init__.py:1493-1502`) ALWAYS
`DeleteTrack=True` + `MP += 1`, and the deleted leg's `MR2END` comes from the table-combine. The
action-string spacing is irrelevant in the monolith; the pipe's gate just hadn't covered it.
(route_engine emits both `'TPRMS,RR'` at 2xn1stC and `'TPRMS, RR'` at 4xn1stC, plus `'RR Maxcap +0'`.)

## Fix (token-precise — a standalone `RR` comma-token, space-insensitive)

`row_builder.py:action_needs_mr_close`:

```python
if "RR" in [tok.strip() for tok in action.split(",")]:
    return True
```

⚠️ **First attempt over-matched (faithfulness error, but no test failure):** an
`... or action.startswith("RR ")` clause made the **Renew** action `'RR Maxcap +0'` (route_engine.py:650)
close as MRxEND — it must stay numeric. This produced no parity/test change in the May-2025 window
(the Renew rows didn't alter the scored 5-col), but it is wrong, so corrected to **token-precise**:
match only a STANDALONE `RR` comma-token — `'TPRMS, RR'`→True, `'RR'`→True, `'ResetValid,RR'`→True, but
`'RR Maxcap +0'`→False (Renew, = baseline), `'TPMagBuy,RMS'`→False. Equals baseline for every existing
action + adds the space variant `', RR'`. TDD: `test_f027_action_needs_mr_close_rr_space.py` (5 tests,
incl. a Renew-stays-numeric guard).

**Diagnosis correction:** the 6 suite failures observed during this work were NOT from F-027 — both the
over-match and token-precise F-027 suites showed the SAME 8 fails (6 + 2 pre-existing). They were from
the **parity-scope HARNESS exclusion** (separate change): `test_compare_pair_returns_structure` asserted
`ref_rows == 300`, but excluding AQ-pass rows makes `ref_rows < 300`. Fixed by updating that test to the
real invariant (`ref_rows <= limit` and `aligned + missing == ref_rows`). **Lesson: when adding a
scope-exclusion to a measurement harness, the harness's own structure/threshold tests must be updated in
the same change; and an action-string matcher must tokenize on comma, never substring/prefix-match.**

## Result (300 rows, vs reference) — FAITHFUL fix, helps FULL parity; SCOPED neutral

Post-regen the pipe at aeth 16:00 now emits `4xn1stC MR2END` (was MR=2), matching the monolith.
- **FULL** parity: aeth 93.0→**93.3**, global MR diffs **55→53** (−2); abtc/peth/pbtc/fxeth/fxbtc
  unchanged. **Zero regression.**
- **SCOPED** parity: **unchanged** (aeth 98.1, MR 9). Because the 16:00 MR field is already excluded
  by the AQ-coincident-close rule, the now-correct value doesn't move the scoped score.

**So F-027 is a faithful correctness fix (improves DoD (b) + full parity) but closes 0 SCOPED diffs.**
It exposed that the aeth/fxeth **16:03** scoped diff is a SEPARATE, deeper root: F-027 makes the pipe
close the MP-leg at 16:00 (correct) and insert the new `MISC_MAGROUTE` leg (`_for
TP_ON_NEXT_2ND_CROSS`); at **16:03** that new leg CLOSES on the `-2ndC` in the pipe (→ MR2END) while
the monolith CONTINUES (MR=3). That is a **new-leg / cross-type-TP timing** issue (the inserted leg
treating the negative `-2ndC` as its TP 2nd-cross), not the close-gate — multi-session.

## Bisect verdict on the "4 MR off-by-ones" — NOT one root (3+ distinct)

- **aeth 16:03 / fxeth 16:03** (same candle): 16:00 close-gate = **F-027 (fixed, faithful)**; the
  residual 16:03 diff = new-leg `-2ndC`-TP timing (deeper).
- **fxeth 07:36**: `2xn2ndC` (ref) vs `5xn2ndC` (pipe) = cross-depth/MP-reset (**F-012** family, deep).
- **pbtc 11:42**: separate root (with pbtc's NoTime missing-tracks creation-anchor R-A).

Sibling of **F-024** (n1stC RR-branch MP-progression). Suite: 423 pass / 2 pre-existing fail
(+5 F-027 tests). TDD: `main_crypto/tests/test_f027_action_needs_mr_close_rr_space.py`.
