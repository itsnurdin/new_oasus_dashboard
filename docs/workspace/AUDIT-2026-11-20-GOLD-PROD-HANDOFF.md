# Gold-prod audit 2026-11-20: hand-off for the fix sessions (A / B / C)

> Canonical in the hub `new_main_crypto/docs/workspace/` (mirrored into every repo). Written 2026-11-20 after the audit session
> (9 Sonnet agents: 3 quality auditors, 4 logic hunters, 2 adversarial verifiers).
> Purpose: the next session(s) take this file and **fix, refactor and test** until A, B and C meet the gold production standard defined in
> section 2. The engine output must not change unless a user decision says so.
>
> Session plan: `docs/workspace/ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md`; prompt: `docs/workspace/prompt/PROMPT-GOLD-PROD-FIX-SESSION.md`.
>
> Detail sources (read them; this file is the plan, not a copy):
> - C `docs/reports/code_quality_and_logic_audit_20261120.md`: grades and all 51 quality findings (A1-A19, B-01..B-20, C-01..C-16) with file:line.
> - C `docs/reports/logic_findings_detail_20261120.md`: all 26 logic findings in C (Lucid quote, code quote, September impact, verifier).
> - C `tests/test_logic_audit_20261120.py`: the 3 fixes already made in the audit session.

---

## 0. Ringkasan (Bahasa Indonesia)

| Repo | Nilai | Inti masalah | Prioritas fix |
|---|---|---|---|
| A `new_main_crypto` (System A, cycle engine) | **D+** | god functions (`tracker_loop` 793 baris, `Magroute` 416, `transition` 336), state dict bersarang dimutasi in place, dispatch pakai string, 38% fungsi beranotasi, mypy 26 error, ~89 `print`, 10 `except Exception` yang menelan error, tanpa ruff, mypy maupun CI | tooling dan error handling dulu, lalu pecah god function di balik gate output byte-identical |
| B `new_main_aqsingle` (Single Story) | **C+** | `reset()` tidak lengkap (bug nyata), state `Dict[str, Any]` 3-4 level, 7 flag global modul, monkey-patch saat import, `_process` 205 baris dan `check_zone12` 308 baris, 15 class hanya berisi `@staticmethod`, deepcopy per candle O(n^2), tanpa pyproject dan CI, mypy 20 error | B-01 reset, B-07 RuleConfig dan B-05 monkey-patch dulu, lalu typed state |
| C `new_main_aqset_story-` (Set Story) | **B+** | arsitektur sudah 2026-grade (frozen state, processor pure, driver generator, coverage 98%). Kurang: ruff, mypy dan CI belum ada; mypy 104 error; banyak `Any`; list mutable di dataclass frozen; **7 input feed tidak pernah ditulis** (rule mati, kelas yang sama dengan atSP-1) | tooling + mypy, lalu producer feed satu per satu, masing-masing dengan diff bulan September |

Status saat audit selesai: C September = 897 baris = VM (sst 1167, migration terakhir 065, berikutnya **066**). C tests 3707 passed, coverage 98%.
Semua repo bersih dan sudah di-push. Tiga temuan logic sudah diperbaiki di C `3e74b54` (BTSP-N4, RT-4, ATSP-F1); output September tidak berubah.

**Koreksi atas laporan chat:**
- **A1 (`isDone` lambda):** verifier menurunkan nilainya menjadi PLAUSIBLE dengan severity low-medium. `TypeError` memang terjadi bila dipanggil, tetapi `tests/unit/test_track.py:457-470` sengaja meng-assert `TypeError` itu sebagai port setia dari bug di reference. Di luar test tidak ada kode yang membuat Track `MAX_CAPACITY`, jadi ini dead code laten, bukan crash live.
- **mypy A:** hitungan verifier 26 error di 8 file, bukan 32.

---

## 1. Guard rails for every fix session (non-negotiable)

1. Shared rules R1-R17 (`.claude/rules/non-negotiables.md`):
   - Commits carry no Claude attribution (R1).
   - Never open `.env`, keys or credentials (R4).
   - No destructive operations (R7).
   - Raw A rows and the B output are read-only data (R13). Regenerating into a temp directory and diffing is fine.
   - The VM is read-only except `sst` migrations under the standing approval: backup, dry-run, apply, verify (R16).
   - No absolute paths in docs (R17).
2. Git:
   - Never `git rebase`, `pull --rebase`, `checkout -- <path>`, `reset --hard` or force-push. Use `git pull --ff-only`.
   - Commit and push every repo you touch. Run `/verify` before code commits.
3. **Behaviour gate:** every quality or refactor change must keep the engine output byte-identical.
   - **C:** run the month `2026-08-31 17:00` to `2026-09-30 16:59` before and after, then `cmp` the CSVs. 897 rows; Sept C = VM.
   - **B:** regenerate the B CSVs with repo A `pipeline/sept_runners/gen_full_columns_csv.py --out <tmp>` for all 6 pairs, then `diff -r` against `data_source/rows_sept_nmc_newaq_full_B/`.
     - This is the only real B gate on this Mac: the oracle tests skip (2663 skipped) because `reference_main_crypto` and `main_aqsingle` are absent.
   - **A:** same A->B regeneration plus `pytest tests/` (456 passed / 119 skipped baseline). The phase-gate parity tests need the reference repo; when it is absent, the byte-identical CSV diff is the gate.
4. **Logic changes in C** (feed producers, rule reorder) are allowed to change rows only with:
   - a month diff explained row by row (chart + trading day + time);
   - a user decision recorded as an AMB in C `docs/DECISIONS.md`;
   - the golden tests g1..g5 never weakened without that decision.
   - Lucid is the rule source and the sheet is the examples. The glossary is computed by the engine, never hardcoded.
5. A row change that reaches the VM follows the migration process:
   - `gen_sst_from_c.py compare`, then `replace` (next number 066);
   - dashboard `backend/migrations/README.md` index;
   - hub `DEPLOYMENT-PLAN.md`;
   - sync the mirrors (`python3.10 tools/workspace/sync_workspace_docs.py --apply`).
6. Python 3.10 on this Mac (`python3.10`). The C folder is `new_main_aqset_story-` (with the dash).

---

## 2. Definition of "gold production standard 2026" (the target for all three repos)

| # | Area | Requirement (Python 3.10+) | How it is checked |
|---|---|---|---|
| G1 | Packaging | PEP 621 `pyproject.toml`; installable with `pip install -e .[dev]`; no `sys.path.insert` hacks; pinned dev deps (constraints file or `uv.lock`) | `pip install -e .` in a clean venv |
| G2 | Lint/format | `ruff` (E, F, W, I, B, UP, SIM, C90, N, PL; `max-complexity = 10`; `PLR0915` max statements 50) plus `ruff format`. Legacy debt goes in a shrinking per-file ignore list, never a blanket ignore | `ruff check .` and `ruff format --check .` give 0 |
| G3 | Types | `mypy` with `disallow_untyped_defs`, `warn_return_any`, `no_implicit_optional`. Strict on new and refactored packages; a per-module baseline that only shrinks | `mypy <pkg>` gives 0 errors (or not above the baseline file) |
| G4 | Tests | pytest with `--cov-fail-under` (C 95, B 80, A 80) and branch coverage. Hypothesis property tests on core invariants. A golden-output test (byte-identical month) | CI |
| G5 | CI | GitHub Actions per repo: ruff, mypy and pytest on 3.10 and 3.12; `pip-audit`; the golden diff job where data is available | green badge |
| G6 | Pre-commit | ruff, ruff-format, mypy (changed files), end-of-file, trailing whitespace, a no-BOM check, and detect-secrets | `pre-commit run -a` |
| G7 | Architecture | Pure functions or immutable state (frozen or slots dataclasses, `dataclasses.replace`). Enums instead of magic strings. Dispatch tables or Protocols instead of if-chains. Functions ≤ 50 lines, files ≤ 800 lines. Generators or iterators at the engine boundaries | ruff PLR / C90; review |
| G8 | Config | One frozen typed config object (e.g. `RuleConfig`, `Settings.from_env()`) that is validated at startup. No mutable module-global flags | grep for module-level `*_ENABLED =` mutation |
| G9 | Errors | No bare `except Exception` that swallows. Catch specific exceptions, then `logger.exception` and either re-raise or count and fail the run | `ruff BLE001`, `S110` |
| G10 | Observability | `logging.getLogger(__name__)`, configured once in the CLI; no `print` in library code; structured context (pair, ts, rule) | `ruff T20` |
| G11 | Completeness | Every attribute or fact a rule reads has a writer in the feed (a test fails on a read without a writer). Every Lucid rule id maps to code and a test | C `tests/test_feed_attr_writers.py` (new, see C-L0) |

---

## 3. Work packages (do them in this order; one commit per package; every package ends green)

Legend:
- **Gate:** the check that must pass before the commit.
- **Rows:** whether month output may change. `none` means the output must be byte-identical.

### Wave 0: tooling baseline (all three repos; Rows: none)

| WP | Repo | Task | Acceptance |
|---|---|---|---|
| W0-1 | C | Add `[tool.ruff]`, `[tool.mypy]` and `[tool.coverage.report] fail_under = 95` to `pyproject.toml`, and add ruff and mypy to `dev` extras. Write `mypy-baseline.txt` (104 errors today) and a `tools/check_mypy_baseline.py` that fails if the count grows | `ruff check` 0 (with the debt ignore list); mypy ≤ baseline; tests 3707 pass |
| W0-2 | B | Create `pyproject.toml` (PEP 621, package `new_main_aqsingle`) with the same tool config. Remove the `tests/conftest.py:11` `sys.path.insert`. Add `.gitignore` for `__pycache__`. Fix the unused `Union` in `fra_processor.py:25` | `pip install -e .` works; tests unchanged (177 passed / 2663 skipped) |
| W0-3 | A | Extend `pyproject.toml` with ruff and mypy (baseline of 26 errors), `--cov-fail-under` at the current value, and pin numpy and pytz. Fix the pyflakes hits (`pipeline/sept_runners/compare_all_sept.py:10,22,24`) | 456 passed; B CSVs byte-identical |
| W0-4 | all | `.pre-commit-config.yaml` (G6) and `.github/workflows/ci.yml` (ruff, mypy-baseline, pytest). Data-dependent golden jobs are `workflow_dispatch` only | CI green on push |
| W0-5 | C | Strip the UTF-8 BOMs (e.g. `aqset_story/output/formatter.py`). Add `.editorconfig`. Remove the `py -3.10` launcher text from Mac-run tool docstrings (C-13) | `ast.parse` on every file works |

### Wave 1: C quality (Rows: none)

| WP | Finding | Task | Acceptance |
|---|---|---|---|
| C-Q1 | C-02, C-03 | Fix the mypy errors in batches by file:<br>• `btsp_common` 26<br>• `egva` 11<br>• `derive_egva` 11<br>• `fsp` 9<br>• `interrupt_common` 7<br>• the rest<br>Replace `Mapping[str, Any]` / `Sequence[Any]` with real types, e.g. `Mapping[AqhType, X]`, `Sequence[SetHardcode]`, and `apply_feed_hardcodes(...) -> tuple[ChartRow, ...]`. Type `reducer._normalise` as `Effect -> Effect`. Lower the baseline each commit | mypy 0 on `state/`, `contract/`, `engine/` first, then all; month byte-identical |
| C-Q2 | C-05 | `SetEngine.traces: Optional[list]` inside a frozen dataclass becomes an injected `Callable[[StepTrace], None]` observer, or `iter_traces()`. No mutable list on a frozen object | trace tests pass; month byte-identical |
| C-Q3 | C-04 | `feed/derive.py`: add `__all__`, drop the `# noqa: F401` re-export blocks, and rename the `egva_triggers` field/function clash (line 131) | ruff F401/F811 0 |
| C-Q4 | C-07 | Split `derive.classify_detections` (58 lines) into a table of per-kind classifiers. Split `tools/regen_g5.regenerate` (73 lines) into load, transform and write | no function over 50 lines |
| C-Q5 | C-08 | Add a `Runner(Protocol)` and `ExecMode(Enum)` in place of `Stage.shared_state: bool`, plus a conformance test over `PIPELINE` | test passes |
| C-Q6 | C-16, G11 | **Rule-coverage test:**<br>• parse the rule ids used in `rules=` and the Lucid ids in docstrings;<br>• assert that every `Stage.rules` entry is concrete (no `ATSP-*` wildcard);<br>• assert that every id has at least one test.<br>**Writer test (C-L0):** AST-scan `.attr("x")` / `ctx.attr("x")` reads in `processors/` against the writes in `feed/`, `engine/` and `processors/` (`SetChartAttr`, `_event(..., x=)`, `attrs={...}`). Today's missing writers go into an explicit `KNOWN_UNWRITTEN` allow-list, which must shrink to empty in Wave 2 | test fails on any new read-without-writer |
| C-Q7 | C-09 | Index events per minute (`dict[datetime, tuple[Event, ...]]` or bisect) in `SetState` / `Feed`. Processors read the minute slice. Add a benchmark test (month run time budget) | month byte-identical; month run ≥ 30% faster |
| C-Q8 | C-10 | Extract the shared btSP/atSP mirror logic into a parametrised base plus a per-family table. Add a mirror test (same fixture through both sides) | tests pass; month byte-identical |
| C-Q9 | C-11 | Split `config/thresholds.py` (535 lines) into a `config/` subpackage by area (rt, rtq, btsp, atsp, lockout, egva, amb). Re-export the old names for one release | imports unchanged; tests pass |
| C-Q10 | C-12 | Add logging: INFO per trading day and DEBUG per stage at the engine level (processors stay silent), plus a `--verbose` CLI flag | no `print` |
| C-Q11 | C-06, C-15 | `tools/lucid_extract.py`: catch `json.JSONDecodeError` only, and add annotations. Move `tools/` under `aqset_story.tools` (`python -m`) to drop the `sys.path` hack. Add smoke tests for the tools | tools covered |
| C-Q12 | C-14, C-15 | Hypothesis tests:<br>• reducer purity (same input, same output, input unchanged);<br>• minute monotonicity;<br>• idempotent `begin_minute`.<br>Add a `conftest.py` factory module. Optional: `mutmut` on `state/` | new tests green |

### Wave 2: C logic, never-written feed inputs (atSP-1 class). Rows: **may change**, so each needs a month diff and a user decision

The ids come from `logic_findings_detail_20261120.md`. Do **one producer per commit**. For each one:
1. write the producer in `feed/derive*.py` (or the minute driver);
2. add a feed-level test that builds the input through the real feed, never a hand-set attr;
3. run the month diff;
4. list every changed row as chart + trading day + time with old and new values;
5. compare with the sheet `sept 2026` (live read; strikethrough means the item does not exist);
6. **ask the user** before committing a row change;
7. record the AMB, then follow the migration process (section 1.5).

| WP | Finding | Never-written input | Rules that are dead today | Known candidate rows | Decision needed first |
|---|---|---|---|---|---|
| C-L1 | BTSP-N2 + **BTSP-N3** | detection attrs `va0_valid`, `va0_origin` (`btsp_vgva.py:115,148,192`) | `{vGVA.btSP-3c/3d/4a}`, the VA0 half of `{btSP-8}` / `{btSP-9}` | 7-8 Sep fxbtc 8 Sep 01:07 (6.14) and abtc 01:07 (6.20); 11-12 Sep pbtc 12 Sep 03:17 (5.59); 26-27 Sep aeth 27 Sep 02:55 (5.59); aeth 1 Sep 01:02 (5.23) | **BTSP-N3:** today `{btSP-8}` is tested before `{6}`/`{7}`, but Lucid s0c-eZwWGlw7 lists it last. Is a Blue VA0 vGVA a "Blue vGVA xPip" for `{6}` (fxbtc / abtc 8 Sep 01:07 stay ISO, matching AMB-129 and the sheet) or only `{8}` (KEEP)? Recommendation: Lucid order `{6}` → `{7}` → `{8}`, because it keeps the sheet result |
| C-L2 | BTSP-N1 | ctx attr `btsp_rivals` (`btsp_common.py:267`); 80 `rivals()` calls in September, 0 non-empty | `{vGVA.btSP-1/2}`, `{norm.btsp-2a..3d}`, every "Versus fp / ISO-reg / Safe / Ghost / NV" btSP | not enumerated; build the producer, then diff | the rival kinds per rule from Lucid JzK-n0Ni.V6F, x.OiqMAxA3bH, 0sI_-OLZD-zO and JnI_VJ1gC8aD |
| C-L3 | BTSP-N5 | detection attrs `zero_sprio_time`, `cmc_tppdl_time` (`tiebreak.entrant_of`) | fp / NV / Ghost SIM tie-break ladder (falls back to the AMB-71 chart order) | after C-L2 | none (Lucid Safe.btSP-2 / 2a is explicit) |
| C-L4 | RT-1 | chart attrs `egva_from_invalid_rt_va2_0sp`, `valid_va2_normal_0sp` (`rtq_gates.py:190-191`); the RT validity of a Blue VA2 normal xPip is never stored | `{VoidRTQattempt.PoffPost-1 / 3a}`, `{VoidRTQattempt.nonP1SP-1}` | 4-5 Sep fxbtc and abtc 5 Sep 10:57; pbtc 13 Sep 06:17; abtc 28 Sep 06:59 / 16:40 | where the validity comes from (proposal: the RT Scan result of the VA2 xPip / trigger in the 0.SP range, stored as `rt_valid` on the `RT_NORMAL_XPIP` event) |
| C-L5 | FSP-F2 | detection attr `fra_kind` (`fra.py:140`, `derive.py:295`) | `{FHR-EZreg.2-1 / 3-1}` (vGVA / +AQHunt FrA-xPip), FRA-23 / 25 | September: only 26 Sep 09:22 fxbtc FrA4 (domain 1, unchanged) | none |
| C-L6 | ATSP-F2 | `fraxpip_rescan`, `original_iso`, `replay_sim_fra1hr`, `original_ghost_fpfa`, `rescan_origin`, `ghost_cycle` | `{FrAxPip.atsp-3/4}` ReScan, `{AQH.atSP-2a/3}` | tied to D10 (36 FrA-xPip RT passes without a take, e.g. 25-26 Sep fxbtc 26 Sep 09:22 FrA4-nMR) | D10 release decision |
| C-L7 | FSP-F1, FSP-F4, FSP-F6 | `fpfa` / `fp_route` / `ghost_kind`; `_is_fpfa` substring test can never match `isoregfp` / `safefp` | LOCK-21 `{SVA.1-6/1-7}`, the fp FrA route (fpFSP / fpFHR / fpSVA), Ghost TpPdL auto-dePrio | none in September (fp off, AMB-90; Ghost off, AMB-63) | wire it now or mark it "not implemented" in SPEC (user). FSP-F1 is safe to fix now (treat every ISO_REG_FP / SAFE_FP / GHOST_FP as fpFA): the month stays byte-identical, as verified |
| C-L8 | ATSP-F5 | chart attr `personal_aqh_search` written, never read; `egva.aqh_search_allowance`, `void_personal_aqh_65`, `fra_xpip_allowed`, `rejoin_egva_after_sva_cmce` have no caller | soScnP6P "from Set-eGVA #2 allow all tSP-cC eGVA charts to search +AQH" | none found | Lucid soScnP6P vs lTkakic49aF0 / SIkasRCWYu1p; then wire or delete |
| C-L9 | RT-7 | `markers.marker_counts`, `cmce_1sp_count`, `zero_sp_mce_count`, `rt_slash_count`, `active_1sp_cycles`, `aqhunt_vgva_requirements` have no production caller | two sources of truth for the counters | Rows: none | none: make `gather_counters` the only source, then delete the rest |

**Wave 2 scope update (S4, 2026-11-20).** The writer test (`tests/test_feed_attr_writers.py`, C-Q6) found 79 attributes that the
processors read and nothing writes. 38 map to C-L1..C-L9 above. 41 were not in the audit and need an owner before Wave 2 ends:
the fp / NV atSP chart facts read by `atsp_fp_nv.py` (20 names, proposed C-L7 / C-L6), the `nv_ghost` classification inputs
(`nv_trigger`, `fra_aq`, `tppdl_before_0100`, `has_xpip`, `has_blue_pink_cmce`), `va0_ezreg_fra` / `va0_regsva_off_ezreg` /
`va0_cmce_postzone` (with C-L2), the alternate spellings `zero_sp_hit_ts` / `cmc_tppdl_ts` (C-L3), `xpip_value` (CAP-01),
eGVA / NV status flags and optional flags with defaults. The audit's RT-1 name `valid_va2_normal_0sp` is really
`valid_rt_va2_normal_0sp`. Owners are a user decision (D-13).

### Wave 2b: C logic, clear code fixes (latent; Rows: expected none; verify with the month diff)

| WP | Finding | Fix |
|---|---|---|
| C-F1 | ATSP-F4 | `status._cmce_deprio` uses only `McKind.CMCE` plus `EventKind.CMCE`, not every `McKind` (`lockout_common._MCE_KINDS = tuple(McKind)`). Test: a holder with only a general-preMCE in the minute keeps Set Prio. September: the 11 dePrios all coincide with a real cMCE, so the output is unchanged |
| C-F2 | FSP-F8 | Add `when=_live` (strict-before emptySVA exit) to SVA-05 / SVA-06 in `_D1_COMMON` for the emptySVA phase (`sva_interrupt.py:132-137`). regSVA keeps them without it (-yi0MpD6CrbN) |
| C-F3 | FSP-F5 | At FSP start, emit `SetChartAttr(chart, "colour", None)` when `colour_from_prev_minute` gives None, so the colour of an earlier cycle cannot leak (`fsp.py:55-58, 95-98`) |
| C-F4 | FSP-F3 | `fra.py:152-153` `_vgva_before_landing` always returns True, but the holder is already SVA by stage 11. Report the pre-landing EZ phase when `landing_now` (as is done for cMCE). Test the landing-minute vGVA `{FHR-EZreg.1-2}` |
| C-F5 | RT-3 | One shared RTS-030 helper for `rt_scan.py:299` and `rtq_gates.py:214-218`. Decide what is counted (see D-5). Remove the unused `nonp1sp_allowed` payload field |
| C-F6 | RT-6 | Add `assert sp0 == sp0_pink + sp0_blue` in `gather_counters`, and decide the colour of a cMCE with an unknown route (D-6) |

### Wave 3: B quality (Rows: none; gate = the B CSVs regenerated through A are byte-identical)

| WP | Finding | Task | Acceptance |
|---|---|---|---|
| B-W1 | **B-01 (bug)** | One `_init_run_state()` called by both `__init__` and `reset()`. It also clears `_mcmr_by_key`, `_mcmr`, `_egva_origin`, `_label_zone`, `_single_action_locked`, `_display_gta`, `_display_dom` and the EgvaLockGate state. Bound `_mcmr_by_key` to the current day | Test: run pair X, `reset()`, run pair Y, then compare with a fresh engine on Y; CSVs byte-identical |
| B-W2 | B-07 | `@dataclass(frozen=True) class RuleConfig` holding the 7 flags (`POST_ELEVEN_GATE_ENABLED`, `EGVA_LOCK_ENABLED`, `ONE_SP_AQH_ENABLED`, `VA0_INIT_ENABLED`, `GVA_POST_LABEL_ENABLED`, `LUCID_VA2_RULE`, `BLUE_VGVA_LUCID_RULE`), with presets `PROD` and `ORACLE_PARITY`. Passed via `AQSingleEngine(config=...)`. `conftest.py` uses the preset instead of mutating module globals | no module-level flag mutation left; byte-identical |
| B-W3 | B-05, B-06 | Remove the `AOProcessor.set_lock_id_mrmc = _DeadPorts...` monkey-patch (`ao_processor.py:299-303`). Move `dead_ports.py` to `tests/legacy_oracle/`. Add a ported-and-wired vs intentionally-dropped table to the docs | mypy attr-defined gone |
| B-W4 | B-04, B-13, B-18 | Fix the 20 mypy errors:<br>• `_label_day: Optional[date]`;<br>• Optional timestamps (`aq_single_engine.py:252-266`);<br>• `action_labels.py:165-173`;<br>• int/float in `aq_formula`;<br>• `orders_feed.py:95,119` `int(None)`.<br>Normalise the timestamp to `datetime` at the boundary and compare dates, not strings. Validate the feed rows (typed `Candle` / pydantic or msgspec) | mypy 0 |
| B-W5 | B-12 | Make labels a `tuple[Label, ...]` (StrEnum) and join with `' / '` only in `snapshot()`. Remove the split-and-rejoin round trips and the substring gating (`"ShadowBlue VA1" in parts`) | byte-identical |
| B-W6 | B-09 | `deque` for the open queues. `snapshot()` copies only the output-contract fields (no deepcopy of the whole state per candle). Add `run(rows) -> Iterator[Snapshot]` | byte-identical; time for a month of 6 pairs measured before and after |
| B-W7 | B-16 | One shared `reset_cycle_state(state, keep=...)` instead of the two 52-line copies (`zone12_processor.py:88`, `zone6_processor.py:59`), plus a `record_tppdl()` helper | byte-identical |
| B-W8 | B-03, B-08 | Split `_process` (205 lines) into `_label_phase`, `_ao_path`, `_tp_path` and `_post_dispatch`, which return frozen results. Add a `ZoneHandler(Protocol)` registered per `Cycle(StrEnum)`. Turn `check_zone12` (308), `check_zone02` (140), `check_zone6` (171), `fra_logic` (174) and `fpfa_hit` (170) into ordered rule tables | no function over 50 lines; byte-identical |
| B-W9 | B-02, B-10 | Typed sub-states (`AQCounters`, `EGVAState`, `RouteState` as slots dataclasses) with an `as_legacy_dict()` adapter. Rules return a `StateDelta` that the engine applies in one place. Migrate one processor per commit | byte-identical |
| B-W10 | B-19, B-20 | Rule matrix (cycle x zone x path AO/TP/AC x event) with an explicit handler or a documented no-op per cell. Log a structured warning when the AO path drops orders in an unhandled cycle | matrix test |
| B-W11 | B-15 | Scenario tests per zone, independent of the oracle (table-driven from the sheet). Run the suite under both the `PROD` and `ORACLE_PARITY` presets | coverage ≥ 80% standalone |

### Wave 4: A quality (Rows: none; gate = B CSVs byte-identical + `pytest tests/`)

| WP | Finding | Task |
|---|---|---|
| A-W1 | A10 | Replace the 10 swallowing `except Exception` blocks with specific exceptions plus `logger.exception`; the sinks fail the run on lost rows. Sites: `application/dispatcher.py:200`, `engine_runner.py:85`, `sinks/csv_row_sink.py:33`, `sinks/postgres_row_sink.py:62,225`, `pipeline/tools/replay_A_into_B.py:57,102`, `pipeline/sept_runners/table_postzone_sept45.py:11`, `compare_postzone_sept45.py:34`, `gen_server_sept_csv.py:137` |
| A-W2 | A11 | Replace the ~89 `print` calls with `logging` in library code; configure it once in the CLIs |
| A-W3 | A1, A14 | Decide with the user: drop the reference-bug `isDone` lambda (`domain/track.py:308-309`, duplicates in `domain/constants.py:214,391,479,487`) and the test that asserts the `TypeError` (`tests/unit/test_track.py:457-470`). Then make `Track` a frozen NamedTuple / dataclass with a `CrossCounters` dataclass in place of the 9 positional counters |
| A-W4 | A5 | Fix the 26 mypy errors (`engine_state.py:148-149` `pair` / `platform` attributes, `track.py:374` `__getitem__`). Add a `Candle` TypedDict or dataclass for `point`, plus typed `OrderBook` / `EngineState` |
| A-W5 | A8 | Move the timeskip window (`cycle_state_machine.py:108-109`) to a `FROZEN_WINDOWS` datetime constant in `domain/constants.py`; compare datetimes once per candle |
| A-W6 | A9 | `aq/aq_pass.py:~177-182`: prove whether TPAction mutates mid-loop and hoist `tp_dict` if it does not. `tracker_loop`: iterate a snapshot, collect additions separately |
| A-W7 | A12, A18 | Create `pipeline/_paths.py` (one `ROOT: Path`) and a typed `Settings.from_env()` with fail-fast. Parameterise the `sept45` runners by month and pair; delete dead scripts. Add `[project.scripts]` entry points |
| A-W8 | A4, A16 | Characterisation tests for the D-013 magroute-None sites (`mag_route.py:404, 412, 442, 451, 473, 488`); an end-to-end fixture-day test (engine_runner to CSV sink to golden diff); `coverage --branch` for `tracker_loop`, `transition` and `run_aq_pass` |
| A-W9 | A2, A3, A6, A13 | The big split, one function per commit, each behind the byte-identical gate:<br>• `transition`: `IntEnum` status plus a `{status: handler}` table;<br>• `Magroute`: `cross_num` Enum plus a dispatch table;<br>• `tracker_loop`: `{action: handler}` plus a `TickContext` dataclass;<br>• `variables.__init__`: per-key builders;<br>• `run_aq_pass`: return an `AqPassResult` (A15) instead of mutating `state.*`.<br>Rename with an alias layer (snake_case; `open` / `close` locals become `open_order` / `close_order`) |
| A-W10 | A17, A19 | `run(candles: Iterable[Candle]) -> Iterator[Row]` at the engine boundary; group the 531-line `constants.py` into Enums and frozen dataclasses or validated data files |

---

## 4. Decision queue (ask the user; record each answer as an AMB in C `docs/DECISIONS.md`)

| D | Question | Affects | Recommendation |
|---|---|---|---|
| D-1 (BTSP-N3) | In the 2-trigger group, is a Blue VA0 vGVA a "Blue vGVA xPip" for `{vGVA.btSP-6}` (ISO), or only `{btSP-8}` (KEEP)? | 7-8 Sep fxbtc / abtc 8 Sep 01:07 once C-L1 lands | Lucid order 6 → 7 → 8 (stays ISO, sheet-consistent) |
| D-2 (RT-2 = D7) | RTS-030 with an eGVA holder that has no #1-preMCE marker: allow the nP-1SP AQH (today; matches sheet 10 Sep) or block it (Lucid literal)? | 9-10 Sep fxbtc / abtc 10 Sep 08:24; 27-28 Sep aeth 06:16 / fxeth 06:25 | keep today's behaviour and record it as an AMB (the sheet is validated) |
| D-3 (RT-5) | p-offPre.RTQ-1 or*5: plain `0.SP pink/Blue-MCE` or the qualified counter? | 26-27 Sep pbtc 27 Sep 15:00 (no row change) | plain sp0 (Lucid literal) |
| D-4 (ATSP-F3) | `{AQH.atSP-1}`: SIM trigger / SB VA1 / #1-postMCE of the **atSP-currChart** only, or any chart? | latent | currChart only (Lucid literal) |
| D-5 (RT-3) | RTS-030 ">=2 1.SP active cycles": count eGVA charts and ended cycles? | latent | active (SP1_AC) cycles, any chart, including this AQH |
| D-6 (RT-6) | **ANSWERED 2026-11-21: a plain cMCE is no 0.SP MCE (C AMB-131 `efc5736`)**. Colour of a plain cMCE whose route is neither blue nor pink | latent | raise a data error (should not happen) |
| D-7 (FSP-F4 / F6 / AMB-90 / AMB-63) | fp FrA route and Ghost: wire them now or mark them "not implemented" in SPEC? | none in September | mark them "not implemented" until the sheet shows an fp / Ghost case |
| D-8 (ATSP-F5) | soScnP6P "#2 allows all" vs lTkakic49aF0 / SIkasRCWYu1p | latent | read Lucid with the user |
| D-9 (FSP-F7) | FSP.3 AQH-vs-AQH is decided twice (LOCK-20 stage 9 and FSP-20..24 stage 11): keep the fsp_tables one only? | latent | yes, with a synthetic two-AQH test |
| D-10 (FSP-F9) | `{SVA.1-1}` "(3. pass-btSP Scan)": does it cover EZreg-entry / regSVAoffEZreg (`needs_btsp=True`)? | latent | read Lucid with the user |
| D-11 (A1) | **ANSWERED 2026-11-20: drop it**. Drop the faithful-port `isDone` reference bug in A? | none (dead path) | drop it |
| D-13 | Owners and priority of the 41 read-without-writer names the writer test found beyond the audit (Wave 2 scope note) | Wave 2 size | group them into C-L2 / C-L6 / C-L7 / C-L3 and treat `xpip_value` (CAP-01) first |
| D-12 | Open from earlier sessions: pbtc FrA rows 03:07-03:36 (AMB-119/120); preAQ 2.7 / 2.8 rounding | sheet 7-8 Sep | see C `docs/DECISIONS.md` |

---

## 5. Verification commands (copy-paste; run from the workspace root)

```bash
# C (Set Story)
cd new_main_aqset_story-
python3.10 -m pytest tests -p no:cacheprovider -o addopts="" -q                       # 3707 passed baseline
python3.10 -m pytest tests --cov=aqset_story --cov-branch -q                         # 98%
python3.10 -m mypy aqset_story | tail -1                                             # 104 baseline
python3.10 -m aqset_story --b-dir ../new_main_crypto/data_source/rows_sept_nmc_newaq_full_B \
  --out out/month_after.csv --from "2026-08-31 17:00" --to "2026-09-30 16:59"
cmp out/c_sept_full.csv out/month_after.csv                                          # must be identical (Rows: none)
python3.10 tools/golden_report.py --out docs/reports/golden_report.md

# B through A (B output gate)
cd ../new_main_crypto
python3.10 pipeline/sept_runners/gen_full_columns_csv.py --out "$TMPDIR/b_after"
diff -r data_source/rows_sept_nmc_newaq_full_B "$TMPDIR/b_after"                    # must be empty
python3.10 -m pytest tests/ -q                                                       # A: 456 passed / 119 skipped
cd ../new_main_aqsingle && python3.10 -m pytest tests -q -p no:cacheprovider          # B: 177 passed / 2663 skipped

# VM read-only check after any migration (standing approval: backup -> dry-run -> apply -> verify)
cd ../new_main_dashboard/backend/migrations && python3.10 gen_sst_from_c.py compare
```

Before relying on these commands, check that the month-run flags and the `out/c_sept_full.csv` name match C `CLAUDE.md` and `docs/RUNBOOK.md`. If they differ, the repo files win; update this file.

---

## 6. Launcher for the next session (copy-paste)

```text
Lanjutkan pekerjaan OASUS: fix + refactor + test A, B, C sampai gold production standard 2026.
Baca dulu SELURUH new_main_crypto/docs/workspace/AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md, lalu
new_main_aqset_story-/docs/reports/code_quality_and_logic_audit_20261120.md dan
new_main_aqset_story-/docs/reports/logic_findings_detail_20261120.md, plus CLAUDE.md + .claude/rules/ tiap repo.
Kerjakan berurutan Wave 0 -> Wave 1 -> Wave 2b -> Wave 3 -> Wave 4. Wave 2 (producer feed C) hanya satu per satu:
diff bulan September per baris (chart + hari trading + jam), cocokkan dengan sheet 'sept 2026', lalu TANYA saya
sebelum commit perubahan baris. Setiap paket: test hijau + output byte-identical (kecuali Wave 2 yang disetujui),
/verify, commit tanpa atribusi Claude, push (git pull --ff-only, jangan rebase). VM hanya migrasi sst dengan
backup -> dry-run -> apply -> verify. Jangan buka .env/key. Laporan ke saya dalam Bahasa Indonesia.
Mulai dengan: tanyakan keputusan D-1..D-12 yang memblokir, sambil mengerjakan Wave 0 yang tidak butuh keputusan.
Gunakan sonnet/haiku untuk pengecekan ringan, hemat token, jangan spawn workflow besar.
```

---

## 7. Progress tracker (update in place; newest status wins)

| Wave | WP | Status | Commit | Notes |
|---|---|---|---|---|
| audit | BTSP-N4, RT-4, ATSP-F1 | DONE | C `3e74b54` | September byte-identical |
| 0 | W0-1..W0-5 | DONE 2026-11-20 (S1) | C `f544da6` `9effa6f` `0743691` `371072b`; B `d788a23` `d04a235` `24b5e9f`; A `48a6561` `faf3aa1` | Strict ruff + mypy policy, shrink-only ratchet `tools/quality/ratchet.py` (baselines C ruff 1997 / format 158 / mypy 149; B 979 / 56 / 26; A 3486 / 108 / 267), branch coverage floors C 95 / B 60 / A 38, pre-commit, CI (3.10 + 3.12, pip-audit, manual data jobs), B `pyproject.toml` + no `sys.path` hack, BOMs stripped. Gates: C month byte-identical, 6 B CSVs byte-identical |
| 1 | C-Q1, C-Q3 | DONE 2026-11-20 (S2) | C `95bf576` | strict mypy 149 -> 0 (hard gate now), `derive.py` `__all__`, ruff debt 1997 -> 1856; month byte-identical |
| 1 | C-Q2, C-Q4, C-Q5, C-Q9, C-Q10, C-Q11 | DONE 2026-11-20 (S3) | C `cf008a9` `255569f` `987934e` | thresholds split into 11 area modules, classifier table, tools in `aqset_story/tools`, trace observer, `Runner` Protocol + `ExecMode`, logging + `-v`; no function over 50 lines |
| 1 | C-Q6, C-Q7, C-Q12 | DONE 2026-11-20 (S4) | C `1fea0b1` `3257cdd` `9f0b285` | 474 concrete stage rules + rule-coverage test (43 reasoned UNTESTED); writer test: 79 KNOWN_UNWRITTEN (41 new, see Wave 2 note); event index: month -17 % (target 30 % not reached: CSV parse + processor scans left); 11 hypothesis properties |
| 1 | C-Q8 | DONE 2026-11-20 (S5) | C `2142a25` | parametrised btSP / atSP family table + mirror test |
| 2 | C-L1..C-L5, C-L7 (FSP-F1), C-L9 | DONE behind default-off flags 2026-11-21 (S6-S8) | C `33af44a` `5ef39ed` `52ee302` `e0fa40c` `d85f9e1` | Month byte-identical; flags AMB-132..135, 140, 141 PROPOSED (ON: 0 rows except AMB-140 = 5 rows, kept off); briefs C `docs/reports/wave2_decision_briefs_20261121.md` |
| 2 | C-L6, C-L8, C-L7 FSP-F4/F6, D-13 | WAITING for decisions D10, D-8, D-7, D-13 | | briefs in the same report |
| 2b | C-F1..C-F6 | DONE 2026-11-20 (S5) | C `2142a25` | 0 rows changed; C-F6 explicit `sp0_other` + WARNING (non-fatal until D-6 / D-6b); open: C-F1 scope, C-F4 sheet check, C-F5 field (operator decisions file) |
| 3 | B-W1 | DONE 2026-11-20 (S9) | B `886c69a` | `reset()` via `_init_run_state()`; field-by-field test; latent (runner never calls reset). Bounding `MCMRByKey` deferred to B-W6 (snapshot contract) |
| 3 | B-W3, B-W4 | DONE 2026-11-20 (S9) | B `3692942` | monkey-patch removed (`dead_ports.py` stays: 4 delegations, move in B-W8); strict mypy 26 -> 0 |
| 3 | B-W2 | DONE 2026-11-20 (S9) | B `6c22b7b` | frozen `RuleConfig` presets PROD / ORACLE_PARITY; no module flag left; repo A runner unchanged (default PROD) |
| 3 | B-W5..B-W8 | DONE 2026-11-20 (S10) | B `013db6c` | label tuples, snapshot copy (B gate 7.1 s -> 2.4 s), shared cycle reset, phase split + rule tables; open: zone3 split, fuzz proof, run API (operator decisions file) |
| 3 | B-W11 | DONE 2026-11-21 (S11) | B `59922d0` | standalone September month fixture (raw A rows + expected B per row, PROD and ORACLE_PARITY; PROD == canonical B CSV in every `B_*` cell), 247 sheet Single Story labels as per-zone cases, `--engine-preset` + CI matrix; standalone coverage 71 -> 89.5 % (floor 85) |
| 3 | B-W10 | DONE 2026-11-21 (S11) | B `ce60343` | `engine/ao_dispatch.py` AO rule table (monolith order, tick-start locals), `engine/rule_matrix.py` 81 cells with handlers / documented no-ops -> `docs/architecture/rule-matrix.md`; WARNING `event=ao_orders_dropped` (Sept: 205 ticks, all cCycle None) |
| 3 | B-W9 | DONE 2026-11-21 (S11) | B `d07ecc6` .. `b34c968` (infrastructure + 6 rules, then 5 parallel migrations merged `897ed72` `c83d975` `ed38844` `f3a687a` `505d67c`, guard `001bf62`, review fixes `b34c968`) | `AQCounters` / `EGVAState` / `RouteState` + `StateDelta` (set / `Append` / `ResetRoot`); no processor writes into the state dict directly (AST guard `tests/test_bw9_no_direct_writes.py`); each migrated module proven against a frozen copy of the old code (>= 2000 seeded cases per entry point); month byte-identical per row, 6 B CSVs byte-identical; 703 / 704 passed, coverage 94.1 %, ruff debt 905 |
| 4 | A-W1, A-W2, A-W5 | DONE 2026-11-20 (S12) | A `e8c4b20` | specific exceptions + logging, FROZEN_WINDOWS; new System A regeneration gate (6 raw A row files identical, MC_id normalised) |
| 4 | A-W4 | PARTIAL (S12) | A `e8c4b20` | strict mypy 267 -> 19; the rest are reference quirks (15 operator decisions) |
| 4 | A-W6 | DONE 2026-11-21 (S13) | A `af425a7` | `run_aq_pass`: TPAction index built once, rebuilt after the loop's only mutation (a plain hoist is NOT equivalent: list-equality cleanup vs frozenset keys). `tracker_loop`: the audit's "iterate a snapshot" is NOT safe: it changes 5 of 6 Sept pairs (pbtc 24 Sep 07:01 first); `live_tracks()` spells the live iteration out and is pinned by tests |
| 4 | A-W7 | DONE 2026-11-21 (S13) | A `4acc4e8` `0ad772d` `0b1ac42` `d6d7ee0` (merge `141be2b`) | `pipeline/_paths.py` (one ROOT), typed fail-fast `Settings.from_env`, 4 entry points, `--pair` / `--day` on the sept45 runners (defaults byte-identical), 3 dead harness scripts deleted; ruff debt 3447 -> 3285 |
| 4 | A-W8 | DONE 2026-11-21 (S13) | A `11bfec3` (merge) | 72 characterisation tests: D-013 magroute-None sites, aeth e2e golden, six-pair digests, hot-function branches (`tracker_loop` 28 -> 288 / 384, `transition` 108 / 108, `run_aq_pass` 135 / 156); total coverage 82.5 % (50.5 % standalone, floor 48). 5 FINDINGS pinned, not fixed (OD-S13-*) |
| 4 | A-W9 | DONE 2026-11-21 (S14) | A `1a1dd46` `35aeae2` `4db4ed7` `abe2bde` `7eb2b16`..`9986082` `fc14f0c` `8ff05c8` `270dc80` (merges per function) | five targets split, output byte-identical: `variables.__init__` 753 -> 175 lines (+ `variable_builders.py`), `transition` 335 -> 34 (+ `cycle_status.py`, ordered `STATUS_SEQUENCE`), `run_aq_pass` 344 -> ~45 (+ `AqPassResult`, `aq_pass_core.py`; A15 purity not done), `Magroute` 416 -> 14 (+ `MagCross` / `_MAG_HANDLERS`, `mag_support.py`), `tracker_loop` 805 -> 164 (ordered `TRACK_BLOCKS` + `TickContext` + 9 handler modules). Each proven against a frozen verbatim copy of the old code; 2427 passed (528 at S12), coverage 85.7 %, ruff debt 3285 -> 3097. Handlers over 100 lines remain (listed in A `docs/PROGRESS.md`) |
| 4 | A-W3, A-W10 | A-W10 + A-W3 DONE | | A-W10 done 2026-11-21 (`engine_stream.run` generator + `EngineRunner.iter_rows`; `constants.py` split into a facade + 5 modules, 212 names same objects). A-W3 done 2026-11-21 (D-11 drop: MAX_CAPACITY `isDone` lambda removed; `CrossCounters` base shared by both Track classes). Next: S15 close-out |
