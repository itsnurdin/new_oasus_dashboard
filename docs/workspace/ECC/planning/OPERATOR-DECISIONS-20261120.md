# Operator decisions - gold-prod fix track (collected 2026-11-20, sessions S5 / S10 / S12)

> Canonical in the hub `new_main_crypto/docs/workspace/ECC/planning/` (mirrored). Every decision the implementers or the
> independent reviewers could not take themselves. Until you answer, the code keeps today's behaviour (the byte-identical
> gates prove it). Earlier queue: `docs/workspace/AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md` section 4 (D-1 .. D-13); D-1, D-3,
> D-4, D-7, D-8, D-9, D-10, D-12, D-13 are still open there and are not repeated here unless a session raised them again.
> Answer format: `<id>: <option letter or text>`. Each answer becomes an AMB entry (C) or a DECISIONS entry (A / B).

## Answered by the user

- **D-6 / D-6b** (2026-11-21) - Answered: 0.SP pink MCE = no eGVA, no PreZone AQ number, no normal xPip, no SIM pink vGVA; 0.SP Blue MCE =
  no eGVA, PreZone AQ number, ShadowBlue VA1 yes/no, no normal xPip, no SIM Blue vGVA; the chart does not matter. A plain cMCE (MC hit
  an xPip) is never a 0.SP MCE, so its colour is never read. Done: C AMB-131 (`efc5736`); month 897 -> 903 rows, only pbtc 16-17 Sep
  (17 Sep 10:31 `pass RTQ - {nonP-0SP.RTQ-1}`). VM migration 066 applied 2026-11-21.
- **D-11** (2026-11-20) - Answered: drop the `isDone` faithful-port bug. Unblocks A-W3 (next A session, gate A + gate B as proof).

## Resolved by default in this run (reversible; say so to undo)

- **OD-S10-ratchet-lock** - Done: ratchet locked in all three repos (C 1804, B 915, A 3447 / mypy 19).
- **OD-pg-rollback-scope** - Done: `PostgresRowSink.flush` rolls back on any failure again and re-raises (A `e8c4b20`).
- **OD-replay-multi-pair-failure** - Done: `replay_A_into_B` replays every pair, then exits 1 listing the failed pairs (A `e8c4b20`).
- **OD-ruff-plc0207** - Done: `ruff check .` passes in A (no PLC0207 left at commit time).
- **OD-S10-hub-ssot** - Done: hub ECC PROGRESS + this file + plan / hand-off trackers updated and mirrored.

## Wave 2 (S6-S8, 2026-11-21) - switch the new producers on?
Full briefs with Lucid quotes and rows: C `docs/reports/wave2_decision_briefs_20261121.md`. All flags are off today (month byte-identical).
- **W2-1 (D-1 + C-L1)**: turn on AMB-132 (vGVA VA0 attrs) together with AMB-133 (Lucid order {6} -> {7} -> {8}). Measured: 0 rows (fxbtc / abtc
  7-8 Sep 8 Sep 01:07 stay `{vGVA.btSP-6}` ISO like the sheet). Recommendation: yes, both together.
- **W2-2 (C-L5)**: AMB-134 `fra_kind` (any AQH owner = +AQHunt). 0 rows. Recommendation: yes.
- **W2-3 (C-L4)**: AMB-135 RT validity of a Blue VA2 normal xPip feeds VoidRTQattempt PoffPost-1/3a, nonP1SP-1. 0 rows. Recommendation: yes.
- **W2-4 (C-L3)**: AMB-141 SIM ladder keys. 0 rows. Recommendation: yes.
- **W2-5 (C-L2)**: AMB-140 btSP rival list: 5 rows (8-9 Sep peth 9 Sep 11:01 `pass btSP - {vGVA.btSP-2}`; 25-26 Sep abtc 26 Sep 06:55 and its
  FrA1-3 AC lose `{MaxCap +V}`). Reviewer findings open. Recommendation: keep off, fix the producer first.
- **W2-6 (D10 / C-L6)**: FrA-xPip RT pass alone never takes Set Prio (option A) + ReScan behind a flag for the one real take (25-26 Sep fxbtc
  26 Sep 09:22 FrA4) + Ghost half "not implemented". Recommendation: A + B + D.
- **W2-7 (D-8 / C-L8)**: soScnP6P vs lTkakic49aF0 / SIkasRCWYu1p: timeline reading behind a flag (0 rows while B labels are trusted); ask about
  15-16 Sep peth 16 Sep 04:46 and 26-27 Sep fxbtc / abtc 27 Sep 01:31. Recommendation: C + D.
- **W2-8 (D-13)**: 46 not-in-audit names: only `xpip_value` (CAP-01, expected byte-identical) and `iso_egva` can run today; rest are behind
  AMB-90 / AMB-63 or have no caller. Recommendation: produce `xpip_value` next, park the rest with C-L7 / C-L6.

## Set Story logic / sheet (C) - needs your reading of Lucid and the sheet

### D-2
- **Question:** Raised again because C-F5 made it visible: RTS-030 with an eGVA holder that has no #1-preMCE marker. The shared reader keeps today's effective result: None, the rule does not apply, and the nP-1SP AQH is detected. The deleted rt_scan copy returned False (blocked). So RtScanResult.nonp1sp_allowed for these AQHs moved from False to None. That field is not in the output.
  - A: keep today (allow; matches the validated sheet on 10 Sep 08:24) and record it as an AMB
  - B: Lucid literal: block (False) and accept that the 4 rows drop
- **Recommendation:** A (hand-off recommendation): keep it and record the AMB.
- **Impact:** Today's behaviour = the rows exist. Under B four nP-1SP AQH rows would drop: 9-10 Sep fxbtc and abtc 10 Sep 08:24 (eGVA holder peth), and 27-28 Sep aeth 28 Sep 06:16 and fxeth 28 Sep 06:25 (eGVA holder abtc). File: aqset_story/processors/rts030.py egva_allowance.
- Raised by: C S5 C-F5/C-F6/C-Q8

### D-5
- **Question:** RTS-030 (5x.rtqMa5FUi) '>=2 Single.Story 1.SP active cycles (including this AQH)': which cycles count? Today the one shared reader (rts030.sp1_active_non_egva) counts charts in SP1_AC that are not eGVA charts strictly before t, plus the AQH chart when it is not an eGVA chart. A cycle on an eGVA chart does not count, and an ended cycle does not count.
  - A: keep today: active SP1_AC cycles, non-eGVA charts only, plus the AQH chart (no change)
  - B: hand-off reading: active SP1_AC cycles on ANY chart (eGVA charts too), plus the AQH chart. Lucid has no non-eGVA qualifier here; that qualifier belongs to {6c} VLXFh5PQE3Sw
  - C: every 1.SP cycle start of the day, ended ones too (the deleted rt_scan copy)
- **Recommendation:** B, recorded as a new AMB constant in config/thresholds_rt.py. Note that _np1_6c ({6c}) must keep the non-eGVA count, so the helper would need a flag rather than a plain change.
- **Impact:** Latent. RTS-030 had an eGVA holder in only 4 AQH evaluations in September, and none of them had a #1-preMCE marker (see D-2), so the count was never compared. No September row changes under A or B. Files: aqset_story/processors/rts030.py (+ an AMB constant), tests/test_rt_counters_wave2b_20261120.py (the case cycles=('aeth','fxeth') would flip under B).
- Raised by: C S5 C-F5/C-F6/C-Q8

### D-6 - ANSWERED 2026-11-21 (see "Answered by the user")
- **Question:** What colour does a plain cMCE get when its B route type is neither blue nor pink? feed/derive_egva._family_event gives it None. Since C-F6, gather_counters raises CounterInvariantError for such a 0.SP MCE instead of counting it in sp0 but in no colour pair (before, 'no pink+Blue pair' passed quietly and or*2/or*3/or*9 could not fire).
  - A: keep today: colour None in the feed, and the gate counters stop with CounterInvariantError (data error)
  - B: define a default colour (for example pink) as an AMB constant and stop raising
  - C: leave such an event out of every 0.SP counter (sp0 included) and report it
- **Recommendation:** A, the hand-off recommendation (raise a data error; it should not happen). Also have the CLI catch the error, see OD-cli-counter-error.
- **Impact:** Latent. sp0 == sp0_pink + sp0_blue holds on every gather_counters call in September (month gate byte-identical). Files: aqset_story/feed/derive_egva.py:218 (colour source), aqset_story/processors/rtq_gates.py (_check_sp0_colours).
- Raised by: C S5 C-F5/C-F6/C-Q8

### D-6b (C-F6 failure policy) - CLOSED by the D-6 answer (a plain cMCE is no 0.SP MCE)
- **Question:** A 0.SP MCE with no pink or blue colour (a plain cMCE with an empty B route): should the run stop, warn and continue, or fail only the gates that read the pink+Blue pair? September already has this input (fxeth 2026-09-13 14:07, route None).
  - Hard stop (current), with the CLI catching it for a one-line message
  - Warn, count as sp0_uncoloured, and fail only the gates that read the pair
  - Derive a colour from the previous non-empty route (decides D-6 itself)
- **Recommendation:** Warn and count separately, and let only the gates that read the pair fail, until D-6 is decided. At minimum the CLI must catch CounterInvariantError.
- **Impact:** Today any month or window with this input aborts with a stack trace and no output CSV.
- Raised by: C review

### C-F1 scope
- **Question:** Does 'its own cMCE' (AMB-52 dePrio, r9ZNo0k3vqRp) include the 0.SP Blue / pink MCE and the 1.SP cMCE, and should the SVA zone exit (lockout_zones LOCK-19 / LOCK-21 and also lockout_emptysva:121) and holder_info.cmce_now use the same set?
  - CMCE_FAMILY everywhere (4 kinds)
  - McKind.CMCE only (the hand-off wording)
  - Keep separate definitions per rule, each documented
- **Recommendation:** One shared definition. The operator confirms whether it is the 4 kinds or McKind.CMCE only. lockout_emptysva:121 must be added to the open item.
- **Impact:** No difference in September. In other months a 0.SP-only MC end may dePrio a holder without ending its SVA zone, or the other way round.
- Raised by: C review

### OD-cf1-cmce-family
- **Question:** For C-F1 the hand-off says 'use only McKind.CMCE plus EventKind.CMCE'. I implemented the cMCE family instead: McKind.CMCE, SP0_BLUE, SP0_PINK, SP1_CMCE (all MC ends; a '1.SP cMCE' and a '0.SP Blue/pink MCE' are the chart's cMCE), plus EventKind.CMCE. Keep the family, or narrow it to McKind.CMCE only?
  - A: keep the cMCE family (as now)
  - B: narrow to McKind.CMCE + EventKind.CMCE exactly as the hand-off text says
- **Recommendation:** A. AMB-52 is 'dePrio at its own cMCE', and the 0.SP / 1.SP kinds are MC ends of the same chart. In the engine feed every MC end also emits EventKind.CMCE (feed/derive.py _mc_set_events), so A and B give the same output on real data. A is also right when a test or future feed delivers only the family McEvent.
- **Impact:** 0 rows in September either way (gate byte-identical). File: aqset_story/processors/status.py (CMCE_FAMILY). Tests: tests/test_wave2b_latent_fixes.py::test_cf1_cmce_family_still_ends_holder.
- Raised by: C S5 C-F1..C-F4

### OD-lockout-zone-exit-mce-kinds
- **Question:** lockout_zones.py (LOCK-19 _sva_lockout and LOCK-21 _sva_zone_iso) treats lockout_common.mce_charts(ctx) as the 'SVA zone exit (cMCE)' of a holder. That helper counts every McKind, including the #k-preMCE, #k-postMCE and general-preMCE markers. A marker in the holder's minute would therefore close its Lockout SVA zone, block a LOCK-19 open, and skip the LOCK-21 ISO scan. This is the same defect class as ATSP-F4. Should these zone exits also count only the cMCE family (cMCE, 0.SP Blue/pink MCE, 1.SP cMCE)?
  - A: yes, restrict lockout_zones' exit to the cMCE family (reuse status.CMCE_FAMILY or move it to lockout_common), with a failing test first
  - B: keep today's behaviour (any MCE kind ends the zone) and record it as a decided reading
  - C: change lockout_common.mce_charts itself to the cMCE family, which also affects every other caller
- **Recommendation:** A. The Lucid wording is 'SVA zone ends at cMCE' (SVA-01, J923~r5g6w~j), and a marker is not a cMCE. The fix is small and latent. It belongs to the agent or wave that owns lockout_zones.py, which was outside this package's file list, so I did not touch it.
- **Impact:** Expected 0 September rows (same as ATSP-F4: the September zone exits coincide with a real cMCE). Not verified with the month gate because the file was not edited. Files: aqset_story/processors/lockout_zones.py (lines ~79 and ~106), maybe lockout_common.py, plus a new test.
- Raised by: C S5 C-F1..C-F4

### C-F4 sheet check
- **Question:** When a vGVA xPip hits in the same minute as the cMRE landing of an EZreg holder, the engine now takes Set Prio through FHR-EZreg.x-2 and sets the holder's glossary on the regSVA row. Does the sheet show it like this (landing and take in one minute, verdict on the regSVA row)?
  - Yes, as implemented
  - The take belongs to the SVA lane instead
  - The verdict row target should be the EZreg row
- **Recommendation:** Confirm against a sheet example before relying on it. September has no such minute.
- **Impact:** Changes Set Prio and glossary rows in months where a landing-minute vGVA hit happens.
- Raised by: C review

### C-F5 field
- **Question:** Remove `RtScanResult.nonp1sp_allowed` now that no production code reads it, or keep it (with value None instead of False when there is no #1-preMCE marker)?
  - Remove
  - Keep, documented
- **Recommendation:** Remove it unless WP5 / RTQ-NP1-3 plans a reader.
- **Impact:** Dead state. Its meaning already changed, so tests could hold the wrong semantics.
- Raised by: C review

### OD-cli-counter-error
- **Question:** Should the CLI (aqset_story/__main__.py) catch rtq_gates.CounterInvariantError, as it already does for HardcodeError, and print the message without a stack trace? __main__.py was outside this package's files.
  - A: add CounterInvariantError to the CLI except tuple (clean message, exit code like HardcodeError)
  - B: leave it: a stack trace with the clear message
- **Recommendation:** A: a one-line change plus a CLI test in tests/test_cli.py.
- **Impact:** No output change. Affects only how a run stops on bad 0.SP colour data. File: aqset_story/__main__.py:108.
- Raised by: C S5 C-F5/C-F6/C-Q8


## Single Story engine (B)

### OD-mcmr-ledger
- **Question:** MCMRByKey (the close-MR ledger keyed 'candle|cMC-id') grows for the whole run (1,122 keys for peth in Sept 2026) and every snapshot carries a full copy, even though the repo A runner drops it from the B CSV (DROP set). Should the ledger in snapshot() be limited to the current 17:00-17:00 trading day (or removed from the per-candle snapshot), which changes the snapshot contract?
  - A: keep it as is. Full ledger in every snapshot, now copied cheaply with dict() (B-W6); no contract change
  - B: limit it to the current trading day (reset at the 17:00 day reset). Contract change for any consumer that reads older keys; the CSVs stay byte-identical because the runner drops the column
  - C: remove MCMRByKey from snapshot() and offer an engine accessor (e.g. mcmr_ledger()) for consumers that need it. Contract change for AQSingleOutput and the docs
- **Recommendation:** A for now. After B-W6 the cost is small (the whole 6-pair gate runs in about 2.4 s), and no known consumer reads older keys (the runner drops it; System C reads the CSV). Revisit B or C only if a live or streaming deployment needs bounded memory.
- **Impact:** Changes no CSV row in any option (the runner drops the column). B or C would change new_main_aqsingle/aq/engine/aq_single_engine.py snapshot() and _init_run_state, aq/contract/aq_single_output.py (MCMRByKey field), docs/INTEGRATION-CONTRACT.md and tests/test_p5_mcmr_contract.py. B would also need a day-reset hook in AQSingleEngine.process.
- Raised by: B S10 B-W5..B-W7, B review

### OD-zone3-empty-tppdl
- **Question:** The monolith's cMCE landing bookkeeping differs per zone: Zone12Check counts an MCE even when TpPdLHist is empty and always appends the TpPdL record, while Zone3Check (aqsingle.py:1360-1361) counts AND appends only when a previous MCE exists, so a Zone3 landing on an empty history records nothing. B-W7 kept this quirk inside the shared helpers (is_new_mce(empty_counts=...)). Should Zone3 follow the Zone12 rule (count and record on an empty history)?
  - A: keep the faithful monolith quirk (today's behaviour, R5 legacy is the spec)
  - B: align Zone3 with Zone12 (empty history counts, the TpPdL record is always appended). Output change: MCEPreZone / MCEPostZone / TpPdLHist and anything derived from TpPdLHist (Fpfa GhostFlg / zero-PreZone checks in ao_fpfa_processor)
- **Recommendation:** A. It is monolith behaviour and the oracle parity tests pin it; change it only if Lucid or the sheet shows a missing MCE count after a Zone3 landing.
- **Impact:** Option A: no change. Option B would change new_main_aqsingle/aq/processors/zone3_processor.py (one argument) and could change B_MCEPreZone / B_MCEPostZone and Fpfa-derived columns on Zone3 landing rows. The affected rows are not enumerated because the option was not run; a B gate rerun plus a diff by chart and trading day would be needed before a decision.
- Raised by: B S10 B-W5..B-W7

### OD-bw8-unreachable-branches
- **Question:** B-W8 kept 4 monolith branches that can never run. Should they stay in the port? (1) Zone12 'cek_va2 == "eGvA"' after VA2Validation, in 2 places. VA2Validation branch 4 cannot fire after branches 1-3. (2) FrA branch 5.0 'if check == "MRE2nMR"': cMR-id was just set to c_mr, so the check can only return True, cMCEHit or None. (3) Inside ValidFrAPreCheck, the MRE2nMR 'DomainName != SvAFrAZone' block is unreachable when called from FrA branch 5.1, because 5.1 sets SvAFrAZone just before the call.
  - A: keep them as faithful port (today; docstrings and comments mark them unreachable)
  - B: delete them as dead code, with a comment pointing to the aqsingle.py lines
  - C: keep them, and add a parity test that pins them as unreachable
- **Recommendation:** A (or C). Dropping a faithful-port quirk would make the code diverge structurally from the monolith that the dual oracle compares against. The code is 6 lines and has no cost.
- **Impact:** No output rows change under any option. Files: new_main_aqsingle/aq/processors/zone12_processor.py (_blue_va2_gate, _blue_va2_capture), fra_processor.py (_z0_first_fra, _pre_check_mre2nmr).
- Raised by: B S10 B-W8

### OD-bw8-remaining-long-functions
- **Question:** Four functions outside the B-W8 list are still over 50 lines: AOProcessor.fra_hit (116, ao_processor.py), data_temp (106, aq_single_state.py; a state template, mostly literal), Zone3Processor.check_zone3 (97) and VAProcessor.check_active_mr_mc (59). Should they get the same treatment, and when?
  - A: add a package B-W8b (fra_hit and check_zone3 as rule tables, check_active_mr_mc as a predicate table; data_temp exempt as a literal template) before B-W9
  - B: fold them into B-W9 (typed sub-states), which touches the same processors
  - C: leave them; 50 lines applies only to new code
- **Recommendation:** A. The differential fuzz harness and the frozen-copy method from B-W8 apply directly (fra_hit and check_zone3 have the same shape as fpfa_hit and check_zone6). Exempt data_temp explicitly, because it is the P0 parity template.
- **Impact:** No row changes expected; the same 6-CSV gate applies. Files: new_main_aqsingle/aq/processors/ao_processor.py, zone3_processor.py, va_processor.py.
- Raised by: B S10 B-W8

### OD-S10-regression-guard
- **Question:** The B-W8 behaviour proof (frozen bw8old copy, fuzzers, engine replay) lives only in a /private/tmp scratchpad. Should it be committed as characterization fixtures, kept out of the repo, or replaced by giving CI the oracle siblings?
  - Commit seeded fuzz vectors + expected outputs as JSON fixtures
  - Commit a replay-digest test that skips without repo A
  - Provision reference_main_crypto + main_aqsingle in CI
  - Accept: the PROD CSV gate is enough
- **Recommendation:** Commit seeded fuzz fixtures (they need no siblings), plus the replay-digest test as a second guard
- **Impact:** Without it, standalone coverage of the rewritten FrA / Fpfa code is 33% and future edits are unguarded outside the PROD Sept data
- Raised by: B review

### OD-S10-run-api
- **Question:** `AQSingleEngine.run(steps)` and `EngineStep` are new public API with no caller. Should repo A's gen_full_columns_csv.py switch to them (a cross-repo change, pushed together with A per KP-34), or should they stay unused or be removed?
  - Wire into repo A runner
  - Keep as library API, document unused
  - Remove (YAGNI)
- **Recommendation:** Keep it, and note that it is unused until repo A is refactored. Do not change the A runner in this track.
- **Impact:** Dead public surface vs. an extra cross-repo change
- Raised by: B review

### OD-S10-zone3-split
- **Question:** `check_zone3` (97 lines) is the last over-50 function in a file this run touched. Split it now into a rule table like Zone6 / Zone12, or defer it to S11 with an explicit allowlist entry?
  - Split now
  - Defer with allowlist in test_bw8_split.py
- **Recommendation:** Defer it with an allowlist entry, because there is no oracle on this machine to prove the split
- **Impact:** Consistency of the 50-line rule
- Raised by: B review


## System A faithful-port quirks (A) - reference bugs kept for parity

### D-11 - ANSWERED 2026-11-20: drop it
- **Question:** Drop the faithful-port isDone reference bug in System A? This covers the lambda in domain/track.py:308-309, its duplicates in domain/constants.py:214, 391, 479 and 487, and the test that asserts the TypeError (tests/unit/test_track.py:457-470). Then make Track a frozen NamedTuple/dataclass with a CrossCounters dataclass (A-W3).
  - Drop it: delete the dead lambda and the TypeError test, then do the Track/CrossCounters refactor behind the byte-identical gate
  - Keep it as a documented faithful-port quirk and only do the Track/CrossCounters refactor
  - Leave A-W3 as it is for now
- **Recommendation:** Drop it (as the hand-off recommends). The path is dead, so no output row should change; Gate A and Gate B would prove it.
- **Impact:** No rows expected (dead path). Files: domain/track.py, domain/constants.py, tests/unit/test_track.py. This is the only blocker for A-W3.
- Raised by: A S12 A-W1/A-W2/A-W5, A-W4 domain core

### OD-route-none-returns
- **Question:** Some route functions fall through to None (or return None explicitly), yet their callers index the result with no guard. This covers c4_buy.magnetic_route, cap_route.PrepCap, f02_f03.F02RRTrack / F03HITTrack / F03STPTrack / F03, mag_route.F03 / Magroute / MagCrossDef. It also covers Magroute's `magroute` parameter, which is None at some live calls (D-013). Their honest return type is `RefData | None`, and declaring it surfaces ~100 latent index / operator / arg-type errors in tracker_loop and the routes. How should these be typed?
  - A: Keep as today (parameters typed, return left unannotated; 9 no-untyped-def remain)
  - B: Raise an explicit error (e.g. RouteFallThrough with pair/candle context) on the fall-through path, so the return becomes RefData. The crash path stays a crash, but with a different exception type and place
  - C: Declare RefData | None and add caller guards. This changes behaviour on paths that crash today
- **Recommendation:** B, done function by function in the A-W9 split after the A-W8 characterisation tests (D-013 sites). It keeps parity on every path that does not crash and makes the strict type honest.
- **Impact:** No rows change on the Sept data (the fall-through paths do not fire there; the gates are byte-identical). Files: domain/routes/c4_buy.py, cap_route.py, f02_f03.py, mag_route.py, plus the callers in domain/tracker_loop.py. Clears 9 mypy errors.
- Raised by: A-W4 routes/aq/infra

### OD-fo2-rrf02-callarg
- **Question:** f02_f03.F02RRTrack (n2ndC range, the tFinal / CROSS in sC branch) builds `FO2_DATA('RRF02-F02', ...)` with 9 positional arguments; Short_MdH is missing. That raises TypeError if the branch is reached, and 'RRF02-F02' also matches no FO2_DATA branch (reference bug, atlas routes_variables.md). Should the call be fixed?
  - A: Keep the reference bug (today; 1 call-arg error remains)
  - B: Pass data['RR_MdH']['nnMdH'] as Short_MdH and add an 'RRF02-F02' branch to FO2_DATA (new behaviour on a path that crashes today)
  - C: Remove the dead construction
- **Recommendation:** A until someone shows the branch is reachable on real data. If it is reachable, B, with the Lucid reading confirmed by the user.
- **Impact:** No row changes on the Sept data (gates identical). File: domain/routes/f02_f03.py:214 and variables.FO2_DATA. Clears 1 mypy error.
- Raised by: A-W4 routes/aq/infra

### OD-fo2-my-dict
- **Question:** FO2_DATA.set_R_key / set_Final_TPFake / set_RR_fn write to self.my_dict, which is never assigned; nothing calls them (atlas routes_variables.md 'Dead mutation methods'). Should they be fixed or removed?
  - A: Keep verbatim (today; 3 attr-defined errors remain)
  - B: Delete the three dead methods
  - C: Point them at self.F02_data
- **Recommendation:** B: they have no caller and C would invent behaviour.
- **Impact:** No output change. File: domain/routes/variables.py. Clears 3 mypy errors.
- Raised by: A-W4 routes/aq/infra

### OD-qualifyC2-none
- **Question:** sling.qualifyC2 compares with None when C3MdL is None, which raises TypeError (the test pins this as reference behaviour). Nothing in the engine calls it. Can I annotate it, or remove it?
  - A: Keep unannotated (today; 1 no-untyped-def + 1 no-any-return remain)
  - B: Delete the unused function and its reference-equivalence tests
  - C: Annotate C3MdL/C4MdL as float (drops the None default, which is an API change)
- **Recommendation:** A for now. B in the A-W9 split if the user agrees that unused faithful-port helpers may go.
- **Impact:** No output change. File: domain/routes/sling.py:69. Clears 2 mypy errors.
- Raised by: A-W4 routes/aq/infra

### OD-prepostrange-none
- **Question:** aq_pass.PrePostRange can, as typed, return (None, None). At runtime its three string windows (C 17:00-N 01:00, P 17:00-C 01:00, C 01:00-C 17:00) cover every minute, but mypy cannot see that, so SingleStory cannot take list[datetime]. Should the impossible fall-through raise?
  - A: Keep (today; SingleStory left unannotated, 1 error)
  - B: Raise ValueError with candle context when no window matches. The path is unreachable, so output is the same
  - C: Return non-Optional by restructuring the if/elif chain into if/elif/else (reorders reference logic)
- **Recommendation:** B: unreachable by construction, keeps the reference order, and makes the types honest.
- **Impact:** No rows change. File: aq/aq_pass.py (PrePostRange, SingleStory). Clears 1 mypy error.
- Raised by: A-W4 routes/aq/infra

### OD-cross-file-ripple
- **Question:** Two typings wait on choices outside my files. (1) c3_buy.TPRoute always returns a TrackEnum, but tracker_loop first sets its local TP_ROUTE to "", so `-> TrackEnum` would add an assignment error in tracker_loop. (2) c4_buy.delay (`TrackEnum | None`) needs a 7th `return None`, which grows the ruff PLR0911 debt. Can the tracker_loop owner annotate TP_ROUTE, and may delay take a single-exit form?
  - A: Keep both returns unannotated (today, 2 errors)
  - B: tracker_loop owner declares `TP_ROUTE: str | TrackEnum`, then TPRoute gets `-> TrackEnum`; delay waits for A-W9
  - C: Allow one more PLR0911 entry for delay (ratchet update by the operator)
- **Recommendation:** B for TPRoute now (annotation only). Leave delay for the A-W9 split.
- **Impact:** No output change. Files: domain/routes/c3_buy.py, c4_buy.py, domain/tracker_loop.py:152. Clears 2 mypy errors.
- Raised by: A-W4 routes/aq/infra

### OD-aqlogic-cross-guard
- **Question:** In aq/emission (and the same guard in tracker_loop:860), the reference guard `datacross in (fC, sC) or datacross != False` tests a cross VALUE against the two TUPLES, so the first half never matches; strict_equality flags it. I kept it through a typed module tuple _FC_SC. Should the dead half be dropped?
  - A: Keep the verbatim guard (today, via _FC_SC)
  - B: Drop `datacross in (fC, sC)`. Output is the same (pinned by test_aw4_route_typing)
  - C: 'Fix' it to `datacross in fC + sC` (behaviour change: CROSS 0.1/1/-0.1/-1 would always pass)
- **Recommendation:** A until the A-W9 cleanup, then B. Never C without a Lucid reading.
- **Impact:** A/B: no rows change. C would change AQlogic row emission on every cross candle in all 6 charts. Files: aq/emission.py; tracker_loop.py:860 (other package).
- Raised by: A-W4 routes/aq/infra

### OD-lowest-highest-dict-arm
- **Question:** c4_buy.Lowest / Highest / Lowest_Newest_nantirollback each have an `isinstance(data, dict)` arm that ends in round(dict, 5), which raises TypeError, so the arm can never succeed. I typed `data` as float, which makes mypy treat that arm as unreachable. Should the dead dict arm be removed?
  - A: Keep (today, typed float)
  - B: Remove the dict arm (same output; a dict argument would raise TypeError earlier, at the comparison)
- **Recommendation:** A now, B in the A-W9 split.
- **Impact:** No output change. File: domain/routes/c4_buy.py.
- Raised by: A-W4 routes/aq/infra

### OD-open-int-track
- **Question:** OrderBook.open() returns a Track only when the route is 'TP_1x+' or when type(tp) is domain.track.TrackEnum; otherwise it returns the int order id. The tracker loop passes TrackEnums from domain/constants.py, which is a separate copy of the same class, so open() returns an int and the loop appends that int to the tracker. Two cases: (1) route 'TP_2x+' with CB_TP_2XP (tracker_loop magroute branch); (2) the CAP_SHORT_TP and j.data['tp'] opens, which pass the data dict in the route position and would hit KeyError 'AQ' first. An int in the tracker crashes on its next attribute read. Should the two copies of the TrackEnum/Track classes be merged, or the open() calls fixed?
  - Keep (current): appended unchanged through tracker_loop._opened_track(), with a cast that does nothing at runtime
  - Make domain/constants.py re-export the classes from domain/track.py (one class each), then re-run gates A and B and name every changed row
  - Fix the call sites: pass data= as a keyword and always build a Track for TP_2x+, then re-run the gates
- **Recommendation:** Keep it for now and handle it in A-W3/A-W9 behind the byte-identical gate. Merging the classes changes which open() branch fires, so measure first. Both gates are identical today, which means none of these paths runs in Sept 2026.
- **Impact:** No Sept rows today: gates A and B are identical, so the TP_2x+ and CAP_SHORT_TP open paths never run. A future TP_2x+ entry would crash the tracker loop. Files: domain/order_book.py, domain/tracker_loop.py, domain/constants.py, domain/track.py
- Raised by: A-W4 domain core

### OD-trackobj
- **Question:** In the F02 'magentry' branch of tracker_loop (reference line ~2050ff), the reference reads `TrackObj.id`, but no TrackObj exists there. The NameError is kept through _reference_undefined_name('TrackObj'). Should it read `j.id`, which is probably what was meant (in f02_f03, TrackObj is the current track)?
  - Keep the NameError (current, faithful)
  - Use j.id (probable intent), then re-run gates A and B
  - Remove the TP_1x+ append in that branch
- **Recommendation:** Keep it until a Lucid/sheet case shows a magentry from F02RRTrack. Then use j.id and record the rows that change.
- **Impact:** 0 rows in Sept (gates identical, so the branch never runs). File: domain/tracker_loop.py
- Raised by: A-W4 domain core

### OD-tp-all
- **Question:** OrderBook.TP_All (reference dummy.py:124) calls close(index, id, c) without the required AQ argument, so it raises TypeError as soon as an order reaches its TP. Nothing in the engine calls TP_All. Keep it, fix it, or delete it?
  - Keep (current): called through an untyped Callable, pinned by test_typing_pins.py
  - Pass AQ=False (note that close() with GTA=None would then fail on GTA['single'])
  - Delete TP_All as dead code
- **Recommendation:** Delete it in the A-W9 cleanup, since nothing calls it.
- **Impact:** 0 rows. File: domain/order_book.py
- Raised by: A-W4 domain core

### OD-tppdl-items
- **Question:** In tracker_loop's MaxCap cleanup (`if len(j.data['TpPdL']) != 1`), the reference loops `key_data.items()`, but key_data is the string 'TpPdL', so this raises AttributeError whenever a track holds more than one TpPdL entry. The intent was probably j.data['TpPdL'].items(). Keep or fix?
  - Keep the AttributeError (current, faithful; a no-op cast for mypy)
  - Use j.data['TpPdL'].items() and re-run gates A and B
- **Recommendation:** Keep it; it never fires in Sept (gates identical). Fix it only together with a sheet case that has more than one TpPdL entry at MaxCap.
- **Impact:** 0 rows in Sept. File: domain/tracker_loop.py
- Raised by: A-W4 domain core

### OD-track-id
- **Question:** Track.id holds str tracker ids, the int order counter (OrderBook.open) and a float in constants.bpr(). It is typed Any so that the route code doing `.id.split(':')` (about 36 sites in the other agent's files) still type-checks. Should the id be made one type?
  - Keep Any (current, documented)
  - Type it str | int | float and narrow it at every route call site
  - Make it always a str in the frozen Track of A-W3 (format the int and float ids as strings)
- **Recommendation:** Do the third option in A-W3, after checking that no output column carries an int or float id. This is a contract check on MC_id.
- **Impact:** Typing only today. A-W3 might touch MC_id formatting, so it needs a gate check. Files: domain/constants.py, domain/track.py, domain/routes/*
- Raised by: A-W4 domain core

### OD-candle-point
- **Question:** The hand-off asks for a Candle TypedDict for `point`. The existing candle.Candle covers only the raw candle keys; the engine point also carries i, macd, signal, bidaskdata, pdh/pdl/mdh/mdl and more. The domain core types the point as candle.EnginePoint = dict[str, Any], and the routes (part b) read it as a Mapping. Should Candle be extended to the full engine-point shape and made the point type everywhere?
  - Keep EnginePoint = dict[str, Any] (current)
  - Extend Candle (total=False) with every engine key and type the point as Candle in domain and routes
  - Use a frozen dataclass per candle at the A-W10 run(candles: Iterable[Candle]) boundary
- **Recommendation:** Do it in A-W10, together with run(candles: Iterable[Candle]): extend Candle with the engine keys, then switch EnginePoint to it in one pass over domain, routes and aq so the two typing packages never disagree.
- **Impact:** Typing only, 0 rows. Files: domain/candle.py, every module that takes point
- Raised by: A-W4 domain core


## Error handling policy (A pipeline)

### OD-b-error-rows
- **Question:** When the B engine raises on a row, gen_full_columns_csv.py (the canonical B output generator) still writes the row with blank B columns and the error class in B_error, and only prints a count. Should the canonical replay instead fail (non-zero exit, no CSV written) when any row has a B error, as replay_A_into_B.py now does?
  - Keep the B_error contract: the row is kept and the traceback now goes to stderr (today's behaviour, kept)
  - Fail the run when the B error count is above 0, with an --allow-b-errors flag for diagnosis
  - Keep writing the CSV but exit 1 when the count is above 0
- **Recommendation:** Option 3 (write, then exit 1 when errors > 0). The file stays readable for diagnosis, and refresh_sept45_check.sh and other callers notice the failure. Today Sept 2026 has 0 B errors on all 6 pairs, so no current output changes.
- **Impact:** No rows today (0 B errors across the 6 Sept pairs: aeth 1857, abtc 1700, peth 2262, pbtc 1922, fxeth 1819, fxbtc 1714 rows). File: pipeline/sept_runners/gen_full_columns_csv.py. B_error is an output column of rows_sept_nmc_newaq_full_B.
- Raised by: A S12 A-W1/A-W2/A-W5, A review

### OD-dispatch-fail-default
- **Question:** Should Dispatcher.dispatch() fail the run by default (call raise_on_failures itself), or stay opt-in? Today nothing calls raise_on_failures.
  - Opt-in (current, no caller)
  - dispatch(raise_on_failure=True) default
  - Wire raise_on_failures into each caller
- **Recommendation:** Add a raise_on_failure flag that defaults to True
- **Impact:** Whether a failed pair can still be lost silently by a caller
- Raised by: A review

### OD-pg-exit-on-exception
- **Question:** PostgresRowSink.__exit__ flushes even when the `with` body raised, so a crashed run writes its partial rows to the DB (and, with rows now kept, a failed flush in __exit__ skips disconnect()). Keep this?
  - Keep (flush partial rows)
  - Skip the flush when exc_type is set; always disconnect in finally
- **Recommendation:** Always disconnect in a finally block; the operator decides whether partial rows should reach the DB
- **Impact:** Partial DB writes and a leaked connection on a crash
- Raised by: A review

### OD-harness-broad-excepts
- **Question:** harness/ has 12 more broad `except Exception` sites. Four are strftime cell helpers (gen_ref_dashboard_csv.py:65, probe_dual_sink.py:57, gen_sysAonly_ref_csv.py:51, probe_ref_may.py:109); the rest are deepcopy/crash-capture probes (probe_emission.py:101/104/341, probe_ref_may.py:89, trace_abtc_crash.py:41/52/68/95, probe_aq_state.py:129). gen_new_dashboard_csv.py does not configure logging. CONTRIBUTING.md says harness/ is 'written by lead author only'. May agents edit harness/ for A-W1/A-W2?
  - Yes: narrow the four strftime helpers like CsvRowSink.cell and add configure_cli_logging() to gen_new_dashboard_csv.py; keep the crash-capture probes, since recording the reference crash is their purpose
  - No: harness/ stays lead-author-only; keep it out of A-W1/A-W2
  - Delete or retire the probes that need the absent reference_main_crypto2
- **Recommendation:** Option 1. The strftime helpers have no output effect, and the crash-capture probes stay as they are.
- **Impact:** No engine rows. Files under harness/ only (BLE001 ruff debt in those files would shrink).
- Raised by: A S12 A-W1/A-W2/A-W5

### OD-snap-b-state-errors
- **Question:** pipeline/sept_runners/snap_b_state.py catches every B exception, stores repr(ex) in ERR and prints 'ERRS n' plus the first 3, with no traceback and exit 0. Leave it as a diagnostic, or log the tracebacks and exit non-zero when n > 0?
  - Leave it (diagnostic tool; capturing errors is its purpose)
  - Add logger.exception per error and exit 1 when ERRS > 0
- **Recommendation:** Leave it. Its JSON snapshot is a debugging aid, not a pipeline output.
- **Impact:** None on rows. File: pipeline/sept_runners/snap_b_state.py.
- Raised by: A S12 A-W1/A-W2/A-W5

### OD-harness-snap-broad-catch
- **Question:** snap_b_state.py and the harness/ probes keep broad `except Exception` (listed as 'open decision' in PROGRESS but not in a decision list). Convert them or leave them as diagnostics?
  - Leave as diagnostics
  - Convert to log + count + fail
- **Recommendation:** Leave as diagnostics, but log tracebacks via logging_setup
- **Impact:** A10 audit completeness
- Raised by: A review



### OD-S13-a-w8-findings
- **Question:** The A-W8 characterisation tests pinned five behaviours of System A that look like latent bugs (faithful ports of `reference_main_crypto2`, none reached in the Sept-2026 data except where noted). Fix any of them, or keep them as the reference does?
  1. D-013 guards at the n1stC / 2xn1stC / 4xn2ndC / 5xn2ndC sites of `Magroute` cover only the assignment; the next line dereferences `magroute` again, so a None magroute still raises `TypeError` (only the D-015 2xn2ndC / 3xn2ndC sites run through).
  2. `OrderBook.open` raises `KeyError('AQ')` at the BUY-done, CAP_SHORT and VALID_BBS opens of `tracker_loop` (empty `data`).
  3. `OrderBook.close` raises `TypeError` for a live order without GTA (C3 TP-route close, BBB exits in `transition`).
  4. The C4 delay BBB-true branch queues the track twice, so the cleanup's second `tracker.remove` raises `ValueError`.
  5. Two dead branches in `run_aq_pass` (L281 shadowed by L276, L322-L323 by L309).
  - A: keep (reference is the spec, R5; the tests pin today's behaviour) - B: fix with a parity-gated change per item in the A-W9 split - C: fix 1 only (guard the second dereference)
- **Recommendation:** A until the A-W9 split, then B per item with a GATE A diff; none of them fires on the Sept rows (GATE A identical).
- **Impact:** Option A: no change. B / C: rows change only where the guarded branch is reached on other data (May / June 2025 npy, not in this repo).
- Raised by: A S13 A-W8

### OD-S13-snapshot-iteration
- **Question:** The audit (A9) proposed iterating a snapshot in `tracker_loop`. Measured 2026-11-21: it changes 5 of 6 Sept pairs because tracks appended / inserted during a candle are visited later in the same candle. Confirm the live iteration stays (answered by the data; recorded for the audit trail)?
  - A: keep live iteration (done, `live_tracks`) - B: snapshot + a deliberate output change (needs the Lucid / sheet owner)
- **Recommendation:** A. **Impact:** B changes A rows and everything downstream (B, C, VM).
- Raised by: A S13 A-W6


### OD-S14-a-w9-leftovers
- **Question:** A-W9 split the five target functions structurally and left every behaviour-changing item of the earlier operator decisions untouched (OD-route-none-returns, OD-fo2-rrf02-callarg, OD-fo2-my-dict, OD-qualifyC2-none, OD-prepostrange-none, OD-cross-file-ripple, OD-aqlogic-cross-guard, OD-lowest-highest-dict-arm, OD-open-int-track, plus OD-S13-a-w8-findings). Their recommendations said "B in the A-W9 split"; they change exception types or places on paths that crash today, so they were NOT applied without your answer. Also: 12 handler functions are still over 100 lines (largest `run_magroute_main` 249, `run_hitfn_f03` 162, `_capbuy_arm_n2ndc` 158); `mag_route.py` is 856 lines (policy 800).
  - A: leave as is (structure done, behaviour pinned by tests)
  - B: apply the listed items one by one in A-W10 behind GATE A (each with a named decision from you)
  - C: split the long handlers further by sub-branch in A-W10 (pure moves, same net)
- **Recommendation:** C now (no behaviour change), B per item only with your explicit answer; none of the B items fires on the Sept rows.
- **Impact:** C: no row change. B: no Sept row changes either, but other data (May / June 2025 npy, not in this repo) may reach those branches.
- Raised by: A S14 A-W9
