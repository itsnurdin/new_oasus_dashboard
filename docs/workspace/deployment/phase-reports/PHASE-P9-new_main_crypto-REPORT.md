# PHASE P9 REPORT — new_main_crypto: First-Class Static Path (re-scoped per D-011)

> Session: 2026-06-27. Spec: `reference_main_crypto2/` (READ-ONLY). **Commit/push MANUAL (user only).**
> Built via workflow `wf_74ad73c7-44f`; all 6 gates independently re-run by lead.

## 1. Executive Summary
Assembled the clean static architecture around the verified domain and proved the assembled path is
**state-equivalent** to the System-A reference — with **zero reference/monkeypatch dependency** (the defining
P9 goal). The System-A engine now runs end-to-end from a `DataProvider` using **our own indicators**.

**P9 GATE (re-scoped D-011) — all green:**

| pair | state-gate (vs `_p7_captures`) | determinism |
|---|---|---|
| aeth | 0 div / 36,208 | 0 (lead) |
| abtc | 0 div / 36,205 | 0 (wf) |
| peth | 0 div / 35,613 | 0 (lead) |
| pbtc | 0 div / 35,613 | 0 (wf) |
| fxeth | 0 div / 35,989 | 0 (wf) |
| fxbtc | 0 div / 35,989 | 0 (wf) |

`trace_flow` CROSS self-check 0-div /6. Suite **601 pass** (+3 EngineRunner tests). `uses_reference = false`.

## 2. Architecture (clean, inward-only deps)
- **ports/** — 4 `typing.Protocol`s: `OHLCProvider.bars()`, `RowSink.write()/flush()`,
  `SRConfigProvider.get_levels()`, `TickProvider.tick()`.
- **infrastructure/** — `StaticNpyOHLCProvider(pair, platform)` (per-platform ascending candle build: amarkets
  `t=unix_s*1000-3h` / fx `+0` tuples→dicts via `float(Decimal(str(.)))`; poly rows are dicts, passthrough
  ascending), `NoopTickProvider`, `StaticSRConfigProvider` (reads `sr_config.SR_LEVELS`), `EnvSRConfigProvider`
  (allsr_* env, live), `CsvRowSink` (exact 17-col dashboard format from `gen_v2_dashboard_csv.py`).
- **application/** — `compute_xlabels(candles)` (NY-localised), `pipeline.prepare(candles, levels)` (the
  `processDataRaw` equiv: **our** `annotate_candles(EMAState(),…,strem_data=True)` + xlabels + `SRManager.setlines`),
  `EngineRunner(ohlc, sr_config, sink, pair, platform).run(state_capture)` (bars → prepare → `EngineState.fresh`
  → `cycle_engine.step` loop for `i>=36` → `sink.write`).

## 3. Verification (lead, independent)
- Ran `gate_p9.py --gate <pair>` for all 6 → 0 div each (runner candle-set == reference capture key-set, full
  coverage). The gate digests the EngineRunner's per-candle System-A state (10 fields) and compares to the
  frozen P7 reference captures (which P7 already proved 0-div vs the reference). The ONLY change from P7's
  standalone_replay is **our** `annotate_candles` replacing the reference indicator (P1-proven identical), so
  0-div confirms the first-class path is verified-equivalent.
- Determinism: aeth + peth re-run twice each → 0-div between runs (uuid-stripped digests).
- `trace_flow.py` CROSS ref-vs-new → 0-div /6.
- Reference/monkeypatch grep over ports+infrastructure+application+harness: only docstring-text matches; the
  runner code imports only `new_main_crypto.domain.*` + numpy/decimal/pytz. `gate_p9.py` reads only the
  comparison-artifact pkl (not an engine import).

## 4. Re-scope note (D-011 / F-060)
The master-prompt P9 exit ("`score_parity` 100%/6 + localhost:3000 load") is replaced for System-A by:
per-candle **state** equivalence /6 + determinism + `trace_flow` 0-div. Reason (F-060): golden rows are
System-B-seeded, so `Transferdata_tablereal` is empty for a System-A-only run — `score_parity` vs golden is
unachievable and the localhost load is meaningful only post A+B. The emission machinery itself is proven
byte-faithful (P8 input-replay, 0-div over 71,821 calls), so the eventual A+B integration is de-risked.

## 5. Files
ports/{ohlc_provider,row_sink,sr_config_provider,tick_provider}.py; infrastructure/data_sources/
{static_npy_ohlc,noop_tick}.py; infrastructure/config/{static_sr_config,env_sr_config}.py;
infrastructure/sinks/csv_row_sink.py; application/{xlabel_computer,pipeline,engine_runner}.py;
harness/gate_p9.py; harness/gen_new_dashboard_csv.py (repointed to EngineRunner); tests/unit/test_engine_runner.py.

## 6. Known issues / deferred
- localhost:3000 load → post A+B (F-060). `gen_new_dashboard_csv.py --emit` yields an empty CSV for a
  System-A-only run (expected).
- `trace_flow` populates the CROSS dimension; the richer status/route flow equivalence is covered transitively
  by the per-candle state-gate (which compares full orders/history/tracker/LatestData/TPAction digests).

## 7. Next phase
**P10** — live adapters (Polygon/MT5 OHLC, MT5 tick, Postgres sink) behind the SAME ports; parity-neutral.
Exit: the static state-gate stays 0-div /6 (adapters don't perturb the domain); manual-commit rule enforced.
**P11** — hardening, determinism guard, no-excluded-code test (assert nothing from old_core1/2, percent,
twin1/2, the AQ pass crept in), dead-code audit, full ladder, docs. Release gate.

**Commit status:** NOTHING committed (G1). All changes staged for USER review.
