# PLAN — Full Refactor of `aqsingle.py` → System B (`main_aqsingle`)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> **Owner:** System B (`main_aqsingle/`). **Spec (READ-ONLY):**
> `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines). **Golden parity data:**
> `reference_static_data_aqsingle/*.csv` (6 pairs, 4,323–4,871 rows each). **Status:** Active —
> B0–B14 + LEVER-1(B33) complete; frontier = full output parity (B15/B16, zones Z1.1/Z3/Z6).
> **Last updated:** 2026-06-20 (S120). Companion: `MASTER-PROMPT-REFACTOR-FULL-AQSINGLE.md`.

---

## 0. Mission

Produce a clean-architecture, behaviorally-equivalent port of the **entire** `aqsingle.py` AQ Single
Story logic into `main_aqsingle/`, faithful to the monolith **field-for-field, all zones (Z0, Z1, Z1.1,
Z3, Z6)** — without ever modifying the monolith spec. "Done" = the **cold B-vs-monolith** oracle's
two-tier gate holds (§0A) with integrity + unit ladders green.

---

## 0A. PARITY MODEL — D-007 (READ FIRST; supersedes any "warm-CSV ≥95%" phrasing below)

> Council decision **D-007 (2026-06-23)** + **F-047** redefined System-B parity. This section is
> authoritative; older "compare_output.py is the real measure / ≥95%" lines are LEGACY — treat them per
> this model. **Report THREE non-fungible numbers, never one blended (cite which you mean):**

| # | Number | Source | Role |
|---|---|---|---|
| (a) | **warm-CSV diagnostic ~46–68%** | `compare_output.py all` (replays static CSV rows) | **DIAGNOSTIC ONLY — never a gate.** Capped by feed-reconstruction fidelity (F-047) + uuid (F-010) + warm-EMA cold-shift (F-001). |
| (b) | **cold B-vs-monolith faithfulness** ← the real "100% System B" | `test_feed_compare_parity.py` (wraps `harness/feed_compare_clean.py`) | **THE PRIMARY GATE.** Feeds a persistent engine the monolith's OWN authentic per-candle inputs on a cold run; compares field-by-field. Structural core already ~100% (F-045). |
| (c) | **live A→B pipeline** | full A→feed→B | Capped by System A's own gap (F-035, Blocker #1). Informational. |

**The cold oracle's two-tier gate (the binding "Done" criterion):**
- **HARD = 100%:** `VA0num, VA2num, AQcnt.Fpfa.SVAcnt, MRFlag.cMR, MRFlag.nMR`. Any drop = regression.
- **FLOOR (must not drop below recorded live floor):** `cCycle 99 · DomainName 94 · GTAtype 94 · cMC-id 95
  · VA1num 92 · Xpip 92 · cMR-id 82`. The residual gap to 100% is **monolith version drift (B26.1)**, NOT a
  B bug — do NOT chase it by editing B. A drop BELOW floor is the regression the guard catches.
- **Excluded by documented sanitizer:** only `mc_id`/`cMC-id` (uuid4 never reproduces, F-010) and in-memory
  `inf` ↔ serialized `None` (B34/F-041). Every other field is in scope.

**Hard constraints from D-007 (do NOT violate):**
- Keep System B's `is not None` gate (`zone_processor.py:181`). Do NOT adopt the June monolith's
  `checkActiveMRMC` truthiness gate — S65 proved it craters parity (aeth 100%→29%).
- The **April-revision** `reference_static_data_aqsingle` CSVs are the canonical spec. Do NOT regenerate
  them from the (drifted) June monolith.
- Don't tune the collision-proven-lossy warm-CSV column reconstruction to chase (a) — it's a mirage
  (L-188/L-193).
- **Live harness, not fixture-replay:** System B `process()` consumes rich TYPED inputs (e.g.
  `orders[*].orderdata.OpenTime` is a datetime that `vgva_flag` calls `.replace(tzinfo=…)` on); JSON
  replay coerces it to str and cascades (F-047). The guard uses the live in-memory feed.
- **Coverage caveat:** the cold guard currently covers peth / 11 TP-candles / 2 id_mag — a standing
  REGRESSION guard, not a "100% achieved" banner. Extending coverage (more pairs/candles) is open work.

```bash
python3.10 -m pytest main_aqsingle/tests/test_feed_compare_parity.py -q   # (b) the GATE (~16s; skips if reference_main_crypto absent)
python3.10 main_aqsingle/tests/harness/feed_compare_clean.py             # (b) full cold report
python3.10 main_aqsingle/tests/compare_output.py all                     # (a) DIAGNOSTIC only (~46-68%, NOT a gate)
```

---

## 1. Architecture position (where this fits)

```
System A (main_crypto)  →  tracker rows (action, route, mc_id, mr, tppdlnum, aqsingledata)
        │  Kafka boundary: topic aq_single_input  (CSV in testing)
        ▼
System B (main_aqsingle)  ← THIS REFACTOR
   AQSingleEngine.process(row, …) per Transferdata row → AQ Single Story
   (cCycle, VA0/VA1/VA2, Xpip, zones, AC/AO, FrA, eGVA, MCMR/close-MR)
        │  Kafka boundary: topic aq_single_output
        ▼
System C (main_aqset)  →  GTA set aggregation (6 stories → set)
```

### 1.1 Critical caveat — develop ISOLATED, not end-to-end (the A→B cap)
System B parity is **CAPPED by System A's track-creation timing** (F-035: 93.5% of "missing" end-to-end
B-rows trace to an absent A-side timestamp; System A is ~94–98% full-month, Blocker #1 open). **Therefore:**
- ✅ The April-revision `reference_static_data_aqsingle/*.csv` are the **canonical SPEC** + the input for
  the warm-CSV DIAGNOSTIC. The correctness GATE, though, is the **cold B-vs-monolith oracle** (§0A (b)) —
  both are independent of System A's gap.
- ⛔ Do NOT use end-to-end (A→feed→B→compare) as B's correctness measure now — it understates B (§0A (c)).
- The A↔B contract is a Kafka boundary: B consumes the `aq_single_input` row schema; do not invent fields.

---

## 2. Source of truth & golden data

| Resource | Role |
|---|---|
| `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 L) | **Spec — NEVER modify (R3/R13).** Every port cites its line range. |
| `reference_main_crypto/modules/cycles/__init__.py:144–268` | FrA/VA2Check/PrePostRange spec (the A-side feeders). |
| `reference_static_data_aqsingle/{amarkets,fx,poly}_{eth,btc}usd.csv` | **Golden parity reference** (real monolith output). |
| `main_aqsingle/tests/compare_output.py` | Layer-3 field-by-field parity harness. |
| `main_aqsingle/tests/integrity_check.py` | Layer-2 (47 integrity rules). |

**Reference data shape** (per `main_aqsingle/CLAUDE.md`): cCycle distribution per pair —
Z1.1 / Z0 / Z3 / Z1 / Z6 (e.g. aeth: Z1.1=1213, Z0=1019, Z3=995, Z1=591, Z6=255).

---

## 2A. TEST DATA — the 6 static golden CSVs (canonical SPEC + warm-CSV diagnostic input) ⭐

**These 6 files are the canonical System-B spec and the input to the warm-CSV DIAGNOSTIC (§0A (a),
~46–68%, NOT a gate). The pass/fail GATE is the cold B-vs-monolith oracle (§0A (b)). Both are isolated
from System A — never measure B end-to-end (§1.1). Do NOT regenerate these from the June monolith (D-007).**

| Pair | Absolute path | rows / unique-timestamps |
|---|---|---|
| fxbtc | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/fx_btcusd.csv` | 4,438 / 3,204 |
| fxeth | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/fx_ethusd.csv` | ~4,323 |
| pbtc | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/poly_btcusd.csv` | ~4,871 |
| peth | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/poly_ethusd.csv` | ~4,411 |
| abtc | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/amarkets_btcusd.csv` | ~4,465 |
| aeth | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/amarkets_ethusd.csv` | ~4,661 |

These are **READ-ONLY golden production output (R13)** — never modify/regenerate.

### 2A.1 Rows are SPARSE event rows — NOT every minute
~4,400 rows / ~3,200 unique timestamps over a **full month** (May 1 – Jun 7). A month of 1-min candles is
~43k → AQ rows ≈ **~7% of candles**. The monolith calls `AQlogic` every candle but only EMITS on AQ
activity: `AQlogicAC` (close) only `if flgAQSS`; `AQlogicAO` (open) only `if resultAQ['MainSS']['OA']`
(`__init__.py:3865/3874`). So a row = "a candle where AQ did something" (open `SA(o)/BA(o)`, close
`SA(c)/BA(c)/FSA(c)`); **multiple rows can share one timestamp** (open+close same candle).

### 2A.2 Each row carries BOTH input and golden output (28 cols) — this is why isolated testing works
- **A-side INPUT (golden System-A tracker fields — fed to the engine):** `crossnum, mr, mc_id, action,
  formula, route, tppdlnum, tppdltime, open, close, bid, ask, macd, signal, mdl, pdl, mdh, pdh, ms_cbs_tppdl,
  cross_data`.
- **B-side OUTPUT (golden AQ Single Story — the parity TARGET):** `entrytype` (SA(o)/BA(o)/…), `exittype`
  (SA(c)/BA(c)/FSA(c)/…), `aqnum, aqgtatype`, **`aqsingledata`** (the payload: cCycle, VA0/VA1/VA2, Xpip,
  zone, DomainName, GTAtype, MCMR/close-MR, …), `aqsingledataaqh`.
- Because the A-side columns ARE the correct (golden) System-A output, feeding them and comparing the
  B-side output is a **pure System-B test, independent of System A's gap (Blocker #1 bypassed).**

### 2A.3 How the harness uses them (already wired)
`compare_output.py` (`:475`) does exactly this: reads each CSV row (DictReader), feeds the A-side fields to
`AQSingleEngine.process(...)`, and compares the engine's output to the B-side golden columns field-by-field.
Same timestamp = one production candle (engine fires once; rows share it).

```bash
python3.10 main_aqsingle/tests/compare_output.py all      # all 6 pairs
python3.10 main_aqsingle/tests/compare_output.py fxbtc    # one pair (paths resolved by pair name)
```

### 2A.4 ⚠️ Warm-start nuance (cold engine vs mid-cycle CSV)
The CSV often STARTS MID-CYCLE (row 0's `aqsingledata` already has cCycle/cMC-id — the production engine ran
continuously before the snapshot). Our engine starts COLD (`data_temp()`), so the first rows can diverge
purely from missing warm state. `compare_output.py` has `seed_from_ref` to warm-start `engine._state` from
row 0. **When reading parity numbers, account for this** — early-row mismatches may be warm-start artifacts,
not logic bugs. Pin the FIRST GENUINE logic divergence (a mid-stream cCycle/VA flip), not row-0 noise.

---

## 3. Complete coverage map — every `aqsingle.py` function → port module → status

> Legend: ✅ ported+tested · 🟡 partial / needs parity-verify · ⛔ deferred (out of System-B-now scope).
> Status reflects S120 (838 tests). Re-verify each cell against `compare_output.py` before trusting.

### 3.1 Top-level (module scope)
| `aqsingle.py` fn (line) | Purpose | Port module | Status |
|---|---|---|---|
| `dataTemp()` (41) | AQ state init | `aq/state/aq_single_state.py` (`data_temp`) | ✅ |
| `AQfn` (157) | AQ bid/ask action helper | `aq/processors/` (AQ helpers) | 🟡 verify |
| `process_order` (198) | OrderFactory.process_order wrap | engine `process_orders` path | ✅ |
| `SingleStory` (209) | Pre/Post zone split of AQnum | engine `_single_story` | ✅ |
| `MRNumCheck` (233) | MR number check | `aq/processors/aq_formula.py` | 🟡 verify |
| `AQNumCheck` (246) | AQ number / close-price check | `aq/processors/aq_formula.py` | 🟡 verify |
| `MRCEnd_data` (270) | **close-MR / MCMR ("aqsingletype")** | `aq_formula.mrc_end_data` + engine MCMR (LEVER-1/B33) | ✅ wired+exposed |
| `round_up_two_decimals` (300) | rounding | `aq_formula.round_up_one_decimal` | ✅ |
| `AQlogic` (304) | **AQ pass entry** (per-task fan-out) | `AQSingleEngine.process` | ✅ orchestrator |
| `process_data` (446) | per-task worker (hosts §3.2) | engine body + processors | 🟡 (see §3.2) |

### 3.2 `process_data` nested functions (the bulk of the logic)
| fn (line) | Purpose | Port module | Status |
|---|---|---|---|
| `determine_zone_set` (477) / `determine_zone` (1673) | zone-of-timestamp | `zone_processor` | ✅ |
| `setPrioTmstamp` (490) | priority timestamp | `zone_processor` / state | 🟡 |
| `AQSingleCycleCheck` (504) | cCycle init/transition | `va_processor.init_ccycle` | ✅ |
| `CycleChange` (530) | cCycle change | `va_processor` | ✅ |
| `AQStartValidation` (547) | AQ start gate | `va_processor` | 🟡 |
| `SeacrhnlockIdMagCycle` (557) | lock id_mag→cycle | `va_processor.lock_ids` | ✅ |
| `VA2Validation` (575) | VA2 counter validation | `va_processor` (VA2) | 🟡 verify |
| `checkActiveMRMC` (597) | active MR/MC | `va_processor` / state | ✅ |
| `checkActiveAO` (623) | active AO | `ao_processor` | ✅ |
| `Zone0A2Check` (648) | Z0 A2 | `zone_processor` | 🟡 |
| `OAOCValidation` (661) | OA/OC validation | `ao_processor` | 🟡 |
| `ValidFrAPreCheck` (692) | FrA pre-check | `fra_processor` | ✅ |
| `fraSetup` (756) / `FrAlogic` (767) | **FrA logic** | `fra_processor` | ✅ (parity-verify) |
| `Zone02Check` (883) | **Z0/Z2 check** | `zone_processor` / `zone12_processor` | 🟡 |
| `vGVA_Flag` (991) | vGVA flag | `zone6_processor` / state | 🟡 |
| `EZregSVAFlag` (1044) / `Fpfa2FrA` (1050) | eGVA-reg / Fpfa→FrA | `fra_processor` / `ao_fpfa_processor` | 🟡 |
| `AQhuntCheck` (1053) | AQH hunt | `ao_processor` | 🟡 |
| `seteGvAstatus` (1062) | eGVA status | `zone6_processor` | 🟡 |
| `Zone6Check` (1075) | **Z6 / eGVA** | `zone6_processor` | 🟡 **parity frontier** |
| `Zone6Check_old` (1233) | legacy Z6 | — (dead) | ⛔ dead |
| `resetDataGlobal` (1314) | reset on cMCE | `zone_processor` / state | 🟡 |
| `Zone3Check` (1346) | **Z3** | `zone3_processor` | 🟡 **parity frontier** |
| `Zone12Check` (1416) | **Z1 / Z1.1 / Z2** | `zone12_processor` | 🟡 **parity frontier** |
| `AnoAO` (1605) | Ano-AO real action | `ao_processor` | 🟡 |
| `IsoSafevalidation` (1624) / `NVValidation` (1631) / `ghostValidation` (1646) | BTSP/ATSP variants | `ao_processor` / `ao_fpfa_processor` | 🟡 |
| `matchAOTS` (1665) / `GhostCheck` (1686) | AO timestamp match / ghost | `ao_processor` | 🟡 |
| `FirstAQHShadowHit` (1700) | AQH shadow first-hit | `ao_processor` | ✅ |
| `FirstAOFpfaHit` (1716) | Fpfa first-hit | `ao_fpfa_processor` | ✅ |
| `setlockIDMRMC` (1841) | lock MR/MC | `va_processor` | 🟡 |
| `FirstAOeGVAHit` (1849) / `FirstAOeGVA` (1861) | eGVA first-hit | `zone6_processor` / `ao_processor` | 🟡 |
| `FirstAOFrAHit` (1867) | FrA first-hit | `fra_processor` | 🟡 |
| `timecheck` (1937) | time-window check | engine / `zone_processor` | ✅ |

**Read:** the SKELETON is largely ported (every function has a home; 838 unit tests green). The remaining
work is **output PARITY** — confirming each ported path emits values matching `reference_static_data` across
all zones/pairs — not greenfield porting.

---

## 4. Scope boundaries (what is IN vs OUT for System B now)

- **IN (System B owns):** the full AQ Single Story — cCycle, VA0/VA1/VA2, Xpip, all zones (Z0/Z1/Z1.1/
  Z3/Z6), AC/AO, FrA/SvA, eGVA + DomainAQ counters, ghost/AQH/IsoSafe/NV variants, and the **close-MR /
  MCMR ("aqsingletype")** (LEVER-1 done — `state["MCMR"]`/`MCMRByKey`).
- **OUT (deferred / other systems):**
  - **Collection / AQ Set Story** (GTA set aggregation across 6 stories) → **System C** (`main_aqset`).
  - The AQ-position **close-row fusion into System A's tracker row** (F-020 A+B combine) — a cross-boundary
    join; System B exposes MCMR, the join is System-C/integration work, not part of this refactor.
  - System A's track-creation gap (Blocker #1) — separate effort; only caps end-to-end measurement.

---

## 5. Phased roadmap

> Each phase: TDD first, all 4 validation layers green before "done", commit, update ECC. Gates are HARD.

### Phase P0 — Baseline truth (do FIRST, ~0.5 session) ✅ DONE (S121)
The `main_aqsingle/CLAUDE.md` status table is from Session 44 (stale). **Establish the real current
baseline:** run `compare_output.py all` and record **per-zone, per-pair** field-match %. Output: a fresh
parity table (the true starting point). No code.

**P0 RESULT (S121) — true baseline (compare_output.py all, exact-row %):**
aeth 50.1 · abtc 43.6 · peth 44.6 · pbtc 40.1 · fxeth 36.4 · fxbtc 45.7.
NOTE: the Session-44 claim "engine produces only Z0/Z1" is OBSOLETE — the engine now emits all zones;
the gap is **field-level**, not missing-zone.

**P0 leverage ordering** (single-field-only "pure" rows = become exact if ONLY that field fixed; via
`/tmp/cooccur.py`): `AQcnt.Xpip` (462 peth / 378 fxbtc) ≫ `AQcnt.Fpfa.SVAcnt` (193/133) >
`AQcnt.FrA` (103/42) > `GTAtype` / `cMC-id` / `cMR-id` / `MRFlag.cMR+nMR`. **cCycle is NOT the top
lever** (only 8–12% of rows; ~32% co-occurrence with the field diffs → the big fields are *independent*
of zone). This **reorders the plan**: attack the independent counter/serialization roots (P2-class) by
leverage FIRST, not zones (P1). Discipline: track absolute single-field counts, not the % ratio (L-192).

**P0 fix #1 (B34) — Xpip `inf→None` output serialization (see F-041):** the #1 lever. Monolith faithfully
sets `Xpip=inf` (aqsingle.py:1194/1207/1212/1311/1450); production serializes it to `None` (golden CSVs
never contain `inf`). `snapshot()` now sanitizes non-finite floats→None (OUTPUT only; live state keeps the
`inf` VA2 sentinel). Zero-regression by construction. **Result:** aeth 50.1→**68.4**, abtc 43.6→**53.1**,
peth 44.6→**55.1**, pbtc 40.1→**47.8**, fxeth 36.4→**46.4**, fxbtc 45.7→**54.2** (avg **+10.75**).
L1 838→844 / 0 fail; L2 47/47. Commit `f4369e7` (main_aqsingle nested repo, pushed).

**Post-B34 leverage (next roots):** `AQcnt.Fpfa.SVAcnt` (193 peth/133 fxbtc/57 aeth) · `cMC-id`
(183 fxbtc/75 aeth/52 peth) · `GTAtype` (97 aeth/58 fxbtc) · `AQcnt.FrA` (107 peth/66 aeth) ·
`{MRFlag.cMR,MRFlag.nMR}` 2-field cluster (209 aeth/166 peth — one root fixes both) ·
`AQcnt.PreTotal` (129 fxbtc). Plus the biggest CASCADE: engine Z1.1/cMCELanding vs ref Z3/SvAFpZone.

### Phase P1 — Zone output parity: Z1.1 / Z3 / Z6 (the frontier; multi-session)
The biggest gap. For each zone, in order of reference frequency (Z1.1 → Z3 → Z6):
1. Diff the engine's emitted cCycle/VA/zone fields vs `reference_static_data` for that zone (per pair).
2. Bisect the earliest divergence to the responsible `process_data` nested fn (§3.2 map).
3. Read the exact `aqsingle.py` lines; TDD a scenario; fix the port faithfully; re-measure.
4. Gate: that zone's field-match % rises with NO regression to Z0/Z1 or other pairs.
- **Deliverable:** Z1.1, Z3, Z6 each ≥ threshold across all 6 pairs.

### Phase P2 — Counter & flag parity (VA0/VA1/VA2, Xpip, FrA, vGVA, DomainAQ)
Verify the numeric counters and flags match per row (not just cCycle). Bisect mismatches to
`va_processor` / `fra_processor` / `zone6_processor` and fix faithfully.

### Phase P3 — AC/AO + variant parity (AnoAO, ghost, AQH, IsoSafe, NV, eGVA first-hits)
Verify the AC/AO trigger rows + the BTSP/ATSP variant flags match. These are the long tail.

### Phase P4 — MCMR/close-MR consumption + emission-row assembly
LEVER-1 exposes MCMR in the snapshot. Build the close-row assembly (the "aqsingletype" column in the
output contract) and verify against reference. (Coordinate the A+B fusion with System C if needed.)

### Phase P5 — Full-suite parity + Kafka contract finalization
All zones/pairs at threshold; integrity 47/47; timestamp parity; finalize the `aq_single_output` Pydantic
contract for System C; deployment checklist (`docs/ECC/DEPLOYMENT-CHECKLIST.md`).

---

## 6. Test ladder (R12 — run every session; all 4 layers)

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
# L1 unit
python3.10 -m pytest main_aqsingle/tests/ -q -p no:cacheprovider
# L2 integrity (47 rules)
python3.10 main_aqsingle/tests/integrity_check.py
# L3 THE GATE — cold B-vs-monolith faithfulness (D-007 number (b); ~16s; skips if reference absent)
python3.10 -m pytest main_aqsingle/tests/test_feed_compare_parity.py -q
# L4 DIAGNOSTIC ONLY — warm-CSV (D-007 number (a), ~46-68%, NOT a pass/fail gate)
python3.10 main_aqsingle/tests/compare_output.py all      # or <pair>
```
**Current baseline (S120/S121):** L1 = 838 passed / 1 skipped / 7 xfailed / 0 failed; L2 = 47/47;
L3 cold guard = 14/14. A session ending with red L1/L2/L3 = PARTIAL/BLOCKED (never report success).

---

## 7. Parity targets (Definition of Done) — per D-007 §0A

- **PRIMARY GATE (b) — cold B-vs-monolith two-tier (`test_feed_compare_parity.py`):** HARD fields
  (VA0num/VA2num/SVAcnt/MRFlag.cMR/MRFlag.nMR) = **100%**; FLOOR fields (cCycle/DomainName/GTAtype/cMC-id/
  VA1num/Xpip/cMR-id) **≥ their recorded floor** (the residual gap to 100% is monolith version drift B26.1,
  not a B bug). Sanitizer excludes only uuid + inf↔None.
- **DIAGNOSTIC (a) — warm-CSV (`compare_output.py`):** track for feed-fidelity insight; **NOT a target**
  (~46–68% is expected/capped — F-001/F-010/F-047).
- **No regression:** any fix must keep HARD=100% and no FLOOR field below floor (re-run the cold guard).
- **Coverage extension:** widen the cold oracle beyond peth/11-TP-candles/2-id_mag (open).

---

## 8. Risk register & discipline

| Risk | Mitigation |
|---|---|
| Bending tests to "go green" | Fix implementation, not tests — UNLESS provably wrong vs spec (then document, like F-039). |
| Approximating spec state the port lacks (cf. F-036 AddMaxcap1) | **L-193:** verify the monolith's discriminating STATE exists in the port before keying a fix on it. |
| Net-positive that hides regressions | Check NEWLY-broken rows, not just net % (L-193). |
| Rogue/over-eager sub-agents (INC-002) | Code work in-loop; read-only investigation via tool-restricted `Explore`/`Plan` agents only (L-194). |
| Editing the monolith spec | NEVER (R3/R13). All learning via read-only + tests. |
| `main_aqsingle` importing `main_crypto/aq/` | FORBIDDEN (R10 main_aqsingle). Standalone package. |
| Mistaking end-to-end for B parity | Measure against `reference_static_data` (isolated), per §1.1. |

**Non-negotiables (R1–R14 + main_aqsingle CLAUDE.md):** Claude commits, never co-author (R1); docs under
`docs/`/mirror (R2/R10); monolith READ-ONLY (R3/R13); no secrets/.env (R4); behavioral equivalence (R5);
no destructive ops (R7); ECC every session (R8/R11); phase reports (R9); test ladder (R12); TDD always;
no `print()` (use logging); type hints; docstrings cite `aqsingle.py` lines; ≤400 lines/file.

---

## 9. Tooling (built, reusable)

- `compare_output.py` (L3 parity, 42K), `integrity_check.py` (L2), `compare_emission_timestamps.py` (L4).
- `aq/processors/code_path.py` + `trace_log.py` — per-candle detection-path recorder (`docs/CODE-PATH-SCHEME.md`).
- Per-zone diff: extend `compare_output.py` with `--zone <Z>` slicing if not present (P0 deliverable).

---

## 10. Definition of Done (the whole refactor)

1. **Cold B-vs-monolith gate (§0A (b)):** HARD fields = 100%; no FLOOR field below floor; coverage extended
   beyond the current peth/11-TP-candles/2-id_mag (the warm-CSV diagnostic is reported, never gated).
2. L1 (unit) 0 failed; L2 (integrity) 47/47; L3 cold guard green.
3. Every `aqsingle.py` function in §3 marked ✅ (ported + cold-faithful) or ⛔ (documented deferral).
4. `aq_single_output` contract finalized (Pydantic) for System C; deployment checklist green.
5. ECC updated: PROGRESS, planning, findings, phase reports; docs mirror current.
