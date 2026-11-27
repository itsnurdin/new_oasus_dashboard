---
name: project_new_main_crypto_python_refactor
description: "new_main_crypto is a Python clean-arch refactor of reference_main_crypto2 (System A), separate from main_crypto/refactor_crypto; phase status + how it's gated"
metadata: 
  node_type: memory
  type: project
  originSessionId: 01ab3ce9-db1f-474b-8a00-c2c7f20bfd5a
---

> Status note 2026-11-12: this note describes the June-2026 refactor phase. Since 2026-10-27 the repo is a pushed
> GitHub repo (`itsnurdin/new_main_crypto`) and the workspace HUB; the "commit/push MANUAL, never commit" line below is
> history (commits are normal, pushes need the user's approval, R1). Current status: `docs/workspace/Progress/02-*`.

`new_main_crypto/` is a **Python clean-architecture refactor of `reference_main_crypto2`** (the SERVER's
production cycle engine, System A), driven by `docs/main_crypto/new_main_crypto/MASTER-PROMPT-REFACTOR.md`.
Distinct from the older `main_crypto`/`refactor_crypto` tracks. Goal: output byte-identical to
`reference_main_crypto2` on June-2026 static data for all 6 pairs, **modulo the uuid `mc_id`**.

- **Path note:** a month-old untracked **Rust** skeleton previously occupied `new_main_crypto/`; it was MOVED to
  `new_main_crypto_rust/` (preserved, not deleted) to free the path (D-010).
- **Commit/push are MANUAL, user-only (G1)** — overrides the workspace auto-push rule for this repo. Never commit.
- **Phase status (2026-06-27): REFACTOR COMPLETE — P0–P11 DONE & gated** (re-scoped per D-011/F-060). P1/P2/P3
  keystone byte-identical /6; P4 substrate; P5 routes; P6 state machine 0-div /6; P7 tracker loop 0-div /6 (hard
  core); P8 emission byte-faithful (input-replay 0-div, 71,821 calls); P9 first-class static path
  (StaticNpyOHLCProvider+EngineRunner+CsvRowSink, OUR indicators, NO monkeypatch/reference) state-gate 0-div /6 +
  determinism; P10 live adapters (Polygon/MT5/Postgres+Dispatcher, lazy-import, parity-neutral); P11 release gate
  — `test_no_excluded_code.py` guard (CAUGHT+removed a dead `GlobalManagerCross` port, L-030), determinism guard,
  no git hooks. **684 unit tests pass; parity ladder (tests/parity/test_phase_gates.py) gates P1/P2/P3/P7/P9 +
  determinism, all 0-div /6.** Release tag held for explicit user instruction.
- **P12 A+B assembler DONE (golden output MATCHED):** ported the System-B inline AQ pass into `new_main_crypto/aq/`
  (aq_pass/aqfn/emission), wired into cycle_engine.step (`aq=True`/`currency`). **score_parity vs golden = 100%/6
  AND full-CSV 0 cell-diff /6** (all rows incl AQlogic, modulo uuid MC_id). F-060 RESOLVED. Suite 741 pass; P9
  state gate still 0-div; determinism clean. The static-June output now byte-matches the SERVER engine. Toggle:
  `aq=False`/`currency=None` = verified System-A-only path; `aq=True` = full golden A+B.
- **FAITHFULNESS CONFIRMED on held-out May 2025 (F-061, 2026-06-28):** ran BOTH reference_main_crypto2 and the
  port on May npy. 6/6 IDENTICAL: aeth+fxeth byte-identical output (0 cell-diff modulo uuid), abtc/fxbtc/peth/pbtc
  crash at the SAME reference lines (Magroute :1287 magroute=None TypeError; F02RRTrack :363/375 RMSCode `[0]`
  IndexError). ⇒ port reproduces reference exactly out-of-sample = 100% faithful. The 4 May crashes are LATENT
  REFERENCE BUGS (June never triggered), not port defects. Tools: harness/probe_ref_may.py;
  gen_new_dashboard_csv.py is now `--month {june|may}`-aware (June→rows_june_new, May→rows_may_new).
- **June dashboard load:** rows_june_new/ V5-symlinked, backend PIPELINE_ROWS_DIR points there, localhost:3000
  shows June output (== golden). May localhost load pending (only aeth+fxeth run on the faithful engine; all-6
  needs parity-safe deviation guards).
- **Follow-on (user's call):** May localhost (2 clean pairs or deviate-for-6); live creds; release tag. Nothing committed (G1).
- **Gating:** `new_main_crypto/harness/` — `score_parity.py` (P9 row gate, MC_id checked structurally not by value,
  D-009), `probe_indicators.py`/`probe_cross_sr.py`/`probe_state_machine.py`/`probe_tracker_loop.py` (phase probes
  vs reference loaded in ISOLATION via exec/importlib — never import the heavy `modules` package). Run with
  `cd <ws> && PYTHONPATH=new_main_crypto python3.10 ...`. Reference probes are OOM/slow → one pair per process.
- **Key finding F-059:** the AQ pass's TPAction filter is a no-op, BUT the AQ pass also CLOSES System-A orders
  (3571/3629) → P7 gate disables the AQ pass via a frame-aware orders.copy() (L-029).
- **MAJOR finding F-060 + D-011 (gate re-scoped, user-approved):** the golden CSVs (from `Transferdata_tablereal`)
  are bootstrapped + upsert-driven ENTIRELY by the EXCLUDED System-B AQlogic emission — a System-A-only engine
  emits 0 rows there (proven by running the reference with the AQ pass disabled). So `score_parity==100% vs
  golden` is STRUCTURALLY IMPOSSIBLE for System-A-only. **The System-A parity gate is re-scoped to per-candle
  STATE equivalence (P7, proven 0-div /6); golden 5-col row parity is DEFERRED to a future A+B assembler.** The
  emission code IS ported + verified faithful via input-replay. Generalizes old-track F-001/F-020/F-026.
  Consequence: localhost:3000 load of System-A-only output is empty/meaningless until A+B integration.
- Knowledge: `docs/main_crypto/new_main_crypto/{PROGRESS,PLAN-REFACTOR,LESSONS-LEARNED,DECISIONS}.md` +
  `docs/main_crypto/new_main_crypto/atlas/*.md` (15-region source atlas) + `docs/deployment/phase-reports/PHASE-P*`.
Related: [[project_system_a_parity_milestone]].
