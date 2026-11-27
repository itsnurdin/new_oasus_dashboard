# Repo Rules — main_aqsingle (System B, AQ Single Story)

> Shared knowledge base (hub canonical, mirrored). Written for the old Mac workspace: `main_aqsingle/` is the legacy proven port and `docs/ECC/...`, `docs/main_aqsingle/...` mean `docs/workspace/ECC/...`, `docs/workspace/main_aqsingle/...` today. The locked System B repo is `new_main_aqsingle` (see its `CLAUDE.md` and `docs/workspace/Progress/04-*.md`).

> Knowledge base for `main_aqsingle/`. Read this before touching anything in that repo.
> Planning: `docs/ECC/planning/main_aqsingle.md` · Docs mirror: `docs/main_aqsingle/`

## Role

- Standalone port of `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines).
- Consumes System A tracker rows (Kafka `aq_single_input` in prod, CSV in testing);
  produces AQ Single Story: cCycle, VA0/VA1/VA2, Xpip, zones, AC/AO.
- **MUST NOT import from `main_crypto/aq/`.** Only allowed external references:
  `reference_main_crypto/.../aqsingle.py` (read-only spec) and
  `reference_static_data_aqsingle/` (golden reference).

## Key Paths

| Path | What |
|------|------|
| `main_aqsingle/aq/engines/aq_single_engine.py` | Core engine — `process()` returns deepcopy of state |
| `main_aqsingle/tests/` | 781+ tests, conftest, integrity_check.py |
| `main_aqsingle/tests/compare_emission_timestamps.py` | Timestamp parity harness |

## Non-Obvious Facts

- AC gate (`aqsingle.py:1972` in spec) fires BEFORE `_single_story()` computes zone:
  `cCycle=None` during 11–17h window with non-None process_orders is CORRECT.
- `4xn2ndC` always clears TpPdLnum in the adjacent AQlogicAC row (MCEND reset, L-167).
- `aq_snapshot` has no `TpPdLnum` field — cannot derive TpPdL state from it (L-168).
- Site B close rows come from `_emit_close_row()` — check `_has_site_b_ac` before
  debugging AQlogicAC mr/tppdlnum issues (L-169).
- System B parity is CAPPED by System A track-creation timing — chase A first.

## LEVER-1 (B-side close-MR) — ✅ RESOLVED (Session 120, B33)

`mrc_end_data` (the AQ-position close counter / MCMR, prefixes 0/2/4/5/6; port of `aqsingle.py:270-297`
at `aq/processors/aq_formula.py:176-221`) is now **WIRED into `AQSingleEngine.process()`** and **exposed**:
- Computed in the `process_orders is not None` branch (port of `aqsingle.py:391/:398`):
  `MCMR = f"{mrc_end_data(aq_data, rrpz=None)}*{aq_data['tpaction'][0]['id_mag'].split('-')[0]}"`,
  guarded on `aq_data` having `orders`+`tpaction`; RRPZ always None at this site.
- Exposed in `snapshot()` via two state fields (added to `AQSingleState.data_temp()`):
  `state["MCMR"]` = current-candle close-MR string (None on non-close candles — per-candle transient,
  reset at `process()` entry), and `state["MCMRByKey"]` = ledger keyed by `f"{candle}|{cMC-id}"`.
- TDD: `tests/test_b33_lever1_mcmr_wiring.py` (6 tests). Suite 838 pass / 0 fail; integrity 47/47.

This is the **System-B owner of the close-MR / "aqsingletype" column** that System A intentionally defers
(the AQ-pass exclusion, F-020/F-026; `aqsingle.py` is System B, never ported into `main_crypto` — see
`.claude/rules/main_crypto.md` §Parity Scope). The monolith's A+B-fused close-MR now has a clean System-B
source. NOTE: it is exposed in the snapshot but not yet CONSUMED by a downstream A+B row-assembler (that
join is future System-C / cross-boundary work; the field is available for it).

## Session Requirements

1. Read `docs/ECC/planning/main_aqsingle.md` + latest LESSONS-LEARNED entries.
2. Run standing tests before AND after changes (see `.claude/rules/testing.md`).
3. New emission-site changes require TDD (tests first) + parity re-measure.
