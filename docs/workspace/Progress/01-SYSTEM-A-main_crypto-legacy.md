# 01 — System A: `main_crypto` (legacy track, vs `reference_main_crypto`)
> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — update on every
> session/deployment/migration/refactor/decision touching this track (see `.claude/rules/progress-docs.md`).
> Status: **FROZEN/superseded since 2026-06-30** · Last updated: 2026-07-25

## Overview

`main_crypto/` (built on top of the `refactor_crypto/` clean-arch package) is the **original** System-A
refactor track in the OASUS workspace. It is a clean-architecture rewrite of the **ref1** monolith,
`reference_main_crypto/modules/cycles/__init__.py` (4247 lines, READ-ONLY, R13), covering the pipeline
`HLOC → MACD/signal indicators → cross detection → C1–C6 cycle state machine → tracker rows`.

**Explicitly out of scope:** the AQ-pass block at ref1 lines 3847–3874 (`PrePostRange`/`SingletonAQtimeConfig`,
`misc.aqsingle.AQlogic`, `AQlogicAC`/`AQlogicAO` companion-row emission). That block is **System B** and is
deferred to the `main_aqsingle` track (see `04-SYSTEM-B-new_main_aqsingle.md` / `03-SYSTEM-B-main_aqsingle.md`).
`main_crypto` never ports `aqsingle.py` itself, the `MRCEnd_data` close-counter, the close-MR combine, or the
`aqsingletype` column (F-020, F-026). The `"tracker"` row emission (line 3858) stays in scope; only its
AQ-derived inputs (`data_single`/`history` MCMR) are deferred. Full scope text: `.claude/rules/main_crypto.md`.

Architecture: the monolith is decomposed into `main_crypto/cycles/processors/…`, `indicators/`, `trading/`,
`types_setup/` following the many-small-files rule — the tracker emission (one giant function in the monolith)
is split across small processor modules (hotspot: `cycles/processors/tracker_processor.py`, 3,392 LOC).
The A→B pipeline runner that produces datasets for downstream comparison/dashboard is
`pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py`.

## Timeline & Milestones

| Date / Session | Milestone |
|---|---|
| 2026-04-11 | ECC bootstrap (Session 1); Phase-0 parallel-run harness against `refactor_crypto` |
| 2026-04-12 → 04-19 | Phase 1 (unblock refactor_crypto) → Phase 3 (SR Manager parity) → Phase 4 (cross detection + status processor) → Phase 5 (sling/twin/F02/F03 validators) COMPLETE |
| 2026-04-15 → 04-17 | Phase 6 (route engine + MR field wiring) → Phase 7 (tracker-driven row builder) → Phase 8 (MagRoute branches, PrepCap chain) → Phase 9 (AQSingleData initial-state port) |
| 2026-04-17 | Phase 10 (Test Correctness Audit), Phase 11 (MC_id structural parity + multi-pair runner isolation) |
| 2026-04-17 | **Phase 13: peth/pbtc 100% parity achieved** (Session 22) — the FIX-1..FIX-11 cycle-timing-fix saga |
| 2026-04-19 | Session 26/27: `sorted()` TypeError fix (aeth 94.9%→100%), full documentation suite |
| Sessions 93–119 (~2026-06) | 5-column parity effort against `reference_main_crypto` on cold-start npy: March-2025 → **100%** (277/277 tests); May-2025 full-month progressively raised via F-014…F-036 fixes (see Key Bugs & Fixes) |
| Session 112 | C5 route-creation code confirmed a faithful port of monolith `:4099-4137`; the C5 track timing gap traced **upstream** to the C1–C6 cycle state machine (Phase-4 blocker) |
| Session 113 (correction) | The apparent "F03/STP zombie" dormancy bug (F-013) was RE-DIAGNOSED as a faithful port — the monolith reinserts identically; the real cause is upstream track-creation-time state divergence, same root as F-012/Phase-4. **Do not patch `_f03_route.py`.** |
| Session 114 | TRUE full-output 5-col parity harness (`compare_output.py`) replaces the misleading 300-row triple-key tool (F-013); OOP target design approved for `tracker/` package |
| Session 116 | 5 faithful fixes landed (F-014 dual-sentinel, F-015 MR1END, F-016 DataDetailTable close⊕route combine, F-017 F02-RR route recompute, F-018 MRCEnd order-ledger characterization); global MR diffs 157→127 |
| Session 119 | F-031…F-034 landed; **300-row window (May 1-3) reaches ~97-100%/pair**; ⚠️ metric correction: the standard metric is full-month (`--limit 5000`), where the same fixes only reach ~94-98%/pair |
| 2026-06-23 → 06-26 | **F-057 "MP-ceiling" saga** — peth June-2026 track-creation freeze investigated across 5 fix-attempts, ALL REJECTED as unfaithful before being correctly diagnosed (see Key Bugs & Fixes) |
| 2026-06-25 | F-058 — Blocker #1 Session B pinned: the pipe **over-retains** a stale older lineage (not under-creates) at aeth 2025-05-19 09:58 |
| **2026-06-30** | **Track declared FROZEN/superseded** — effort pivoted to `new_main_crypto` (the ref2 clean-arch rewrite, see `02-SYSTEM-A-new_main_crypto.md`). ECC SSOT reconciled (S122-cont-11). |
| 2026-07-03 (S124) | Parity **re-measured** post-freeze for the lineage-mapping effort: F-066 |
| **2026-07-25 (this session)** | Parity **re-measured again**, byte-identical to F-066 (track is frozen, no code changes) — confirms stability. crossnum 100%; aeth 88.7 · abtc 91.9 · peth 87.1 · pbtc 95.5 · fxeth 89.3 · fxbtc 98.4 (5-col %, full May, `--limit 5000`) |

## Key Bugs & Fixes

- **FIX-1..FIX-11** — the original cycle-engine timing-fix saga (Sessions ~8-22) that got peth/pbtc to 100% on the March cold-start dataset. Includes FIX-5 (MCEND at 18:44:00, Session 87) and the FIX-11 companion guard (Session 112: suppress spurious AQlogicAC when MISC_MAGROUTE_MAIN deleted with `rows=[]`, the C5_New DoubleTrack capinsert path).
- **F-006/F-008 (track identity)** — payload/triple-key alignment problems that blocked strict MC_id comparison; motivated the switch to the 5-col + triple-key `(time, crossnum, action)` methodology used ever since.
- **F-012 (the deep blocker)** — ALL remaining full-month diffs on the 5 non-peth pairs collapse to one root: the MAGROUTE_MAIN cross-depth counter (fc/sc) off-by-one, caused by track-creation timing/initial-state divergence upstream in the cap-buy → MAGROUTE_MAIN creation chain. `_mag_cross_def` itself is a faithful port; the fix is upstream (Phase-4 C1–C6 reconstruction), never landed as a full fix — this is why the track never reached 100%/pair.
- **F-013 (dormancy, corrected)** — a self-reinserting MISC_STP_F03 "zombie" was initially thought to be a refactor bug; line-by-line comparison proved the machinery is a faithful port (the monolith ALSO reinserts in that branch) — the zombie is perpetual only because its creation-time state differs from the monolith (same root as F-012).
- **F-014…F-018 (Session 116, 5 faithful fixes, zero regression)** — dual-sentinel removal, MR1END emission, F02-RR route recompute, DataDetailTable close⊕route row-combine, MRCEnd order-ledger characterization. Dropped global MR diffs 157→127.
- **F-029** (cap-reinsert id-time drift) — landed (cap-id preservation), faithful, but 5-col-*neutral* (didn't fix the missing-block root cause).
- **F-031…F-034 (Session 119)** — four more faithful fixes (RRPZ handling attempted-then-reverted per R5 in F-036; fxeth `RR-41PRc` branch F-034); pushed the 300-row window to ~97-100%/pair. F-036 (RRPZ 'RR Maxcap +0') was **reverted** — the naive fix broke 12 reference-matching rows; correct fix requires porting the `AddMaxcap1` lifecycle (deferred).
- **F-057 (peth June-2026 freeze) — the "MP-ceiling" saga, 5 wrong-fixes avoided.** Investigated across commits `9523544`→`6394b37`→`9bf2311`→`45e9ae5`→`c7618bb` (2026-06-24…06-26). A decisive dual-run against the live reference monolith on the *same* June peth npy proved the monolith does **not** freeze (3,458 tracker rows vs the pipe's 1,444) — two tracks (`be4344cb` MAGROUTE_MAIN at MP=4, `94ea10b6` PrepCap stuck `RestartCap=True`) deadlock and absorb every subsequent cross. Root cause: no max-MP/max-cross ceiling in `_core.py`; classified as part of the **Blocker #1 cap-coexistence** family (F-023/F-030/F-037). Multiple proposed fixes (MP-ceiling patch, multi-site DoubleTrack) were built, tested, and explicitly **rejected as unfaithful** before the team stopped chasing it — R5-gated, requires a genuine multi-session Phase-4 reconstruction, not a patch.
- **F-058 (Blocker #1 Session B)** — pinned via dual cap-inventory trace: at aeth 2025-05-19 09:58 the pipe holds **2** concurrent tracks (a stale 01:59 lineage **+** a new C5_Double cap) where the monolith holds **1** clean cap. Confirms the pipe **over-retains** stale lineages rather than under-creating — read-only finding, no code changed.

## Current Parity Status (authoritative, re-measured 2026-07-25)

**Harness:** `python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 5000` (full May-2025, cold-start npy, vs `reference_main_crypto`). Columns: `time, crossnum, MR, TpPdLnum, TpPdLtime`; triple-key align `(time,crossnum,action)`; AQ-pass rows dropped; `MC_id` (uuid, F-010) excluded.

| Pair | 5-col % | Notes |
|---|---|---|
| aeth | 88.7 | |
| abtc | 91.9 | |
| peth | 87.1 | |
| pbtc | 95.5 | |
| fxeth | 89.3 | |
| fxbtc | 98.4 | |

**Global per-column:** crossnum **100%** (the keystone metric — cross detection itself is fully faithful) ·
TpPdLtime 95.8% · TpPdLnum 94.1% · MR 93.4%.

Byte-identical to the prior measurement (F-066, 2026-07-03) — expected, since the track is frozen and no
production code has changed since 2026-06-30.

## Why It's Frozen — the Structural Cap

Per `docs/ECC/planning/main_crypto.md` (last updated 2026-06-30), the residual blocker is **Phase-4 cycle-engine
timing**, not a patchable bug:

1. **FIX 2a — missing tracks** (aeth: C5@16:20 + key-3@09:16; fxeth: key-3@10:23 + key-7@22:52). The reference
   creates these MAGROUTE tracks; the pipe never does. Requires tracing why the C5/key-3/key-7 creation gate
   doesn't fire at those exact candles in the C1–C6 status machine.
2. **FIX 2b — over-emission / MP progression** (pbtc, fxbtc, and within aeth/fxeth tracks). Tracks are created on
   time but emit more rows with MR one step behind — the track doesn't advance MP→MCEND / terminate when the
   monolith does.

peth is the only pair at 0 missing / 0 shifted tracks (why it historically reached 100% on narrower windows) —
the target shape all other pairs would need. Reaching 100% on all 6 pairs requires a dedicated multi-session
C1–C6 reconstruction effort, which is why the user chose to pivot the primary System-A effort to a from-scratch
clean-arch rewrite of the **newer** SERVER reference instead — see `02-SYSTEM-A-new_main_crypto.md`.

## Cross-References

- Rules: `.claude/rules/main_crypto.md`, `.claude/rules/testing.md`
- Planning (superseded content retained): `docs/ECC/planning/main_crypto.md`
- Findings: `F-001` (warm/cold), `F-006/F-008` (track identity), `F-010` (MC_id uuid), `F-012` (deep blocker),
  `F-013` (dormancy, corrected), `F-014`…`F-018`, `F-020/F-026` (AQ-pass exclusion boundary), `F-029`,
  `F-031`…`F-036`, `F-057` (MP-ceiling saga), `F-058` (Blocker #1 Session B), `F-066` (fresh parity remeasure)
- Lineage/parity synthesis: `docs/REFACTOR-DOCS-AND-REPORTS/02-REFACTOR-TRACKS.md` (Track 1),
  `docs/REFACTOR-DOCS-AND-REPORTS/05-PARITY-RESULTS.md`, `docs/SYSTEM-LINEAGE-MAP.md`,
  `docs/SYSTEM-LINEAGE-MAP-REPORT.md`
- Successor track: `docs/Progress/02-SYSTEM-A-new_main_crypto.md`
