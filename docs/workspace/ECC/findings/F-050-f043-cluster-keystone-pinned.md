# F-050 — F-043 cluster KEYSTONE pinned: single Z0/TP candle, the FrAlogic branch (NOT Xpip)

**Status:** ✅ ground-truthed (S121 Phase A, cold oracle). Read-only; harness temp-diag reverted; gate 14/14.
**Repo:** main_aqsingle (System B). Implements `PLAN-F043-CLUSTER-SESSION.md` Phase A. Refines F-049.

## The keystone candle (peth, cold oracle, authentic TPAction)
`FrA`, `DomainName`, and `cMR-id` ALL first diverge at **one candle — idx 2531, 2025-05-04 20:51, Z0, TP**:

```
2523-2530 (AO,Z0):  both  FrA=None  DomainName=FSP  cMR-id=0  cMC=e1cc07   (identical)
2531 (TP,Z0):  ENGINE  FrA=0.0  DomainName=SvAFrAZone  cMR-id=4
               MONO    FrA=None DomainName=FSP         cMR-id=0
```
(cMC-id stays matched until idx 2944 → downstream, not the keystone.)

## Inputs at the keystone (captured both sides — identical)
`Xpip=8.3` (BOTH), `vGVAFlag=True` (BOTH), order `cMP=1, lMP=0`, `TpPdLData.time=2025-05-03 18:19`.
`MRNumCheck(cMP=1,lMP=0)` = `lMP+4` = **4** (spec :233-244), so cMR=4 on both.

## Mechanism (spec-derived, static read — no further run)
`Zone02Check`: `:910` skip needs `Xpip==None` → FALSE (Xpip=8.3); `:913` `elif Xpip==None` → FALSE; so BOTH
fall to **`:967 else → FrAlogic(cMR=4, AQ_data_TPOrder, activeMRMC, orders_data)`**. `AQSingleCycleCheck`
does NOT lock here (cc=False: cCycle already Z0, not None; Xpip≠None). So the cMR-id lock + DomainName change
come from **inside `FrAlogic` (aqsingle.py:767-882)** — the engine's `fra_processor.fra_logic` selects a
branch that sets `FrA=0.0`/`DomainName='SvAFrAZone'`/`cMR-id=4`, where the monolith's leaves `FSP`/`None`/`0`.

## What this RULES OUT / corrects
- **NOT the Xpip discriminator** (F-049's framing): Xpip=8.3 MATCHES on both at the keystone. The F-049
  Xpip=8.3-vs-None split at idx 2920 is DOWNSTREAM (caused by engine's wrong `SvAFrAZone` → `fra_hit`
  early-returns → Xpip never nulled). The keystone is 389 candles earlier and is a FrAlogic-branch bug.
- **NOT match_ao_ts/oaoc/Zone02Check-skip.** It is `FrAlogic` branch-selection on `(cMR=4, FrA=None,
  vGVA=True, activeMRMC=?)`.
- Genuine engine bug (cold oracle = authentic TPAction; not the F-044 warm-CSV invocation ceiling).

## Phase B — first step (precise)
1. Capture `activeMRMC` (= `checkActiveMRMC` result) at idx 2531 on BOTH sides (one targeted trace), since
   `FrAlogic` branches on it (True / 'MRE2nMR' / 'InvalidFrA' / None). If activeMRMC DIFFERS → root is
   `va_processor.check_active_mrmc` (the lock-state compare, given cMR-id=0/cMC=e1cc07 entering). If SAME →
   root is `fra_processor.fra_logic` branch logic for `(cMR=4, FrA=None)`.
2. Diff engine vs spec `FrAlogic:767-882` for that branch; TDD RED (synthetic Z0/TP, cMR=4, FrA=None,
   the keystone inputs → assert monolith outcome: FrA stays None, DomainName FSP, no cMR-id lock); faithful
   COUPLED fix (L-188 — set+reset sites); re-gate (HARD=100%, no FLOOR drop) + re-run feed_compare_clean
   (expect the whole cluster to cascade-improve: DomainName→FrA→cMR-id→GTAtype→SVAcnt→Xpip→VA1).

## PHASE B RESULT — the keystone is B26.1 VERSION DRIFT, NOT a System B bug (DO NOT FIX)
Evaluated `checkActiveMRMC` at the keystone (no fix attempted). At entry **cMR-id = 0** (both sides):
- **June monolith** (cold oracle, spec `:607/:613` gate on `cMR-id and …` = TRUTHINESS): `0` is falsy →
  all branches skip → `checkActiveMRMC` returns **None** → `FrAlogic(cMR=4, None)` no-ops → stays `FSP`/`None`/`0`.
- **Engine** (`zone_processor.check_active_mrmc`, `stored_mr is not None`, lines 65/81): `0 is not None` =
  **True** → fires → returns `MRE2nMR`/`ChangeMC` → `FrAlogic` fires → `SvAFrAZone`/`FrA=0.0`/`cMR-id=4`.

This is **exactly the B26.1 drift** (D-007 + the engine's own Session-75 comment, zone_processor.py:33-43):
the **April** monolith that generated the golden CSVs had NO truthy gate (= `is not None`); the **June**
monolith (what the cold oracle runs) uses truthiness. **System B's `is not None` is the CORRECT port to
match the April golden reference** (canonical spec, D-007 §3). The cold oracle diverges only because it
runs the drifted June monolith.

**⛔ DO NOT "fix" this.** Adopting June truthiness is the S65 change that craters golden-CSV parity
(aeth 100%→29%); D-007 forbids it. The peth Z3/Z1 Xpip/VA1 cluster residual is **documented version drift**,
already encoded in the cold-gate FLOOR (cMR-id 82 / DomainName 94 / Xpip 92 …). **System B is faithful.**

## Bottom line (cluster CLOSED for peth)
The F-043 cluster keystone (idx 2531) = `is not None` (System B / April-faithful) vs June-monolith
truthiness on `cMR-id=0` = **B26.1 version drift, not a bug**. Chain F-048→F-049→F-050 fully resolved: the
Z3/Z1 Xpip/VA1 co-failure is drift, NOT fixable without regressing the golden CSVs (S65). **4th wrong-fix
AVOIDED** (the most dangerous: −71 pts). Remaining genuine-bug surface, if any, lives on OTHER pairs/zones
not explained by this drift → find via Phase D (extend cold coverage), filtering out cMR-id-falsy drift cases.
