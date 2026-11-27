# PLAN — `new_main_aqsingle`: from-scratch clean-arch rewrite of System B (`aqsingle.py`)

> **Decision (user, 2026-07-03):** full from-scratch rewrite of System B, sourced from
> `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2105 L, READ-ONLY spec, R3/R13).
> **Independent** of the proven `main_aqsingle/` (which stays untouched as an external cross-check oracle).
> **Target repo:** `new_main_aqsingle/` (Python clean-arch, mirrors `new_main_crypto`). **Status:** Phase 0 in progress.
> Companion: `docs/SYSTEM-LINEAGE-MAP.md`, `.claude/rules/main_aqsingle.md`, existing `PLAN-REFACTOR-FULL-AQSINGLE.md`.

---

## 0. Mission & scope

Produce a clean, behaviorally-equivalent, **independent** Python port of the ENTIRE `aqsingle.py` AQ Single
Story into `new_main_aqsingle/`, faithful field-for-field across all zones (Z0/Z1/Z1.1/Z3/Z6), **without ever
importing** from `main_aqsingle/` or `main_crypto/` and **without editing the monolith** (R3/R13/G2).

- **Spec = the OLDER reference** (`reference_main_crypto/…/aqsingle.py`), NOT `reference_main_crypto2`
  (which has no `aqsingle.py`; that lineage → `new_main_crypto/aq/`). See `docs/SYSTEM-LINEAGE-MAP.md`.
- **Why from scratch (user choice):** a clean, independent second implementation — its value is that it must
  agree with BOTH the monolith AND the proven `main_aqsingle` on the cold oracle (double cross-check).

## 0A. PARITY MODEL (inherit D-007 — the authoritative gate)

Report the same THREE non-fungible numbers as `main_aqsingle` (never blended):
- **(a) warm-CSV diagnostic** (`compare_output` vs `reference_static_data_aqsingle`) — ~46–68%, structurally
  capped (F-001 warm-EMA + F-010 uuid + F-047 lossy feed). **DIAGNOSTIC ONLY, never a gate.**
- **(b) cold B-vs-monolith oracle** — **THE GATE.** Feed a persistent engine the monolith's OWN authentic
  per-candle inputs on a cold run; compare field-by-field. Two-tier: HARD (VA0num/VA2num/SVAcnt/MRFlag.cMR/
  MRFlag.nMR) = 100%; FLOOR (cCycle/DomainName/GTAtype/cMC-id/VA1num/Xpip/cMR-id) ≥ recorded floor. Excludes
  only uuid `cMC-id` (F-010) + `inf`↔`None` (F-041).
- **(c) live A→B** — informational, System-A-capped (F-035).

**Hard constraints (D-007):** keep the APRIL-faithful `is not None` gate (never the June truthiness — S65
regression). Do NOT regenerate the golden CSVs. Faithful-first: replicate branch ordering / rounding / inf
sentinels / deepcopy / datetime typing verbatim (G6).

**Triple-oracle bonus (unique to this rewrite):** `new_main_aqsingle` output must match the monolith AND
`main_aqsingle`'s output on the cold oracle — a divergence from either localizes the bug immediately.

---

## 1. Complete function inventory → target module map (all 46 defs)

Source: `aqsingle.py` (grep-verified line numbers). Legend: ✅ done · ⬜ todo · ⛔ dead.

### 1.1 `state/aq_single_state.py` — state
| fn (line) | status |
|---|---|
| `dataTemp` (41) → `data_temp()` | ✅ **DONE (P0)** — byte-identical to live monolith (test_p0_state_parity 3/3) |

### 1.2 `processors/aq_formula.py` — pure helpers (port FIRST, no deps)
| fn (line) | purpose |
|---|---|
| `AQfn` (157) | bid/ask AQ action helper |
| `SingleStory` (209) | Pre/Post zone split of AQnum |
| `MRNumCheck` (233) | MR number check |
| `AQNumCheck` (246) | AQ number / close-price check |
| `MRCEnd_data` (270) | close-MR / MCMR ("aqsingletype") |
| `round_up_two_decimals` (300) | rounding |
| `process_order` (198) | OrderFactory.process_order wrap |

### 1.3 `engine/aq_single_engine.py` — orchestrator + time/zone entry
| fn (line) | purpose |
|---|---|
| `AQlogic` (304) | AQ pass entry (per-task fan-out) |
| `process_data` (446) | per-task worker (hosts the nested fns) |
| `determine_zone_set` (477) / `determine_zone` (1673) | zone-of-timestamp |
| `setPrioTmstamp` (490) | priority timestamp |
| `timecheck` (1937) | time-window check |

### 1.4 `processors/va_processor.py` — VA counters + cycle + MR/MC lock
| fn (line): `AQSingleCycleCheck` (504), `CycleChange` (530), `AQStartValidation` (547), `SeacrhnlockIdMagCycle` (557), `VA2Validation` (575), `checkActiveMRMC` (597), `setlockIDMRMC` (1841) |

### 1.5 `processors/fra_processor.py` — FrA / SvA
| `ValidFrAPreCheck` (692), `fraSetup` (756), `FrAlogic` (767), `EZregSVAFlag` (1044), `FirstAOFrAHit` (1867) |

### 1.6 `processors/zone_processor.py` — Z0/Z2 + reset
| `Zone0A2Check` (648), `Zone02Check` (883), `resetDataGlobal` (1314) + `timecheck_reset` (1315) |

### 1.7 `processors/zone12_processor.py` — `Zone12Check` (1416)  ·  `zone3_processor.py` — `Zone3Check` (1346)

### 1.8 `processors/zone6_processor.py` — Z6 / eGVA / vGVA
| `Zone6Check` (1075) + `update_mce_counters` (1097), `seteGvAstatus` (1062), `vGVA_Flag` (991) |

### 1.9 `processors/ao_processor.py` — AO + hunt + first-hits
| `checkActiveAO` (623), `OAOCValidation` (661), `AQhuntCheck` (1053), `AnoAO` (1605), `matchAOTS` (1665), `GhostCheck` (1686), `FirstAQHShadowHit` (1700), `FirstAOeGVAHit` (1849), `FirstAOeGVA` (1861) |

### 1.10 `processors/ao_fpfa_processor.py` — Fpfa + BTSP/ATSP variants
| `Fpfa2FrA` (1050), `FirstAOFpfaHit` (1716), `IsoSafevalidation` (1624), `NVValidation` (1631), `ghostValidation` (1646) |

### 1.11 DEAD (do NOT port) — `Zone6Check_old` (1233) ⛔

**Coverage check:** 1 (state) + 7 (aq_formula) + 5 (engine) + 7 (va) + 5 (fra) + 4 (zone) + 1 (z12) + 1 (z3)
+ 3 (z6) + 9 (ao) + 5 (ao_fpfa) + 1 dead = **49 mapped** (46 top/nested + 3 nested-nested:
update_mce_counters, timecheck_reset). Every def has a home.

---

## 2. Package layout (`new_main_aqsingle/`)

```
new_main_aqsingle/
├── README.md
├── new_main_aqsingle/
│   └── aq/
│       ├── state/aq_single_state.py     ✅ data_temp()  (P0 done)
│       ├── processors/
│       │   ├── aq_formula.py            ⬜ P0 helpers
│       │   ├── va_processor.py          ⬜ P1
│       │   ├── zone_processor.py        ⬜ P2
│       │   ├── zone12_processor.py      ⬜ P2
│       │   ├── zone3_processor.py       ⬜ P2
│       │   ├── zone6_processor.py       ⬜ P2
│       │   ├── fra_processor.py         ⬜ P3
│       │   ├── ao_processor.py          ⬜ P3
│       │   └── ao_fpfa_processor.py     ⬜ P3
│       └── engine/aq_single_engine.py   ⬜ P1 seam → P4 full
├── tests/                               (TDD per phase; P0 state-parity ✅)
└── harness/                             (cold-oracle gate, adapted from main_aqsingle P4)
```
Rule: ≤400 lines/file, type hints, docstrings cite `aqsingle.py:<line>`, no `print()` (logging), immutability
where the spec allows (the spec mutates state in-place — replicate faithfully, R5 over the immutability rule).

---

## 3. Phased roadmap (each phase: TDD RED→GREEN, cold-oracle no-regression, commit note)

| Phase | Scope | Exit gate |
|---|---|---|
| **P0** | Foundation: scaffold + `data_temp()` + state-parity test | ✅ **DONE** — 3/3 vs live monolith |
| — | _current suite (S125): **2667 pass / 0 fail** — ALL 11 processors + engine, dual-oracle gated (vs live monolith AND proven main_aqsingle)_ | ✅ |
| **P1a** | `aq_formula.py` pure helpers (SingleStory, MRNumCheck, AQNumCheck, MRCEnd_data, round_up) | ✅ **DONE** — 122 grid tests vs live monolith GREEN (test_p1_aq_formula_parity) |
| **P1b** | `va_processor.py` (zones/cCycle/VA2/MR-MC/route/lock) | ✅ **DONE (S125)** — 223 dual-oracle tests GREEN (test_p1b_va_processor_parity): gate A vs main_aqsingle per-method, gate B vs live-monolith checkActiveMRMC/AO closures |
| **P2** | Zones: `zone_processor` (Z0/Z2+reset), `zone12`, `zone3`, `zone6` (+vGVA/eGVA) | ✅ **DONE (S125)** — all 4 zone processors dual-oracle GREEN (workflow resume for zone/zone6/zone12; `zone3` + zone12-fix + tests ported inline). Fix: gate-A `_state_eq` drops main_aqsingle's non-monolith augmentation keys after reset (gate B pins exact monolith state) |
| **P3** | FrA (`fra_processor`) + AO (`ao_processor`, `ao_fpfa_processor`) + variants (ghost/AQH/IsoSafe/NV) + AC (`ac_processor`) | ✅ **DONE (S125)** — `ac`(693)/`ao_fpfa`(142)/`dead_ports`(100)/`fra`/`ao`(46) all dual-oracle GREEN |
| **P4a** | Engine seam `AQSingleEngine.process` (process_data body: AO/AC/TP + zone dispatch) | ✅ **DONE (S125)** — engine-level Gate A: new engine == proven main_aqsingle engine across a multi-candle AO/AC/TP sequence (test_p4_engine_parity, 5 tests) + wiring smoke |
| **P4b** | Direct 6-pair live-monolith cold-oracle (`feed_compare_new_vs_mainaq.py`) | ✅ **DONE (S125)** — **NEW-vs-monolith = 100.00% on the D-007 gate fields, ALL 6 pairs** (2964 candles/pair, 0 engine errors), WITHOUT any flip toggle. NEW-vs-REF 64–90%/pair = main_aqsingle's production is-not-None gate diverging from the monolith (F-052); by transitivity confirms new≡monolith. See F-070. |
| **P5** | MCMR/close-MR (`aqsingletype`) + `aq_single_output` Pydantic contract freeze | ✅ **DONE (S125)** — MCMR wired engine-side (aqsingle.py:391/398; `snapshot().MCMR`/`MCMRByKey`; data_temp stays monolith-exact so P0 holds) + `AQSingleOutput` Pydantic contract (from_snapshot/to_message, System-C ready). 10 tests; suite 2677. `aqsingledataaqh`/ShadowSS-AQH remain formally out-of-MainSS (L-071). |

**✅ DEFINITION OF DONE MET (S125):** all 11 processors + engine ported; cold-oracle 100% vs the monolith on all
6 pairs (D-007 gate); `aq_single_output` contract frozen; suite 2677/0; ECC F-067→F-070.

**Port ordering rationale:** dependencies first — pure helpers (aq_formula) → state consumers (va) →
zones (consume va+state) → FrA/AO (consume zones) → full wiring → contract. Mirrors the dependency DAG.

---

## 4. Test ladder (every phase)
```bash
python3.10 -m pytest new_main_aqsingle/tests/ -q                      # L1 unit (+ P0 state-parity)
python3.10 -m pytest new_main_aqsingle/tests/test_cold_oracle.py -q   # L3 gate (from P4)
# cross-check: new_main_aqsingle output == main_aqsingle output == monolith (triple oracle)
```

## 5. Definition of Done
1. Cold-oracle (b): HARD=100%, no FLOOR below floor, all 6 pairs × full state — AND agrees with `main_aqsingle`.
2. L1 unit 0-fail; every `aqsingle.py` fn in §1 marked ✅ or ⛔.
3. `aq_single_output` Pydantic contract frozen (System-C ready).
4. ECC updated; phase reports per phase (R9).

## 6. Risk register
| Risk | Mitigation |
|---|---|
| Regressing the proven `main_aqsingle` | Independent package; never import it; use it only as read-only oracle. |
| June truthiness gate | Keep `is not None` (D-007; S65). |
| Branch-order / rounding / inf drift | Faithful-first; cite lines; test each fn vs monolith output. |
| Schema-brittle agent workflows | Author spec-map directly from grep inventory (this doc) — validated by the proven main_aqsingle layout. |
| Scope creep into System C | aqsingledataaqh / GTA-set are P5/out-of-scope; defer with a finding. |
