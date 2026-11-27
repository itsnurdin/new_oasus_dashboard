# MASTER PROMPT — FIX-5 (next session)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> Copy everything between the BEGIN/END markers into a new Claude Code session
> started from `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev`.

---

============================ BEGIN PROMPT ============================

You are continuing the OASUS trading-system refactor. This session's single
goal is **FIX-5**: make the aeth May 6 C5 magnetic-route cycle advance MP
0→3 and reach **MCEND at 18:31:00** instead of stalling — so the detection
becomes ONE MC_id per cycle (the user's invariant).

## 0. MANDATORY READS (in order, before any code)
1. `CLAUDE.md` (root) — non-negotiable rules (esp. R3: never edit
   `reference_main_crypto` monoliths; R5: legacy IS the spec; commit allowed,
   no co-author).
2. `docs/ECC/PROGRESS.md` — top entry (Session 86) = current state.
3. `docs/ECC/CYCLE-ENGINE-TIMING-AUDIT.md` — §FIX-5 has the full spec +
   production line references. READ THIS CAREFULLY.
4. `docs/CODE-PATH-SCHEME.md` — the `code_path` dashboard column scheme.
5. `main_crypto/CLAUDE.md` + `main_aqsingle/CLAUDE.md` — package rules.

## 1. GROUND-TRUTH (user-provided — this is the acceptance target)
aeth, 2025-05-06, the correct cycle is:
- **ONE MC_id** (no twins)
- **TpPdLnum = C5**
- **TpPdLtime (start) = 2025-05-06 09:58:00**
- runs continuously to **MCEND at 2025-05-06 18:31:00**

## 2. CONFIRMED ROOT CAUSE (already diagnosed — do NOT re-investigate from scratch)
- Track with TpPdLtime=09:58 (a C5 MISC_MAGROUTE_MAIN) runs correctly
  10:27→15:32, then at **15:32** hits cross `6xn2ndC` and emits
  `unimplemented_route:6xn2ndC` (from `route_engine.py:220`) → STALLS.
- `_run_magroute_main` (`main_crypto/cycles/processors/tracker_processor.py`)
  implements mag_cross_type branches `n1stC`…`5xn1stC` (lines ~2105-2408) but
  has **NO `6xn2ndC` / `6xn2ndC-r` / `6xn1stC-r` branch**.
- Deeper: **MP stays 0 (MR=1) the entire cycle** — the magnetic-route
  MP-progression (0→1→2→3) is not ported. Our refactor only does `MP += 1` in
  the `5xn1stC` branch on `RR-51PR*` routes; the C5 cycle's actual routes
  (RMS / TPMagBuy / MagBuy / wait / to F02RMS) never advance MP.
- MCEND fires when `MP == 3` (production `__init__.py` MAGROUTE_MAIN handler,
  ~line 3635 "HIT FINAL MCE").

## 3. PRODUCTION SPEC REFERENCES (read-only — reference_main_crypto)
- `modules/cycles/__init__.py:883-925` — `MagCrossDef()` (Nx codes incl 6x).
- `modules/cycles/__init__.py:3624-3787` — MAGROUTE_MAIN main loop +
  `Magroute()` call + MCEND (`if j.data['MP']==3`).
- `modules/cycles/misc/variables.py:282,307,317,408,529` — MP-progression
  (`data['MP'] += 1 if data['AddMaxcap1']`, `data['MP'] = 3`) inside the
  MAGROUTE_DATA variants — THIS is the MP logic to port.

## 4. THE FIX (TDD-first)
1. **RED test** in `main_aqsingle/tests/test_b32_magroute_mp_progression.py`:
   assert a MISC_MAGROUTE_MAIN cycle advances MP 0→1→2→3 across its Nx stages
   and yields an MCEND emission; and a 6xn2ndC cross does NOT produce
   `unimplemented_route`. Confirm RED.
2. **Implement**: (a) port the `AddMaxcap1`-driven MP-increment logic from
   `variables.py` into the refactor's MAGROUTE_DATA builders /
   `_run_magroute_main` Nx branches; (b) add `6xn2ndC-r`, `6xn2ndC`,
   `6xn1stC-r` branches to `_run_magroute_main` mirroring the 5x branches +
   production Magroute; (c) implement the 6x route in
   `main_crypto/cycles/strategies/route_engine.py` (replace the
   `unimplemented_route` fallthrough for these). Put behind a feature flag in
   tracker_processor.py (e.g. `_MAGROUTE_MP_PROGRESSION_ENABLED`) for rollback.
3. **GREEN**: tests pass.

## 5. VALIDATION GATES (ALL must hold before claiming done)
- Layer 1: `python -m pytest main_aqsingle/tests/ -q` ≥ 795 pass, 0 fail.
- System A parity: `python main_crypto/tests/harness/diff_engine.py aeth` =
  **100% PASS** (MUST NOT regress — this is the guard against breaking core
  cycle logic). Also run abtc/peth/pbtc/fxeth/fxbtc if time permits.
- Behavioural (the goal): rerun aeth, then verify in
  `pipeline_runs/may_2025_A_to_B/rows/aeth_may2025_rows.csv` that the C5 cycle
  (TpPdLtime 09:58) emits continuously to an **MCEND at 18:31:00** with ONE
  MC_id, and the spurious TpPdL=1 twins at 17:13 are gone.

## 6. WORKFLOW (standing user rules — saved in memory)
- After EVERY fix that changes pipeline output, run the full refresh:
  1. `python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --silent`
     (all 6 pairs; focus log inspection on May 6-7).
  2. `python pipeline_runs/may_2025_A_to_B/export_aq_detection.py`
  3. `cd pipeline_dashboard && docker compose restart backend`
     (REQUIRED — backend caches CSVs in `_AQ_CACHE`; frontend-only restart
     keeps stale data). Verify http://localhost:8801 (HTTP 200) +
     `/api/pair/aeth/aq_detection`.
- TDD always (RED→GREEN). Max 400 lines/file in main_aqsingle.
- NEVER edit `reference_main_crypto/**` (read-only spec).
- Commit per logical fix (no co-author trailer). Update PROGRESS.md +
  CYCLE-ENGINE-TIMING-AUDIT.md at session end; phase report if a phase closes.

## 7. CONTEXT HAZARDS (already learned — avoid re-discovering)
- `status_processor.py` and `capacity_strategies.py` contain DUPLICATE
  class/method definitions; only the FIRST-defined class is live (e.g. live
  C4_CAP creation is `status_processor.py:916`, method at line 885 — the
  line-1665 method is dead). Confirm which is live before editing.
- Track `id` embeds creation time: `uuid:YYYYmm-ddHH-MMSS:`. The CSV `MC_id`
  is `id.split('-',1)[0]` (random per run — IDs change each pipeline run).
- `code_path` column (dashboard) shows the AQ-engine flow per row — use it to
  trace which branches fire.
- main_aqsingle accumulates uncommitted source across sessions; the dashboard
  reflects current on-disk source, not git HEAD.

## 8. WHAT'S ALREADY DONE (do NOT redo)
- FIX-2b (STP_F03 route-dependent terminal — immortal tracks 23→0), committed.
- FIX-3 (init C4_CAP RestartCap=True), committed.
- code_path dashboard column (CP-1/2/3), committed + live.
- FIX-4 closed: the C3+C4 dual-stage C4_CAP is NOT the bug; FIX-5 (this) is.

Start by reading §0 docs, then write the RED test (§4.1). Report the RED
result before implementing.

============================= END PROMPT =============================
