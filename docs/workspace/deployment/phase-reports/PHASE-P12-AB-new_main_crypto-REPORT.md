# PHASE P12 REPORT — new_main_crypto: A+B Assembler (GOLDEN OUTPUT MATCH)

> Session: 2026-06-27. Spec: `reference_main_crypto2/` (READ-ONLY). **Commit/push MANUAL (user only).**
> User-authorized scope expansion D-012. Atlas via `wf_e0f7a9e7-ccd`; port by an Opus agent; **all gates re-run
> independently by lead.**

## 1. Executive Summary
Per user request, ported the **System-B inline AQ pass** into `new_main_crypto` (the "A+B assembler") so the
static-June OUTPUT byte-matches the golden CSVs. **GOAL ACHIEVED — independently verified:**

- **`score_parity` vs golden = 100% on ALL 6 pairs** (row_exact 100, extra_rows 0, every SCORE_COL 100, mc_struct 100).
- **Full-CSV byte diff = 0 cell-diff on ALL 6 pairs** — every row including ALL AQlogic rows
  (351/369/444/380/373/347) + tracker rows, every column, modulo only the uuid `MC_id` (structurally valid 8-hex
  on every row). Exact row counts: aeth 1440 · abtc 1457 · peth 1811 · pbtc 1541 · fxeth 1450 · fxbtc 1391.
- Determinism: two emits identical modulo `MC_id`. System-A state gate (P9) STILL 0-div. Suite **741 pass**.

This **resolves F-060**: golden rows are System-B-seeded, so matching them required the AQ pass — now present
as an explicit, separately-gated A+B layer on top of the proven System-A engine.

## 2. What was ported (System-B, in `new_main_crypto/aq/`)
| File | Source | Note |
|---|---|---|
| `aq/aq_pass.py` | `__init__.py:143-265` (9 helpers) + `3468-4106` (the 638-line `orders_copy` loop) | `run_aq_pass(state, point, CROSS, i, currency)` |
| `aq/aqfn.py` | `C4Buy.py:423-461` | AQfn_eth/btc + static `inf` fallback (matches golden gen, getDatabidask→None) |
| `aq/emission.py` | DataDetailTable `"AQlogic"` branch `1900-1926` | the unconditional seed extend (reuses tableTransferCombine) |

Wired into `domain/cycle_engine.py` `step(..., currency=...)`: order = preamble → tracker_loop(+DDT tracker) →
**run_aq_pass** → §F transition (reference line 3468 position). `currency=None` skips the AQ pass — keeps the
System-A-only state gates (gate_p9 / probe_tracker_loop) AQ-free. `EngineRunner` gained `aq=True`;
`gen_new_dashboard_csv.py` drives the full A+B path.

## 3. Faithful-port bugs reproduced VERBATIM (atlas-catalogued)
- `==`-not-`=` no-ops at ref lines 3886/3887/3978/3981/3995 (kept as comparisons, marked `# BUG`).
- GTAtype typos: `'fpfaaa-'` (3 a's), `'sva-fpfaa'` (2 a's, no dash), `'GVAHit25Set-'` (trailing dash), `'pfa-'`.
- AQfn: unconditional `*-1` on SA/SA-EA; BTC operand `*0.1`; string-`"None"` sentinel; inf fallback.
- `SingleStory` strict `<`/`>` vs `PrePostRange` inclusive `>=`/`<=` string-time comparisons.
- `SSRoute` 2-condition commit gate; `ResetAQGlobalPost` ALIASES (not copies) PreAQ/PostAQ sub-dicts.
- `o['data']['MRnum']` mutated in-place to MRfinal; 7-condition inf/None AQnum fallback (left-to-right ordering).
- AQlogic branch's identical-condition dead `elif` collapsed to the single live `if`.

## 4. Verification (lead, independent — not the agent's self-report)
- Regenerated all 6 candidate CSVs fresh via `EngineRunner(aq=True)`; row counts == golden exactly.
- `score_parity.py aeth abtc peth pbtc fxeth fxbtc` → **6/6 PASS at 100%**.
- Full-CSV cell-by-cell diff (all rows incl AQlogic, all cols modulo MC_id) → **0 diffs /6**.
- `gate_p9.py --gate aeth` → still **0-div** (AQ pass runs after the capture point + toggled off for the gate).
- Two-emit determinism (aeth) → **0 cell-diff modulo MC_id**.
- `pytest new_main_crypto/tests/unit/ -q` → **741 pass** (684 + 57 AQ-helper tests). P11 guard green (aq/ scoped
  out per D-012; domain/application/ports/infra still enforced).

## 5. Architecture
- System B lives in `new_main_crypto/aq/`, OUT of `domain/` — the System-A package call graph stays AQ-free. The
  two reference runs (full golden vs System-A-only) are reconciled by the `currency`/`aq` toggle (the P7/P9
  reference captures were made AQ-disabled; the golden gen is AQ-enabled).
- `domain/cycle_engine.step` is the single A+B per-candle entry; `aq=True` produces golden, `aq=False`/`currency
  =None` is the verified System-A-only path.

## 6. Status — refactor + golden match COMPLETE
P0–P11 (System A, re-scoped D-011) **+ P12 (A+B golden output)** all done & gated. The new engine reproduces the
SERVER engine's static-June output byte-for-byte on all 6 pairs (modulo the per-run uuid). Release tag held for
explicit user instruction.

## 7. Out of scope / next (user's call)
- localhost:3000 load of `rows_june_new/` (now non-empty & golden-matching) — ready when you want it.
- Live operation: wire real Polygon/MT5/Postgres creds (adapters + Dispatcher ready from P10).

**Commit status:** NOTHING committed (G1). All changes staged for USER review.
