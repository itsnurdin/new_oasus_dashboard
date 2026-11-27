# AQ Single Story — Specification Map

> **Spec source (read-only):** `main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines)
> **Supporting spec:** `main_crypto/modules/cycles/__init__.py` lines 144–268
> **Call site:** `main_crypto/modules/cycles/__init__.py` line 3851
> **Purpose:** Port reference for `refactor_crypto/aq/engines/aq_single_engine.py`

---

## 0. Critical Test-Window Finding (for current parity harness)

In the **10-row parity windows** sampled per pair, every row's `AQSingleData` carries the **identical initial state** from `dataTemp()`. Inspection of all 6 pairs (`aeth`, `abtc`, `fxeth`, `fxbtc`, `peth`, `pbtc`) via `main_crypto/tests/harness/results/*_main_crypto.json` shows:

- `AQcnt.{PostTotal, PreTotal, VA0num, VA1num, VA2num, Xpip, FrA}` all 0
- `{vGVAFlag, VA2Flag, cMC-id, cMR-id, cCycle, DomainName, GTAtype, route.type}` all `None`/`False`

Therefore Phase 9 Session 16 (initial-state port) already achieves **~96.1% aeth parity** — parity tests don't exercise real AQ logic in their current 10-row windows. Full processor implementation (VA / Xpip / AC / AO) will not change parity scores for these windows but is needed for correctness against **future** windows (when test spans larger candle ranges or triggers AQ events).

**Implication for sequencing:** Phase B scaffolding + wiring can be delivered without parity regression in one session. Full logic port (B4–B7) is a multi-session effort; its benefits only manifest when parity windows are extended or abtc-style timestamp-divergence test data is added.

---

## 1. Entry Points

### `AQlogic()` — aqsingle.py line 303
```python
def AQlogic(
    dataindex: int,          # candle index into xlabels
    TPAction: list,          # pending take-profit actions
    orders: list,            # open orders with routes
    xlabels: list,           # datetime index
    datapoint: dict,         # current OHLC candle (c, h, l, macd, bidaskdata…)
    time_config,             # SingletonAQtimeConfig with PreAQrange/PostAQrange
    currency: str,           # e.g. "a-ethusd", "fx-btcusd", "p-btcusd"
    cTmstamp: datetime       # xlabels[dataindex]
) -> tuple[dict, list, bool]
# Returns: (results, TPAction_data, AQ_valid)
#   results keys: 'MainSS', 'ShadowSS-VA0', 'ShadowSS-AQH'
#   each -> {'OA': bool, 'CA': bool}
```

Called at `cycles/__init__.py:3851` per candle (post tracker loop, pre DataDetailTable).

### `process_data()` — aqsingle.py line 445
Per-thread dispatcher (one thread per of the 3 task streams). Receives `globalvar_instances` and `**kwargs`. Runs zone → cycle → VA → FrA / Fpfa / eGVA logic. Writes `{'OA', 'CA'}` to `results_queue`.

---

## 2. `globalvar_instances`

Module-level dict at aqsingle.py:34 (`globalvar_instances = {}`).

Populated at **every call** of `AQlogic()` (line ~355) with 3 `types.GlobalDataSingleton` instances:

| Task key       | Role                                    |
|----------------|-----------------------------------------|
| `MainSS`       | Primary AQ single story                 |
| `ShadowSS-VA0` | Shadow track validating VA0             |
| `ShadowSS-AQH` | Shadow track with `cCycle = 'Z1.1'`     |

Only `MainSS` is used downstream for `closeV2()` (line 392) and the row's `AQSingleData`. Shadow tracks produce comparison outputs but don't affect `Transferdata_tablereal`.

Each instance holds `.AQglobal = deepcopy(dataTemp())`. All per-row mutations happen on `instance.AQglobal[...]`.

---

## 3. AQ State Structure (`dataTemp()` — aqsingle.py lines 41–151)

### Counter fields — `AQcnt`
| Field             | Type    | Default |
|-------------------|---------|---------|
| `PostTotal`       | int     | 0       |
| `PreTotal`        | int     | 0       |
| `MaxCapAQSingle`  | int     | 0       |
| `VA0num`          | int     | 0       |
| `VA1num`          | int     | 0       |
| `VA2num`          | int     | 0       |
| `Xpip`            | int/None| 0       |
| `PreFrACounting`  | int     | 0       |
| `FrA`             | int/None| 0       |
| `SvA.VA`          | int     | 0       |
| `SvA.Fpfa`        | int     | 0       |
| `Fpfa.NV`         | str/None| None    |
| `Fpfa.IsoSafe`    | str/None| None    |
| `Fpfa.AQnum`      | int     | 0       |
| `Fpfa.Fpcnt`      | int     | 0       |
| `Fpfa.SVAcnt`     | int     | 0       |
| `pfa`             | int     | 0       |
| `AQ25`            | int     | 0       |

### Flag fields
`vGVAFlag`, `noVAcMCE`, `VA2Flag` (bool, default False).
`DomainAQ.{EZregFrA, XpipregSvA, EZregSVA, FSP, FpSP, PfSP, AQHFlg}` (bool, default False).

### ID tracking
`cMC-id`, `cMR-id`, `cCycle`, `MRFlag.{cMR, nMR}` (default None).

### Zone counters
`MCEPreZone`, `MCEPostZone` (int, default 0).

### Route
`route.type` (None → `'blue'` | `'pink'`), `route.Xpip2FraTime.{start, end}`, `route.VA2Time.{start, end}`, `route.cMCEtime`.

### GTA
`GTA.{single, set}` (int default 0), `GTAtype` (str/None), `SingleType`, `lockoutSingle.{PreStatus, PreTime}`.

### Domain
`DomainName` (str/None).
`DomainAQ.eGVA.{cMCEct.num.{Post, Pre}, cMCEct.{timePost, timePre}, start, end, cid, cmr, status}`.
`DomainAQ.GhostFlg.{start, end, cid, cmr, status}`.
`DomainAQ.cycleCt` (int default 0).

### FrA subtree
`FrA.Pre.VA0_ct`, `FrA.Post.Xpip_ct`, `FrA.Post.Fpfa_ct` (int default 0).

### History
`TpPdLHist` (list, default `[]`), `PrevCycleData` (default None), `setPrioTimestamp` (default None).

---

## 4. Zone Detection

### `PrePostRange(i)` — cycles/__init__.py:189
Given xlabels[i], compute `(PreAQtimeRange, PostAQtimeRange)` as `[start_dt, end_dt]` pairs:

| Candle hour window              | PreAQ range                      | PostAQ range                      |
|--------------------------------|----------------------------------|-----------------------------------|
| `Cday 17:00 ≤ t ≤ Nday 01:00`  | `[Cday 17:00, Nday 01:00]`       | `[Nday 01:00, Nday 17:00]`        |
| `Pday 17:00 ≤ t ≤ Cday 01:00`  | `[Pday 17:00, Cday 01:00]`       | `[Cday 01:00, Cday 17:00]`        |
| `Cday 01:00 ≤ t ≤ Cday 17:00`  | `[Pday 17:00, Cday 01:00]`       | `[Cday 01:00, Cday 17:00]`        |

### `determine_zone_set()` — aqsingle.py:476
```python
hour = int(timestamp_str.split(" ")[1].split(":")[0])
return "PostZone" if hour in range(0, 17) else "PreZone"    # 00:00–16:59 Post; 17:00–23:59 Pre
```

### `determine_zone()` — aqsingle.py:1673
```python
post = range(1, 17)             # 01:00–16:59 → Post
pre  = list(range(17,24)) + [0] # 17:00–00:59 → Pre
```

### Zone transitions in `AQSingleCycleCheck()` (line 503)
- `cCycle is None and CurrentZone == 'PostZone'` → Z1
- `cCycle is None and CurrentZone == 'PreZone'` → Z0
- `task == 'ShadowSS-AQH' and CurrentZone == 'PostZone'` → Z1.1
- `task in ('MainSS','ShadowSS-VA0') and cCycle in GVAZone and CurrentZone == 'PostZone' and AQcnt.Xpip is None` → Z1

Zone set: `Z0` (PreZone), `Z1`, `Z1.1` (shadow), `Z3` (Fpfa), `Z4` (pfA), `Z5` (GVA), `Z6` (eGVA).

---

## 5. VA Counter Logic

### `VA2Check` (cycles/__init__.py:144)
```python
def VA2Check(data, AQnum):
    if AQnum > 0 and data['VA2Check'] and data['route'] == 'blue':
        return True
    elif AQnum <= 0 and data['VA2Check']:
        return False
```

### `VA2Validation` (aqsingle.py:574)
Rising/falling edge on `VA2Flag`:
- `Xpip + VA1num < 10`: set `VA2Flag = False`, set `Xpip = None`, return `"invalid"`.
- `VA2Flag is False and Xpip + VA1num >= 10`: set `VA2Flag = True`; return True.
- `VA2Flag is True`: capture `VA2num = Xpip`, reset `Xpip = None`; return True.
- `PreTotal + Xpip + VA1num >= 20`: return `'eGvA'`.

### `FrA` helper (cycles/__init__.py:150)
```python
def FrA(data, AQnum, cMC, cMR):
    return (AQnum, 0) if AQnum >= 5 else (0, AQnum)   # (FrANum, NFrANum)
```

### `ResetAQGlobalPre` (cycles/__init__.py:228) / `ResetAQGlobalPost` (232)
Returns a fresh AQglobal-shaped dict (legacy structure, still used for reset semantics). Clears `Xpip=0, VA?=None, FrA=0, SvA={}, Fpfa/pfa/FpFaValue=0, cCycle=None, GTAtype=None`.

---

## 6. Xpip Logic

Reset sites: aqsingle.py lines 560, 568, 577, 583, 593, 716, 724.
- On cycle lock (`SeacrhnlockIdMagCycle`): `Xpip = None`
- On VA2 invalid / check fail: `Xpip = None`
- On VA2 capture: `VA2num = Xpip; Xpip = None`

Relationship: `Xpip` (Z0) → `FrA.Post.Xpip_ct` counter (Z1+) → potential `Fpfa` (Z3 if NV/IsoSafe classifier fires).

---

## 7. AC Logic (Auto-Close)

**Trigger:** `process_orders is not None AND timecheck() is True AND cCycle is None`
- `timecheck()` returns True when `hour in range(11, 17)` (aqsingle.py:1937).
- On trigger: emits `{task: {'OA': False, 'CA': False}}` (line 1972).
- Non-AC path (`process_orders is not None`, cycle active): runs zone checks then emits `{'OA': ..., 'CA': True}`.

## 8. AO Logic (Auto-Open)

**Trigger:** `process_orders is None AND len(tmp_orders) >= 1 AND cCycle in {Z0, Z1, Z1.1, Z3, Z6}` (line 2069).

**Sub-handlers**
- `FirstAOeGVA` (line 1861) — eGVA cMC-id update
- `FirstAQHShadowHit` (line 1700) — Z1.1 AQH-SP detection
- `FirstAOFpfaHit` (line 1716) — Fpfa NV/IsoSafe classification + Fpcnt/SVAcnt increments
- `FirstAOFrAHit` (line 1867) — FrA entry from AO path
- `FirstAOeGVAHit` (line 1849) — eGVA entry validation

Emits `{'OA': bool(FrAHitAO or FpfaHitAO), 'CA': False}` (line 2079).

---

## 9. FrA / SvA / Fpfa

- `FrAlogic` (aqsingle.py:766) — only fires when `cCycle in ('Z1','Z1.1') AND activeMRMC AND AQcnt.FrA is None`
- `fraSetup` (line 755) — increments `FrA.Pre.VA0_ct` (Z0 context) or `FrA.Post.{Xpip_ct, Fpfa_ct}` (Z1+ context).
- `NVValidation` (1631) — classifies weak/strong/Ghost based on route + Xpip.
- `IsoSafevalidation` (1624) — `'safefp'` vs `'isoregfp'`.
- `ghostValidation` (1646), `GhostCheck` (1686) — maintain `DomainAQ.GhostFlg` from `TpPdLHist`.

---

## 10. Call Site

`main_crypto/modules/cycles/__init__.py:3847-3874`:
```python
PreAQRangetimeTmp, PostAQRangetimeTmp = PrePostRange(i)
app_config = types.SingletonAQtimeConfig(
    data={'PostAQrange': PostAQRangetimeTmp, 'PreAQrange': PreAQRangetimeTmp}
)
resultAQ, tmpAQTpaction, flgAQSS = misc.aqsingle.AQlogic(
    i, TPAction, orders, xlabels, point, app_config, currency, xlabels[i]
)
data_single = misc.aqsingle.globalvar_instances
```

The row's `AQSingleData` comes from `copy.deepcopy(misc.aqsingle.globalvar_instances['MainSS'].AQglobal)` (see line 1834 pattern).

---

## 11. Key Line Index

| Handler/Function          | Lines       | Role                                               |
|---------------------------|-------------|----------------------------------------------------|
| `dataTemp()`              | 41–151      | Initial state factory                              |
| `AQfn()`                  | 157–193     | Bid/ask AQ computation per currency                |
| `process_order()`         | 198–206     | OrderFactory wrapper                               |
| `SingleStory()`           | 208–228     | Zone assignment + AQ pre/post accumulation         |
| `MRNumCheck()`            | 232–243     | MR status computation                              |
| `AQNumCheck()`            | 245–253     | AQnum validation (inf/nan guard)                   |
| `round_up_two_decimals()` | 299–300     | AQnum ceiling rounding                             |
| `AQlogic()`               | 303–411     | Main entry; spawns 3 threads                       |
| `process_data()`          | 445–2104    | Per-thread dispatcher                              |
| `determine_zone_set()`    | 476–487     | Zone classification (hours 00–16 Post)             |
| `setPrioTmstamp()`        | 489–501     | Priority timestamp                                 |
| `AQSingleCycleCheck()`    | 503–527     | Initialize cCycle                                  |
| `CycleChange()`           | 529–544     | Transition cCycle                                  |
| `AQStartValidation()`     | 546–554     | Set route type blue/pink                           |
| `SeacrhnlockIdMagCycle()` | 556–572     | Lock cMC-id/cMR-id                                 |
| `VA2Validation()`         | 574–594     | Xpip+VA1 ≥ 10 threshold                            |
| `checkActiveMRMC()`       | 596–620     | MR/MC pair still active                            |
| `checkActiveAO()`         | 622–644     | AO condition predicate                             |
| `Zone0A2Check()`          | 647–658     | Z0 VA0/VA2 logic                                   |
| `OAOCValidation()`        | 660–685     | Classify order open/close zone                     |
| `ValidFrAPreCheck()`      | 691–729     | FrA MRE2nMR pre-check                              |
| `fraSetup()`              | 755–763     | Increment FrA.Pre / FrA.Post                       |
| `FrAlogic()`              | 766–826     | FrA entry + domain classification                  |
| `Zone02Check()`           | ~1200–1400  | Z0 → Z1 transition, VA0/Xpip                       |
| `Zone12Check()`           | ~1500–1603  | Z1 logic, VA1                                      |
| `IsoSafevalidation()`     | 1624–1629   | Fpfa classification                                |
| `NVValidation()`          | 1631–1643   | weak/strong/Ghost classification                   |
| `ghostValidation()`       | 1646–1662   | PreZone Fpfa check                                 |
| `matchAOTS()`             | 1665–1671   | Order open time match                              |
| `determine_zone()`        | 1673–1684   | Zone (01:00–17:00 Post)                            |
| `GhostCheck()`            | 1686–1697   | Update DomainAQ.GhostFlg                           |
| `FirstAQHShadowHit()`     | 1700–1713   | Z1.1 AQH-SP                                        |
| `FirstAOFpfaHit()`        | 1716–1839   | Fpfa NV/IsoSafe/Fpcnt increments                   |
| `setlockIDMRMC()`         | 1841–1846   | Lock cMC-id, cMR-id, cCycle, GTAtype               |
| `FirstAOeGVAHit()`        | 1849–1859   | eGVA entry                                         |
| `FirstAOeGVA()`           | 1861–1865   | eGVA cMC-id update                                 |
| `FirstAOFrAHit()`         | 1867–1935   | FrA AO entry                                       |
| `timecheck()`             | 1937–1945   | hour ∈ range(11,17)                                |
| `Zone3Check()`            | ~1800–1900  | Z3 Fpfa processing                                 |
| `Zone6Check()`            | ~2000–2100  | Z6 eGVA processing                                 |

Plus (from `cycles/__init__.py`):

| `VA2Check`                | 144–148     | Legacy VA2 check                                   |
| `FrA`                     | 150–166     | FrA vs NFrA split                                  |
| `Fpfa` (legacy)           | 168–172     | Unused stub                                        |
| `SingleStory` (legacy)    | 175–186     | Pre/Post AQ accumulation                           |
| `PrePostRange`            | 189–226     | Pre/Post time range per candle                     |
| `ResetAQGlobalPre/Post`   | 228/232     | Reset template                                     |
| `SSRoute`                 | 243–266     | Determine blue/pink route (legacy)                 |

---

## 12. Non-Obvious Gotchas

1. **Threading is per-call, not persistent.** `globalvar_instances` is wiped and re-seeded on every `AQlogic()` call (lines 312–362). Only the final deep-copied state is observable externally — per-candle mutations accumulate because the surrounding runtime keeps the mutated dict alive between calls via module-level references.
2. **Three parallel tracks; only MainSS is written to row.** `ShadowSS-VA0` / `ShadowSS-AQH` produce results but don't reach `Transferdata_tablereal`.
3. **`Xpip is None` vs `Xpip == 0`** is a semantic distinction — checks use `is None`.
4. **`VA2Flag` is a rising/falling-edge toggle**, not a counter. Capture-on-falling.
5. **`route.type` is immutable per cycle** (set once at Z0 → Z1).
6. **`DomainName` is a per-branch label**, reassigned many times.
7. **`CurrentZone` is computed fresh each row** — not persisted.
8. **`time_config.Pre/PostAQrange` are `[start_dt, end_dt]` lists**, not tuples of datetimes; compare with `tzinfo=None`.
9. **`results_queue.put` is non-blocking.** All 3 threads join before the main path reads — order in queue is not guaranteed; use task key as identity.
10. **AQnum rounding is ceiling-to-1-decimal** (aqsingle.py:299, `round_up_two_decimals`).
11. **`process_orders is None` short-circuits** — AO path runs but results all carry initial state for subsequent reads.
12. **`lockoutSingle`, `PrevCycleData`, `setPrioTimestamp`** are declared but never mutated within aqsingle.py (placeholders).
13. **Silent `try/except` around many handlers** — failures degrade to None returns; don't assume a missing mutation means the handler didn't run.
14. **Call-site uses `deepcopy(MainSS.AQglobal)`** for row attachment (cycles/__init__.py:1834) — always deep, never shared.

---

## 13. Refactor Port Strategy

For `refactor_crypto/aq/engines/aq_single_engine.py`:

1. **State:** single instance-level `_state` dict from `AQSingleState.data_temp()`. No module globals.
2. **Per-pair isolation:** one `AQSingleEngine(pair)` per currency run; `reset()` between pairs.
3. **No threading:** port MainSS branch only. Shadow tracks are out of scope unless parity specifically requires them (current parity tests don't exercise AQ activity).
4. **No `globalvar_instances`:** replace with `self._state`.
5. **Per-candle API:** `process(row, dataindex, xlabels, time_config) -> dict` returning a deep-copy snapshot.
6. **Phased port order:** zone detection → VA counters → Xpip → FrA/AO → Fpfa/eGVA. Each in its own processor file, max ~400 lines.
7. **Port-fidelity:** preserve variable names from aqsingle.py; cite line numbers in docstrings.
