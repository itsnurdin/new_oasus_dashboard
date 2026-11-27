# F-056 — `MCMRByKey` ledger must NOT ride in the per-row output payload (bloats serialization → corrupt multi-GB JSON)

**Status:** ✅ ground-truthed (S121-cont23, found during end-session L1 ladder). Design implication for the
output contract (extends F-055). No production code changed this session; flagged for cleanup + a follow-up.
**Repo:** main_aqsingle (System B).

## Symptom
The standing L1 unit suite shows **19 reds**, ALL isolated to two pipeline-replay harness tests
(`test_parity_vs_reference.py`, `test_replay_compare.py`) — every one a
`json.decoder.JSONDecodeError: Expecting property name … (char 5433575238)` (~5.4 GB into the file).

## Root cause
Those tests read untracked pipeline-row artifacts `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_full.json`.
Sizes: **aeth 5.2 GB, fxeth 9.4 GB** (corrupt/truncated) vs peth 2.6 MB / fxbtc 17 MB (normal). The bloat
content is the **LEVER-1 `MCMRByKey` ledger** — entries like `"2025-05-02 06:02:00|f2121e62": "3*f2121e62"`
(keyed `candle|cMC-id` → `MCMR*id_mag`). `MCMRByKey` accumulates one entry **per candle×mc_id across the
entire run** and is deep-copied into EVERY `snapshot()`; when a regenerator serializes the snapshot per row,
the file grows ~quadratically → multi-GB → truncated/corrupt JSON.

**NOT caused by this session's change** (test-only commit `cba5621`; production engine untouched). It is a
pre-existing artifact from a prior full-pipeline regeneration done after B33 wired `MCMRByKey` into the snapshot.

## Design finding (ties to F-055 — the output contract)
The monolith's emitted `aqsingledata` column = `deepcopy(MainSS.AQglobal)`, which contains **no such ledger**.
`MCMRByKey` is a System-B-internal accumulation (LEVER-1), exposed in `snapshot()` for a downstream keyed
lookup — it is **NOT a per-row output field**. So:
- The per-row `aq_single_output` payload must carry at most the **per-candle `MCMR` transient** (None on
  non-close candles), NOT the growing `MCMRByKey` ledger. Shipping the ledger per row is both a **contract
  deviation** (mono-only-absent field) AND the bloat source here.
- The ledger belongs in a **side channel** (a single run-scoped map the downstream A+B/System-C assembler
  reads by `candle|cMC-id`), serialized ONCE, not per row.

This sharpens the F-055 boundary: MCMR is the output-relevant value; MCMRByKey is bookkeeping that must stay
out of the row.

## Action
- **Cleanup (needs user OK — R7):** the corrupt `aeth_may2025_full.json` (5.2 GB) + `fxeth_may2025_full.json`
  (9.4 GB) are untracked, stale, and unusable — regenerate or delete. Until then the two harness tests stay red.
- **Follow-up (System-C / row-assembler):** when the per-row serializer is built, project ONLY the per-candle
  `MCMR` (or a slim reference), and keep `MCMRByKey` in a single side map. Add a guard/test that the emitted
  row payload does not contain `MCMRByKey`.

## Classification
Infrastructure/harness artifact (corrupt on-disk regen output) + a real serialization design constraint —
NOT a System-B logic regression. The gates that matter are green: integrity **47/47**, output-contract
`test_output_contract.py` **3/3**, cold faithfulness gate (F-054) **18 passed**, the rest of L1 **878 passed**.
