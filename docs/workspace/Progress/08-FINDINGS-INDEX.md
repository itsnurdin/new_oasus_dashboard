# 08 — Findings Index (F-NNN)

> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — append a new
> row here immediately when a new `docs/ECC/findings/F-NNN-*.md` file is created (see
> `.claude/rules/progress-docs.md`). One line per finding; full text always lives in the source file.
> Last updated: 2026-07-25 · **79 findings indexed** (F-001–F-080; F-038 was never assigned/does not exist).

Grouped by the system/track each finding is about. Within a group, ordered by F-number (roughly
chronological). Status/date is copied from the finding's own header — treat FIXED/RESOLVED/CONFIRMED as
of the finding's own date, not necessarily still true today (cross-check `docs/Progress/09-PARITY-RESULTS-CURRENT.md`
for the latest numbers).

## System A — `main_crypto` (legacy track, vs `reference_main_crypto`/ref1) — 41 findings

| ID | Date | Summary | Status (at time of finding) |
|---|---|---|---|
| F-001 | 2026-06-10 | Reference CSVs carry production warm EMA state; cold-start batch cannot match early window | CONFIRMED |
| F-002 | 2026-06-11 | A-side timestamp gap blocks row alignment (B1) | CONFIRMED |
| F-003 | 2026-06-11 | Action-string vocabulary blocks triple-key alignment (B2) | CONFIRMED |
| F-004 | 2026-06-11 | Zone/GTAtype divergence on aligned rows (B3) | CONFIRMED |
| F-005 | 2026-06-11 | peth positive control proves B logic correct in pre-zone state | CONFIRMED |
| F-006 | 2026-06-11 | Triple-key alignment insufficient for tracker payload parity | CONFIRMED |
| F-007 | 2026-06-11 | Fresh-engine replay fixes pbtc B3 state carry-over | CONFIRMED |
| F-008 | 2026-06-11 | Triple-key alignment unlocks 57% A-side 5-col parity on peth/pbtc | CONFIRMED |
| F-009 | 2026-06-11 | Synthetic AQlogicAC row shape fix (MC_id + TpPdLnum) | CONFIRMED (code + rerun, see F-011) |
| F-010 | 2026-06-11 | `MC_id` is uuid4 and not comparable across independent runs | CONFIRMED — foundational, cited by D-009/D-010-analogue everywhere |
| F-011 | 2026-06-11 | F-009 pipeline re-run improves 5-col parity to 63% | CONFIRMED |
| F-012 | 2026-06-14 (S112) | `MISC_MAGROUTE_MAIN` cross-depth off-by-one from track-creation timing | PARTIALLY FIXED (TpPdL-anchor half fixed; cross-depth half open) |
| F-013 | 2026-06-14 (S112) | Pipeline track machinery goes dormant mid-run; triple-key metric was misleading | OPEN (critical, dominant parity blocker at the time) |
| F-014 | S116 | abtc `MAGROUTE_MAIN Cross['n2ndC']` mis-seed ← non-faithful F03 STP-hit dual-sentinel | ✅ ROOT FOUND + FIXED |
| F-015 | 2026-06-17 (S116) | F02 RR `ResetValid,TPFS,RR` must emit MRxEND close marker | ✅ FIXED |
| F-016 | S116 | Pipe lacked monolith's `DataDetailTable`/`tableTransferCombine` row-combine (close⊕route) | ✅ IMPLEMENTED + ENABLED |
| F-017 | 2026-06-17 (S116) | F02-RR `Final_TPFake` branch missing the n1stC-route recompute | ✅ FIXED |
| F-018 | S117 | MRCEnd order/TPAction accounting hypothesis | ❌ **DISPROVED** (pMP-return path never fires on May 2025 data) |
| F-019 | S117 | 4xn1stC "to F03" close marker is MP-based (was hardcoded MCEND) | FIXED + VALIDATED |
| F-020 | S117 | `history` close-event ledger + `DataTableManager` table-assembly port | ROOT CONFIRMED + SCOPED — dominant remaining lever at the time; supersedes F-018 |
| F-021 | S117 | Remaining 5-col divergence root map (13-agent workflow audit) | AUDITED + QUANTIFIED |
| F-022 | 2026-06-17 (S118) | F02 RR nn1stC-range `Lowest` never ran (t_fc==2 porting typo) | ✅ FIXED + VALIDATED |
| F-023 | 2026-06-17 (S118) | DoubleTrack capinsert omits `invalidCap` marking → stale cap promotes to spurious key-3 track | ✅ FIXED + VALIDATED |
| F-024 | S118 | magroute n1stC handler omitted RR-branch MP-progression | ✅ FIXED + VALIDATED |
| F-025 | S118 | Swallowed TypeError (`CBSPdL=None`) silently aborts `2xn1stC → to F03` | FIXED — supersedes F-012/F-006 aeth-07:00 hypotheses |
| F-026 | S118 | pbtc earliest root = companion-TpPdLnum copy rule is the WRONG AXIS (action, not crossnum/AQ-state) | ROOT PINNED — fix DEFERRED (gated + peth-100% regression risk); scope note also referenced in `.claude/rules/main_crypto.md` AQ-pass exclusion |
| F-027 | S118 | `action_needs_mr_close` missed the space variant of the RR token → off-by-one | FIXED |
| F-028 | S118 | pbtc missing-tracks root = key-3/R1 `MSPdL=inf` (pipe) vs finite (monolith) | ROOT PINNED — multi-session fix |
| F-029 | S119 | Cap reinsert minted a new id-time (pipe) vs preserved `TrackObj.id` (monolith) | RESOLVED — not the missing-block cause, redirected to F-030 |
| F-030 | S119 | pbtc 14:03–18:01 block root = key-7 MRM deleted at 12:08 by `track_active` suppression | ROOT PINNED (pipe-side) |
| F-031 | S119 | pbtc 14:03 block: `STP_F03` seeded `PdLHit.pPdL` with the mag's `nPdL` instead of `nnPdL` | FIX LANDED, net-positive |
| F-032 | S119 | pbtc key-7 deleted at 12:08 (post-F-031): to-F03 successor inserted at idx+1, not head | ✅ RESOLVED |
| F-033 | S119 | `MISC_MAGROUTE isDone` MR-close mapping must fire ONLY on a +2ndC (not −2ndC) | ✅ RESOLVED |
| F-034 | S119 | `MISC_MAGROUTE_MAIN` 4xn1stC "to F03" RR-41PRc branch was MISSING | ✅ RESOLVED (fxeth recovered two blocks) |
| F-035 | S119 | Full-month divergence root map (~1,700 in-scope missing/divergent rows) | MAPPED (diagnostic) |
| F-036 | S119 | RRPZ ('RR Maxcap +0') Renew route naive fix | ⛔ REVERTED — traded ~12 correct rows for ~73; needs full AddMaxcap1 lifecycle port |
| F-037 | S119 | Birth/creation root map: ~99 fresh-MC births = multi-session cap-lifecycle port | MAPPED — highest-leverage full-month gap, no clean isolatable fix |
| F-040 | S120 | Blocker #1 Session A: coexisting-lineage root CONFIRMED (Void_F01 birth) | ✅ CONFIRMED (read-only) |
| F-057 | 2026-06-26 | peth June-2026 track-creation freeze = REFACTOR cap-coexistence bug | ✅ ground-truthed via reference dual-run — Blocker #1 concrete instance |
| F-058 | S121-cont | Blocker #1 Session B: PINNED — pipe OVER-RETAINS a stale older lineage (not under-creates) | ✅ pinned (read-only) |
| F-066 | 2026-07-03 (S124) | Fresh System-A parity: `main_crypto` vs `reference_main_crypto`, full-month May-2025 | MEASURED — crossnum 100%, ~87–98%/pair 5-col; re-confirmed byte-identical 2026-07-25 |

## System A — `new_main_crypto` (clean-arch rewrite, vs `reference_main_crypto2`/ref2) — 12 findings

| ID | Date | Summary | Status |
|---|---|---|---|
| F-059 | 2026-06-27 | AQ pass's TPAction filter is a NO-OP on June data → System A cleanly isolated for P7 | GROUND-TRUTHED |
| F-060 | 2026-06-27 | Golden CSV rows are System-B-seeded; a System-A-only engine emits 0 rows to the parity sink | RESOLVED same day by P12/D-012 (A+B assembler) |
| F-061 | 2026-06-28 | `new_main_crypto` is 100% faithful to `reference_main_crypto2`, validated on HELD-OUT May 2025 data | GROUND-TRUTHED — surfaced the latent May-only crash bugs later fixed by D-013/D-015 |
| F-064 | 2026-07-02 | E2E: fresh-regenerated `new_main_crypto` (A+B fused, aq=True) matches `reference_main_crypto2` 100% on ALL 6 pairs | GROUND-TRUTHED |
| F-065 | 2026-07-03 | May-2025 held-out: `new_main_crypto` reproduces `reference_main_crypto2` exactly up to the reference's own crash | GROUND-TRUTHED (re-verified S125-cont6: June 100%/6 byte-identical) |
| F-072 | 2026-07-05 (S125-cont4) | Serving `new_main_crypto` on `:3000` + tz-normalized compare vs `reference_static_data_aqsingle` | DONE — early read said "golden closer to ref2"; **superseded by F-078 (golden is actually ref1)** |
| F-074 | 2026-07-05 (S125-cont7) | `reference_static_data_aqsingle` is a WARM live-production export, NOT `reference_main_crypto2`'s cold-static output | GROUND-TRUTHED |
| F-075 | 2026-07-05 (S125-cont8) | Poly golden follows the ref1 lineage, NOT ref2 — root cause of the 15-row poly overlap | GROUND-TRUTHED |
| F-076 | 2026-07-05 (S125-cont9) | ROOT CAUSE of poly ~3% match: May poly npy stored DESCENDING → processed BACKWARD in time | GROUND-TRUTHED (decisive test) |
| F-077 | 2026-07-05 (S125-cont10) | Fix #2 (guard sort ascending) applied & VERIFIED: May poly now forward, gate intact, bonus crash eliminated | DONE — **fix is on-disk but UNCOMMITTED** (`new_main_crypto` is manual-commit-only per D-005/G1) |
| F-078 | 2026-07-05 (S125-cont11) | DEFINITIVE: `reference_static_data_aqsingle` golden was produced by ref1 (`reference_main_crypto`), NOT ref2 | GROUND-TRUTHED — resolves the F-072 "closer to ref2" framing |
| F-079 | 2026-07-05 (S125-cont12) | DEEP ANALYSIS: ref2-vs-golden gap is the inherent ref1↔ref2 engine difference, NOT a bug/missing logic | GROUND-TRUTHED — closes the golden-provenance investigation arc (F-072→F-079) |
| F-080 | 2026-11-27 (DASHV2-P1) | VM market `*_result` tables store New York local `time` (text, EST/EDT); `_utcmin6` / `_utcmin3` fixed UTC-6 / UTC-3; only `sst` (timestamptz) and pipeline CSVs are UTC | CONFIRMED read-only; drives `new_oasus_dashboard` D16 (`web/src/lib/timezone.ts`) |

## System B — `main_aqsingle` (proven port, vs `reference_main_crypto`'s `aqsingle.py`) — 19 findings

| ID | Date | Summary | Status |
|---|---|---|---|
| F-039 | S120 | Disposition of the 9 red System-B tests (Blocker #2) | ✅ RESOLVED — suite green (832 passed/1 skipped/7 xfailed/0 failed) |
| F-041 | S121 (B34) | Xpip `inf` is a faithful in-memory sentinel; production serializes it to `None` | ✅ CONFIRMED + FIXED — engine snapshot only, no monolith change |
| F-042 | S121 | System B next-roots roadmap (post-B34), with main-loop corrections to agent investigation | ✅ ground-truthed |
| F-043 | S121-cont | System B: SVAcnt/cMC-id/cMR-id/GTAtype are ONE coupled lock-state cluster (not independent quick-fixes) | ✅ ground-truthed — corrects F-042's agent picks |
| F-044 | S121 | System B parity ceiling = AC/AO invocation (TPAction); authentic-TPAction is the only faithful unlock | ✅ ground-truthed — supersedes F-042/F-043 framing |
| F-045 | S121 | PROOF: System B reproduces the monolith 100% when fed authentic TPAction (gap = feed, not B) | ✅ PROVEN — foundational for D-007 |
| F-046 | S121 | A-side TPAction exposure blocked: `main_crypto`'s pipeline doesn't produce structured TPAction | ✅ ground-truthed — attempted fix reverted clean; identifies a `main_crypto` gap |
| F-047 | S121 (council Phase 2) | Cold B-vs-monolith guard must be LIVE; a frozen-fixture replay is fragile (datetime fidelity) | ✅ ground-truthed — implements D-007 |
| F-048 | S121-cont (post D-007) | Cold B-vs-monolith oracle re-confirmed (gate green); Z3 is the residual outlier | ✅ ground-truthed |
| F-049 | S121-cont | Z3/Z1 Xpip/VA1 co-failure ROOT: engine holds stale Xpip on AO candles (monolith nulls it) | ✅ root localized |
| F-050 | S121 Phase A | F-043 cluster KEYSTONE pinned: single Z0/TP candle, the FrAlogic branch (NOT Xpip) | ✅ ground-truthed |
| F-051 | S121 Phase D | Phase D: the System-B cold-oracle gap, fully decomposed (drift vs genuine) | ✅ ground-truthed — capstone of F-048→F-049→F-050 |
| F-052 | S121 Phase D | Phase D coverage: cold oracle extended to all 6 pairs; B26.1 drift is UNIVERSAL | ✅ ground-truthed |
| F-053 | S121 Phase D | Flip-corrected multi-pair cold gate built + GREEN 6/6; first catch (fxeth) resolved | ✅ built + validated + committed |
| F-054 | S121 Phase D/E | **System B is 100% faithful to the monolith on ALL 6 pairs** (cMR-id residual RESOLVED) | ✅ LANDMARK — closes F-048→F-053 arc |
| F-055 | S121-cont23 | System B output-row `aqsingledata` contract is VERIFIED (by equivalence, no projection) | ✅ ground-truthed |
| F-056 | S121-cont23 | `MCMRByKey` ledger must NOT ride in the per-row output payload (bloats serialization) | ✅ ground-truthed — design implication, flagged for cleanup |
| F-062 | 2026-07-02 | Full-STATE cold B-vs-monolith gate = 100% on ALL 6 pairs (MISSION #1 closed) | ✅ GROUND-TRUTHED — supersedes F-054's peth-only coverage |
| F-063 | 2026-07-02 | The 7 red L1 tests are pre-existing, untracked, out-of-scope System-A TDD-RED scaffolds (NOT a System-B regression) | ✅ GROUND-TRUTHED |

## System B — `new_main_aqsingle` (from-scratch rewrite) — 4 findings

| ID | Date | Summary | Status |
|---|---|---|---|
| F-067 | 2026-07-03 | `new_main_aqsingle`: from-scratch clean-arch System-B rewrite STARTED (P0 + P1a green) | Phase 0 + P1a DONE |
| F-068 | 2026-07-04 (S125) | `new_main_aqsingle`: P1b + Wave-A green (1283 tests); P2/P3 remainder blocked by session limit | PARTIAL |
| F-069 | 2026-07-04 (S125-cont) | `new_main_aqsingle`: P2–P4a COMPLETE — all 11 processors + engine seam, 2667 tests green | P0–P4a DONE; P4b/P5 remaining at the time |
| F-070 | 2026-07-04 (S125-cont2) | `new_main_aqsingle`: P4b + P5 COMPLETE — 100% vs the monolith on all 6 pairs; literal DoD reached | **P0–P5 COMPLETE** — closes the rewrite |

## Cross-cutting / infra (pipeline integration + dashboard) — 2 findings

| ID | Date | Summary | Status |
|---|---|---|---|
| F-071 | 2026-07-04 (S125-cont3) | A→B pipeline wired to `new_main_aqsingle` (AQ_ENGINE toggle); refactor A→B output served on `localhost:3000` | DONE — 0 AQ-col diffs vs `main_aqsingle` baseline, all 6 pairs |
| F-073 | 2026-07-05 (S125-cont5) | `new_main_crypto` (A) + `main_aqsingle` (B) via row-replay tool; served on `:3000` | DONE — explicitly a cross-lineage **hybrid**, matches no single golden, visualization-only |

---

## Notes on findings NOT indexed above
- **F-038 does not exist** (number never assigned/used in the sequence — not a data-loss gap).
- `docs/ECC/findings/README.md` and `TEMPLATE.md` are meta files, not findings — excluded from the count.

## Cross-references
Full text of every finding: `docs/ECC/findings/F-NNN-*.md`. Related: `docs/Progress/07-DECISIONS-LOG.md`
(D-NNN decisions that findings triggered), `docs/ECC/LESSONS-LEARNED.md` (L-NNN one-paragraph lessons
distilled from these findings), `docs/REFACTOR-DOCS-AND-REPORTS/06-FINDINGS-AND-LESSONS.md` (the
2026-07-05 snapshot narrative version of this same index).
