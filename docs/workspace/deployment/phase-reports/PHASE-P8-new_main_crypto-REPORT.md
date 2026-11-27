# PHASE P8 REPORT — new_main_crypto: Table Emission (+ a scope-defining finding)

> Session: 2026-06-27. Spec: `reference_main_crypto2/` (READ-ONLY). **Commit/push MANUAL (user only).**
> Ported via workflow `wf_35b5ec72-c4c`; gate re-scoped per user decision D-011; verification re-run by lead.

## 1. Executive Summary
Ported the System-A table-emission layer AND ground-truthed a fundamental scope fact (**F-060**) that
redefines the parity gate. The emission code is proven **byte-faithful** to the reference; golden-row parity is
deferred to a future A+B integration (per **D-011**, user-approved).

- **Emission ported (verbatim):** `tableTransfer`, `dataTransferDetail`, `closeAction`, `tableTransferCombine`
  (C4Buy.py:128–252) + `data_detail_table_tracker` (the `DataDetailTable "tracker"` branch 1831–1899; the
  `"AQlogic"` branch 1900–1926 EXCLUDED). Wired into `cycle_engine.step()` at the faithful line-3433 point
  (tracker_loop capture hook, before to_remove cleanup).
- **Emission verified byte-faithful (P8 exit gate):** `harness/probe_emission.py` captures the reference's real
  per-candle `DataDetailTable("tracker")` inputs (with the AQ seed present, so the branch fires) + the resulting
  `Transferdata_tablereal` mutation, then replays the ported function on identical inputs and compares.
  **0 divergences across 71,821 tracker-DDT calls** (aeth 36,208; peth 35,613). Lead independently re-ran → 0-div.
- **Suite: 598 pass** (584 + 14 new emission tests). **P7 gate still 0-div** (DDT wiring doesn't perturb state).

## 2. F-060 — golden rows are System-B-seeded (the scope finding)
The golden CSVs (dumped from `Transferdata_tablereal`) are bootstrapped + upsert-driven ENTIRELY by the
EXCLUDED System-B `DataDetailTable("AQlogic")` emission. The kept `"tracker"` branch CANNOT seed an empty list
(every write guarded by `Transferdata_tablereal[-1]['MC_id']` → IndexError on empty → swallowed). Proven 3 ways:
structural (the guards), empirical (reference with AQ disabled → 0 rows), and golden row[0] being an AQlogic row
(`AQnum=4.68, AQGTAtype=fpfa-lt5`). The other sink — the `Transferdata` feed (4163–4304) — is a DENSE 36,211-row
per-minute table (≠ golden's sparse 1,440; row_exact 0%). ⇒ `score_parity == 100% vs golden` is structurally
unachievable for a System-A-only refactor. (Generalizes old-track F-001/F-020/F-026.) See `findings/F-060-*.md`.

## 3. D-011 — gate re-scoped to System-A STATE equivalence (user-approved)
The System-A parity gate is the **per-candle in-memory state equivalence** (orders/history/LatestData/TPAction/
tracker), already PROVEN at P7 (0-div /6). The emission TRANSFORM is separately proven faithful (§1). **Golden
5-col row parity is DEFERRED** to a future A+B assembler that fuses System-A state + System-B AQ output to emit
rows — out of this refactor's System-A scope (G3). `score_parity.py` remains the eventual A+B gate, not the
System-A exit gate.

## 4. Files
| File | Type | Note |
|---|---|---|
| `domain/table_emission.py` | edit | += tableTransfer/dataTransferDetail/closeAction/tableTransferCombine/data_detail_table_tracker |
| `domain/cycle_engine.py` | edit | wires data_detail_table_tracker via the tracker_loop capture hook (line-3433 moment) |
| `harness/gen_new_dashboard_csv.py` | new | `--emit <pair>` standalone replay → rows_june_new/ (System-A output; empty until A+B) |
| `harness/gen_sysAonly_ref_csv.py` | new | System-A-only reference dump (AQ-disabled) |
| `harness/probe_emission.py` | new | `--capture`/`--verify` — emission-transform input-replay (the P8 exit gate) |
| `harness/probe_dual_sink.py` | new | the F-060 investigation (Transferdata vs Transferdata_tablereal) |
| `tests/unit/test_table_emission.py` | new | 14 tests (combine row shape + dataTransferDetail MR/MCEND sentinels) |

## 5. Bugs found & fixed
| ID | Issue | Fix |
|---|---|---|
| B-4 | emission capture missed `dataorder[-2]` (branch-1.0 double-emit), causing 4 false `noop` divergences | capture `dataorder[-3:]` (the branch indexes [-2]); re-capture → 0-div |

## 6. Known issues / deferred
- Golden-row parity → A+B integration (F-060/D-011). `gen_new_dashboard_csv.py --emit` yields an empty CSV for a
  System-A-only run (no seed) — expected, not a defect.
- **localhost:3000 load (master-prompt P9 step) is DEFERRED** — System-A-only `Transferdata_tablereal` is empty;
  the dashboard load is meaningful only post A+B.

## 7. Next phase (P9, re-scoped per D-011)
First-class static path: `StaticNpyOHLCProvider` + `EngineRunner` + `CsvRowSink` (NO monkeypatch) driving
`cycle_engine.step` over the 6 npy files. Gate = per-candle STATE equivalence /6 (reuse the P7 gate vs the
AQ-disabled reference) + `trace_flow` end-to-end (status/CROSS/routes) + two-run determinism (modulo uuid).

**Commit status:** NOTHING committed (G1). All changes staged for USER review.
