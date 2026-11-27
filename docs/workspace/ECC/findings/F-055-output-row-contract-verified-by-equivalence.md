# F-055 — System B output-row `aqsingledata` contract is VERIFIED (by equivalence, no projection)

**Status:** ✅ ground-truthed (S121-cont23). Closes the "output-row / `aq_single_output` contract"
open item. Production engine unchanged; new monolith-free schema test added (3 pass).
**Repo:** main_aqsingle (System B). Builds on F-054.

## Question
F-054 proved `AQSingleEngine.snapshot()` == the monolith's internal `MainSS.AQglobal` (100%, all
leaf fields, 6 pairs). But the engine emits **state**, not rows — so: does the monolith's *emitted*
`aqsingledata` output column equal `AQglobal`, or is there a re-projection at emission that F-054
never saw?

## Finding — there is NO projection; the emitted column IS `deepcopy(MainSS.AQglobal)`
Monolith trace (READ-ONLY `reference_main_crypto/modules/cycles/__init__.py`):
- **:2021-2027** the emitter builds `aq_single_data = {'MainSS': copy.deepcopy(globalvar_instances
  ['MainSS'].AQglobal), 'ShadowSS-AQH': copy.deepcopy(...AQH...)}`.
- **create_table_entry (~:143)** sets `entry['AQSingleData'] = aq_single_data.get('MainSS')` — the
  emitted column is a **verbatim deep copy of `MainSS.AQglobal`**, no field add/rename/delete.
- **:3858/:3865/:3874** the `DataDetailTable_new(... "tracker"/"AQlogicAC"/"AQlogicAO" ...)` calls all
  emit the **same** `MainSS.AQglobal` for the `AQSingleData` column (the flag only changes ExitType/
  conditioning, not the payload).
- `AQlogic`'s return (`resultAQ = {'MainSS':{'OA','CA'}, ...}`) is **orthogonal** — an OA/CA emit
  *condition*, not the payload. No transform sits between it and the emitted column.

And the cold harness compared `snapshot()` against **exactly** `globalvar_instances['MainSS'].AQglobal`
(`feed_compare_clean.py:333-334`) — the very object that gets deep-copied into the emitted column.

## Proof chain (the output-row payload is verified, not inferred)
1. **VALUES** (F-054): `snapshot()` == `MainSS.AQglobal`, 100% every leaf/candle/pair (modulo uuid
   F-010 + inf F-041, documented).
2. **EMISSION** (this finding): emitted `aqsingledata` column == `deepcopy(MainSS.AQglobal)`, no projection.
3. **SCHEMA** (`tests/test_output_contract.py`): `snapshot()` top-level keys == the monolith's emitted
   AQSingleData keys + ONLY the two documented LEVER-1 B-additions (`MCMR`/`MCMRByKey`).
⇒ **The emitted output-row `aqsingledata` column == System B's snapshot, on all 6 pairs. VERIFIED.**

## The three-part `aq_single_output` row — status
| Part | Source | Status |
|---|---|---|
| **`aqsingledata` (MainSS payload)** | `snapshot()` = `deepcopy(MainSS.AQglobal)` | ✅ VERIFIED (F-054 + this) |
| Passthrough cols (pk/time/crossnum/mr/mc_id/entrytype/exittype/action/route/tppdlnum/…) | forwarded from System A tracker input row (not computed by B) | Faithful by passthrough; prod Kafka wrapper not built (deployment) |
| `aqsingledataaqh` (ShadowSS-AQH) | parallel AQH-variant instance | OUT of MainSS scope (see boundary) |

## Documented boundaries (NOT part of the verified MainSS payload)
- **`aqsingledataaqh` / ShadowSS-AQH** — a separate AQH instance (same dataTemp shape); the reference
  deep-copies it but the emission projects only `['MainSS']`. System B's verified scope is the MainSS
  single story; AQH shadow is a parallel future surface.
- **MCMR on AQlogicAC/AO companion rows** — those rows' `mr` column derives from `history['MCMR']`
  (close-MR). System B EXPOSES `MCMR`/`MCMRByKey` (LEVER-1/B33) ready for the join, but the A+B
  companion-row assembler is the descoped AQ-pass territory (F-020/F-026, b28 xfail) — a System-C /
  cross-boundary step, not the MainSS payload.

## Artifact
`main_aqsingle/tests/test_output_contract.py` (3 tests, monolith-free, ~0.01s): pins the emitted-column
schema (every monolith key present; only MCMR/MCMRByKey extra; LEVER-1 defaults clean). The value-parity
gate stays `test_feed_compare_multipair.py` (cold, 6 pairs, 18 pass).

## Bottom line
The System-B refactor's **output-row contract is now closed**: the emitted `aqsingledata` payload is a
verbatim deepcopy of the exact state F-054 verified 100%. No projection layer to build or test — the
payload faithfulness is the state faithfulness. Remaining output-side work is explicitly out-of-MainSS-scope
(AQH shadow column; A+B companion-row MCMR consumption = System-C/cross-boundary).
