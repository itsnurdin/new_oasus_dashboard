# Atlas: routes_c3c4buy_sling_mrce

**Region:** C3Buy/C4Buy route-buy builders, sling qualify functions, MRCEnd.
**Port target:** `new_main_crypto` (clean-architecture rewrite).
**Status:** READ-ONLY spec — do NOT modify reference sources.

---

## 1. Source Files and Exact Line Ranges

| File | Lines | Scope |
|------|-------|-------|
| `modules/cycles/misc/C3Buy.py` | 1–31 (full) | `C3Buy()`, `TPRoute()` |
| `modules/cycles/misc/C4Buy.py` | 1–4 (imports); 280–422 (route-buy helpers); 462–808 (magnetic_route full); 808–919 (utility: Lowest/Highest/invertion/MPdouble*) | IN-SCOPE — see §2. Table helpers 5–253 are a separate atlas region. **EXCLUDE 423–461** (AQfn_eth/AQfn_btc) |
| `modules/cycles/sling/__init__.py` | 1–19 (full) | `slingType()`, `qualify()`, `qualifyC6()`, `qualifyC2()` |
| `modules/cycles/sling/sling_C3_Mdl_HL_lt_SR.py` | 1–45 (full) | `C3()`, `tp()` for HL variant |
| `modules/cycles/sling/sling_C3_Mdl_LL_lt_SR.py` | 1–54 (full) | `C3()`, `tp()` for LL variant |
| `modules/cycles/__init__.py` | 1928–1962 | `MRCEnd()` definition |
| `modules/cycles/__init__.py` | 1674–1692 | `magObj()`, `magRRF01()`, `InitCap()` — adjacent context |
| `modules/cycles/__init__.py` | 3347, 3364, 3370 | System-A call sites for MRCEnd (load-bearing for MR column) |
| `modules/cycles/__init__.py` | 4043, 4096 | AQ-pass call sites — EXCLUDED (System-B boundary) |

---

## 2. Table Helpers in C4Buy.py (Separate Atlas Region — Note Only)

Lines 5–253 contain: `tableinfo()`, `routecheck()`, `tableTransfer()`, `dataTransferDetail()`,
`closeAction()`, `tableTransferCombine()`, `tableTransfer2()`. These are a distinct atlas region
(row-assembly / table formatting). They are imported and used at tracker-emission sites throughout
`__init__.py`. Do NOT port them in this region — only document the route-buy builders.

---

## 3. Public Functions / Classes

### 3.1 `misc/C3Buy.py` — C3 Magnetic-Route Entry Decision

#### `C3Buy(PdH2nd, C3PdL, C1PdL, C2PdL, sr: SRManager) -> bool | None`
- **Lines:** 4–18
- **Args:**
  - `PdH2nd`: dict with keys `'C1'`, `'C2'` — each a list of floats; value `1` = positive 2nd cross, `0.1` = negative.
  - `C3PdL`, `C1PdL`, `C2PdL`: floats — candle PdL values for C3, C1, C2.
  - `sr`: `SRManager` — SR state object.
- **Returns:** `True` if entry allowed; `None` (implicit) otherwise.
- **Behavior (branch order is critical — must be exact):**
  1. Compute `nS60 = sr.getPercentage(0.6, True)`.
  2. Compute `AllPdHN = all(i == 0.1 for i in PdH2nd['C1'] + PdH2nd['C2'])` — all negative 2ndC.
  3. Compute `C12nP = all(i == 1 for i in PdH2nd['C1'])` — all positive 2ndC in C1 window.
  4. Compute `C22nN = all(i == 0.1 for i in PdH2nd['C2'])` — all negative 2ndC in C2 window.
  5. `mSR = sr.mainSR`.
  6. Branch order (each branch falls through if not taken):
     - **Branch A** (`C3PdL > mSR`): if `C1PdL < mSR and C2PdL < mSR` → `return True`.
     - **Branch B** (`elif AllPdHN`): if `C3PdL < nS60` → `return True`.
     - **Branch C** (`elif C12nP and C22nN`): if `C3PdL < nS60` → `return True`.
- **Globals read:** none (pure function).
- **Non-obvious:**
  - `PdH2nd['C1'] + PdH2nd['C2']` is list concatenation.
  - The `elif` chain means B and C are only checked when A's guard (`C3PdL > mSR`) is false.
  - In production, the result at line 4388 is computed but ALWAYS followed by `None` (the open tracker call is **commented out at 4390**). `C3Buy()` is invoked as a condition but the branch body is a no-op. Port faithfully — the call happens, the result is discarded.

#### `TPRoute(CROSS, CPdH, sr: SRManager) -> TrackEnum`
- **Lines:** 21–31
- **Args:**
  - `CROSS`: cross polarity (`1` = positive 1stC, else negative).
  - `CPdH`: float — current candle PdH.
  - `sr`: `SRManager`.
- **Returns:** one of `TP_ON_NEXT_2ND`, `TP_ON_NEXT_NEXT_2ND`, `TP_ON_NEXT_2ND_CROSS_3X` (the last is dead — commented out).
- **Behavior:**
  - `nS25 = sr.getPercentage(0.25, True)`.
  - `mSR = sr.mainSR`.
  - If `CROSS == 1`:
    - `CPdH > nS25` → `TP_ON_NEXT_2ND`.
    - else → `TP_ON_NEXT_NEXT_2ND`.
  - else → `TP_ON_NEXT_2ND` (non-positive cross always returns `TP_ON_NEXT_2ND`).
- **Call site:** `__init__.py:2118` — gated on `j._for == C3_MISC_TP_ROUTE and j.cycle == MISC_C3_BUY and CROSS in sC`.
- **Non-obvious:** The commented-out `TP_ON_NEXT_2ND_CROSS_3X` branch (for `CPdH > mSR`) must remain commented — do not resurrect it.

---

### 3.2 `sling/__init__.py` — Sling Pattern Qualification

All functions are stateless pure functions; no globals read/written.

#### `slingType(C1MdL, C2MdL, C3MdL) -> int | None`
- **Lines:** 5–10
- **Returns:** `SLING_MDL_HL` (0x07) or `SLING_MDL_LL` (0x06) or `None`.
- **Truth table:**
  ```
  C1MdL < C2MdL   AND   C3MdL > C2MdL   →  SLING_MDL_HL
  C1MdL < C2MdL   AND   C3MdL <= C2MdL  →  SLING_MDL_LL
  C1MdL >= C2MdL                         →  None (implicit)
  ```

#### `qualify(C3MdL, C4MdL, C5MdL=None) -> bool`
- **Lines:** 12–13
- **Signature:** `qualify(C3MdL, C4MdL, C5MdL=None) -> bool`
- **Behavior:**
  - With `C5MdL` provided: `C3MdL >= C4MdL >= C5MdL` (chained comparison, Python semantics).
  - Without `C5MdL`: `C3MdL >= C4MdL`.
- **Call sites in `__init__.py`:**
  - Line 1688 (`InitCap`): `sling.qualify(C3['mdl']['macd'], C4['mdl']['macd'])` — 2-arg.
  - Line 1702 (`DoubleTrack`): `sling.qualify(C3['mdl']['macd'], C4['mdl']['macd'], C5['mdl']['macd'])` — 3-arg.
  - Line 4523 (status 9 / C5 1stC): `sling.qualify(C3['mdl']['macd'], C4['mdl']['macd'], C5['mdl']['macd'])` — 3-arg.
- **Input:** `MdL` is the MACD value at the low candle (not the literal mdl price).

#### `qualifyC6(C3MdL, C4MdL, C5MdL, C6MdL=None) -> bool`
- **Lines:** 15–16
- **Behavior:**
  - With `C6MdL`: `C3MdL >= C4MdL >= C5MdL >= C6MdL`.
  - Without: `C3MdL >= C4MdL >= C5MdL`.
- **Call sites:**
  - Line 720: `sling.qualifyC6(C3['mdl']['macd'], C4['mdl']['macd'], C5['mdl']['macd'], C6['mdl']['macd'])` — 4-arg, inside `DoubleTrack` F03 sub-branch, `status in (12, 11)`.
  - Line 4624 (status 11 / C6 1stC): 4-arg.

#### `qualifyC2(C2MdL, C3MdL=None, C4MdL=None) -> bool`
- **Lines:** 18–19
- **Behavior (NOTE — there is a likely typo in the source; port verbatim):**
  - `C3MdL is not None` → `C2MdL >= C4MdL` (uses C4MdL when C3MdL is provided — non-obvious).
  - `C3MdL is None` → `C2MdL >= C3MdL` (uses C3MdL as second operand; unreachable safely).
  - Port the exact source logic, do not "fix" it.
- **Call sites in `__init__.py`:** Not found in active code (no grep hits outside commented-out blocks).

---

### 3.3 `sling/sling_C3_Mdl_HL_lt_SR.py` — Sling HL Variant

Module used when `slingType()` returns `SLING_MDL_HL`. Both functions are **imported but not directly used in `__init__.py` active code** — they are referenced via the `sling` namespace for potential dispatch.

#### `C3(sr, C3MdlHL, C4MdlLL, C5MdlLL, C1Pdl, C2Pdl, C3Pdl, C4Pdl, C5Pdl, C5_First_Cross, ALL_SHORT_TP_OCCURED) -> TrackEnum | None`
- **Lines:** 6–18
- **Args:** `sr: SRManager`; all others: floats / bools.
- **Behavior (priority — first match wins):**
  1. `C3MdlHL < mSR and C4MdlLL < mSR and C5MdlLL < mSR` → `BUY_ON_C5_FIRST_CROSS` (highest priority).
  2. Else if all PdL conditions `< nS50`: if `C5_First_Cross and not ALL_SHORT_TP_OCCURED` → `VOID_C5_BUY`.
  3. Else (i.e., any PdL >= nS50) → `SHORT_VIA_PDL_PDH_RULE`.
- **Non-obvious:** The second branch body uses the same condition twice (lines 14–14 duplicate). Port verbatim.

#### `tp(BUY_ON_C5_FIRST_CROSS, SHORT_ON_C4_IMMEDIATE_MACDp_OR_BPR, SHORT_ON_C5_IMMEDIATE_MACDp_OR_BPR, signal, MACD_ENTERS_AND_LEAVES_POSITIVE_VALUE, BPR_ENTRY, C5_NEGATIVE_SECOND_CROSS, NEXT_SECOND_CROSS_NEGATIVE) -> TrackEnum | None`
- **Lines:** 20–34
- **Returns:** TP route constant or `None` (falls off end of function in some branches).
- **Branch order:**
  1. `BUY_ON_C5_FIRST_CROSS` → `TP_ON_C5_MACDp_CROSS_3X`.
  2. `SHORT_ON_C4_IMMEDIATE_MACDp_OR_BPR` → `TP_ON_NEXT_C3_FIRST_CROSS`.
  3. `SHORT_ON_C5_IMMEDIATE_MACDp_OR_BPR`:
     - `signal < 0 and MACD_ENTERS_AND_LEAVES_POSITIVE_VALUE` → `SHORT_ON_MACDm_REENTRY`.
     - `BPR_ENTRY and C5_NEGATIVE_SECOND_CROSS and NEXT_SECOND_CROSS_NEGATIVE` → `SHORT_ON_NEXT_NEGATIVE_SECOND_CROSS`.
  4. `else` (on the `if SHORT_ON_C5…` branch) → `TP_ON_NEXT_C3_FIRST_CROSS`.
- **Non-obvious:** The `else` at line 33 is attached to the `if SHORT_ON_C5…` block, not the innermost conditions. It fires when `SHORT_ON_C5_IMMEDIATE_MACDp_OR_BPR` is falsy.

---

### 3.4 `sling/sling_C3_Mdl_LL_lt_SR.py` — Sling LL Variant

Used when `slingType()` returns `SLING_MDL_LL`.

#### `C3(C1PdL, C2PdL, C3PdH, C3PdL, C4PdL, CPdL, CPdH, Tw1_Tw2_Delay, PERCENT_BUY, pure_tw2_delay, sr: SRManager) -> TrackEnum | None`
- **Lines:** 4–28
- **Globals/SR reads:** `sr.getPercentage(0.5, True)` → `nS50`; `sr.getPercentage(0.4, False)` → `nR40`; `sr.mainSR` → `mSR`; `sr.nextS` → `nS`.
- **Key dependency:** calls `imm_bpr_shrt_rule(1, 2, C3PdH, nR40)` — defined in `modules/types.py:377` (not in this file; imported via `from ...types import *`).
- **Behavior:**
  1. Compute `PdL_PdH_RuleBreak`:
     - `True` if `CPdL < nS50` OR `max(CPdH, C1PdL) > nR40`.
  2. If `C4PdL` (truthy):
     - `C3PdL < mSR and C3PdH < mSR and nS < C4PdL < mSR and not PdL_PdH_RuleBreak` → `BUY_ON_C4_FIRST_CROSS`.
     - `PdL_PdH_RuleBreak and not (Tw1_Tw2_Delay or PERCENT_BUY) and C4PdL > nS and imm_bpr_shrt_rule(1, 2, C3PdH, nR40)==1` → `SHORT_ON_IMMEDIATE_C4_MACD_PLUS_CROSS_OR_BPR`.
     - `C1PdL > nS50 and C2PdL > nS50 and C3PdL > nS50 and C4PdL > nS50` → `BUY_ON_C4_FIRST_CROSS`.
  3. Else (C4PdL falsy):
     - `C3PdL > nS50 and C3PdL < mSR and PdL_PdH_RuleBreak and imm_bpr_shrt_rule(1, 2, C3PdH, nR40)==1` → `SHORT_ON_IMMEDIATE_C3_MACD_PLUS_CROSS_OR_BPR`.
     - `C3PdL < nS50 and pure_tw2_delay and PdL_PdH_RuleBreak and imm_bpr_shrt_rule(1, 2, C3PdH, nR40)==1` → `SHORT_ON_IMMEDIATE_C3_MACD_PLUS_CROSS_OR_BPR`.

#### `tp(C3PdH, C4_BUY, C3Short, C4Short, sr: SRManager) -> TrackEnum | None`
- **Lines:** 30–54
- **SR reads:** `sr.getPercentage(0.4, False)` → `nR40`.
- **Behavior:**
  1. `C4_BUY`:
     - `C3PdH > nR40` → `TP_ON_MACD_PLUS_CROSS_1X`.
     - else → `TP_ON_MACD_PLUS_CROSS_3X`.
  2. `C3Short` (after C4_BUY false) → `TP_ON_NEXT_C3_1ST_CROSS_OR_CURRENT_C4_1ST_CROSS`.
  3. `C4Short` → `TP_ON_NEXT_C3_1ST_CROSS_OR_CURRENT_C5_1ST_CROSS`.
- **Note:** Multiple commented-out branches present; do not port them.

---

### 3.5 `C4Buy.py` — Route-Buy Helpers (IN SCOPE, lines 280–422)

These are helpers consumed inside the magnetic-route management blocks. They do NOT emit rows directly but supply inputs to tracker construction.

#### `magroute(TpPdL, max_boxes, data: dict={}) -> dict`
- **Lines:** 280–299
- **Behavior:** Iterates `max_boxes` downward computing route metadata.
  - `max_boxes == 1`: `n2ndC = 1 if data['Cross'][str(TpPdL)]['n2nC'] == 0.1 else 2`.
  - `max_boxes == 2`: `n1stC = 1 if data['nPdL'][str(TpPdL)] > data['TpPdL'][str(TpPdL)] else 2`.
  - `max_boxes == 3`: `nn2ndC = 1 if data['Cross'][str(TpPdL)]['n2nC'] == 0.1 else 2`.
  - `max_boxes == 4`: decrements only (no-op, `nn1stC` not computed yet).
- **Returns:** dict with computed route fields. Note: uses mutable default arg `data: dict={}` — but never mutated, so safe.

#### `BBB(C4PdL, close) -> bool`
- **Lines:** 301–302
- **Behavior:** `C4PdL - 0.0001 >= close`. The exact threshold `0.0001` is critical.

#### `delay(price, CPdH, CPdL, PdH2nd, C4PdL, sr: SRManager) -> TrackEnum | None`
- **Lines:** 306–330
- **SR reads:** `nR50 = nS50 = sr.getPercentage(0.5, True)` (note: both assigned same value); `mSR = sr.mainSR`.
- **Behavior:** Complex PdH2nd flag evaluation + C4PdL zone checks → `BUY_ON_NEXT_1ST_CROSS` or `None`.
- **Non-obvious:** Lines 316 and 321 have identical guards (`C4PdL < mSR and C4PdL > nS50`) — this is a source bug (the second was meant to be bottom half). Port verbatim.

#### `imm_entry_req(PdH2nd, CPdH, CPdL, C3PdL, C4PdL, sr: SRManager) -> int | None`
- **Lines:** 332–357
- **Returns:** `1`, `2`, `3`, or `None`.
- **Non-obvious:** Uses `nR50 = nS50 = sr.getPercentage(0.5, True)` again (both set via `True` flag). Note `C42nP` is computed but never referenced in the branching (dead variable). Port verbatim.

#### `CAP_SHORT_TP(status) -> TrackEnum | None`
- **Lines:** 359–369
- **Behavior:** Integer status → TP constant:
  - `2` → `TP_ON_NEXT_C3_1ST_CROSS`
  - `4` → `TP_ON_NEXT_C4_1ST_CROSS_OR_NEXT_NEXT_C3_1ST_CROSS`
  - `6` → `TP_ON_NEXT_C4_1ST_CROSS_OR_NEXT_C3_1ST_CROSS`
  - `8` → `TP_ON_NEXT_C5_1ST_CROSS_OR_NEXT_C3_1ST_CROSS`
  - `10` → `TP_ON_NEXT_C3_1ST_CROSS`
  - else → `None` (implicit).

#### `BBS(pdh, mdh, close, latestMdH) -> int`
- **Lines:** 371–375
- **Returns:** `1`, `2`, or `0`.
- **Behavior:** `close >= pdh + 0.00001` (exact threshold): if true, return `1 if latestMdH >= mdh else 2`; else `0`.

#### `new_capC52mag(status, cross, C3, C4, sr: SRManager, cTime, typeCap) -> dict | None`
- **Lines:** 378–420
- **Args:** `status` int; `cross` float; `C3`, `C4` dicts with `pdl.l` key; `cTime` datetime.
- **Behavior:** Guard `(status == 7 or status == 5) and cross == -1`.
  - `status == 7`: uses `C4['pdl']['l']` for `CapInitPdL` and half-quadrant calculation.
  - `status == 5`: uses `C3['pdl']['l']`.
  - Half quadrant: `1 if pdl < round(sr.getPercentage(0.4, True), 5) else 3 if pdl > round(sr.getPercentage(0.4, True), 5) and pdl < round(sr.getPercentage(0.6), 5) else -1`.
  - Returns a dict with 14 keys (see lines 382–398 / 401–417 for exact key set).
- **Non-obvious:** `sr.getPercentage(0.6)` called without `True`/`False` flag for the upper bound — this is the `resistance` direction. Port the exact call signature.

---

### 3.6 `C4Buy.py:magnetic_route` — Core MagRoute Decision Tree (IN SCOPE, lines 464–807)

#### `magnetic_route(route, point, TpPdL, data: dict={}) -> dict | None`
- **Lines:** 464–807
- **Args:**
  - `route`: string key identifying the mag-cross stage — one of: `"n1stC"`, `"2xn2ndC"`, `"2xn1stC"`, `"3xn2ndC"`, `"3xn1stC"`, `"4xn2ndC"`, `"4xn1stC"`, `"5xn2ndC"`, `"5xn1stC"`, `"6xn2ndC"`.
  - `point`: candle dict (must have `bidaskdata` key or guard `'bidaskdata' in point and point['bidaskdata'] != 'None'`).
  - `TpPdL`: string key into `data['TpPdL']`.
  - `data`: full mag-route state dict.
- **Returns:** dict with keys `route`, `action`, `MR` (`data['MP']`), optionally `formula`, `orders`, `AQ`, `2ndAction`, `RRPZ`.
- **State reads from `data`:**
  - `data['Cross']['n2ndC']` (0.1=neg, 1=pos), `data['Cross']['2xn2ndC']`, `data['Cross']['3xn2ndC']`, `data['Cross']['4xn1stC']`, `data['Cross']['5xn2ndC']`.
  - `data['TpPdL'][TpPdL]` subfields: `'fn'`, `'magbuy'`, `'n1stC_route'`, `'nn2ndC_route'`, `'nn1stC_route'`, `'nnn2ndC_route'`, `'nnn1stC_route'`, `'nnnn2ndC_route'`, `'nnnn1stC_route'`, `'nnnnn2ndC_route'`.
  - `data['PdLMag']` subfields: `'nPdL'`, `'nnPdL'`, `'nnnPdL'`, `'nnnnPdL'`, `'nnnnnPdL'`, `'MSPdL'`, `'CBSPdL'`.
  - `data['PdHMag']` subfields: `'nPdH'`, `'nnPdH'`, `'nnnPdH'`, `'nnnnPdH'`, `'nnnnnPdH'`.
  - `data['MdHMag']` subfields: `'nMdH'`, `'nnMdH'`, `'nnnMdH'`, `'nnnnMdH'`, `'nnnnnMdH'`.
  - `data['MP']`: current MR counter integer.
  - `data['close']['nnnnPdH']` — used in `4xn2ndC` right-route branch.
- **State written:** None — pure decision function; the caller mutates `data['TpPdL'][TpPdL]` using the returned dict.
- **bid/ask pattern:** All `AQ` values use `point['bidaskdata'][-1][1]` (bid) and `[-1][0]` (ask), guarded with `'bidaskdata' in point and point['bidaskdata'] != 'None'`, fallback `inf`. This guard must be replicated exactly at every site.
- **Route dispatch (exact elif chain):**
  - `"n1stC"` (lines 465–487)
  - `"2xn2ndC"` (lines 488–513)
  - `"2xn1stC"` (lines 514–579)
  - `"3xn2ndC"` (lines 580–637)
  - `"3xn1stC"` (lines 638–685)
  - `"4xn2ndC"` (lines 686–725)
  - `"4xn1stC"` (lines 726–750)
  - `"5xn2ndC"` (lines 751–791)
  - `"5xn1stC"` (lines 770–791) — note overlapping range: elif starts at 770.
  - `"6xn2ndC"` (lines 792–807)
- **Non-obvious:** Several `elif` route arms end without an explicit `return` or with `return None` — the caller must handle `None`. The `"4xn1stC"` negative-n2ndC arm explicitly returns `{'route': "??", 'action': "TBD", ...}` meaning it is documented as unimplemented — port verbatim.

---

### 3.7 `C4Buy.py` — Utility Functions (IN SCOPE, lines 809–919)

#### `Lowest_Newest_nantirollback(point, data, indicator) -> float`
- **Lines:** 809–817
- **Behavior:** Tracks running minimum. If `data` is not a dict, updates scalar; else iterates dict values. Returns `round(data, 5)`.

#### `Lowest(cTime, point, data, time_PdL, indicator) -> tuple[float, datetime]`
- **Lines:** 819–830
- **Behavior:** Tracks running minimum + timestamp. `time_PdL` defaults to `cTime` if `None`. Returns `(round(data, 5), time_PdL)`.

#### `Highest(point, data, indicator) -> float`
- **Lines:** 832–840
- **Behavior:** Tracks running maximum. Returns `round(data, 5)`.

#### `invertion(close, CPdL) -> bool`
- **Lines:** 842–843
- **Returns:** `close > CPdL`.

#### `BBS_INV(CPdL, close) -> bool`
- **Lines:** 846–847
- **Returns:** `CPdL - 0.00001 >= close`. Exact threshold `0.00001`.

#### `invertion_persentage(iSPdH, CapPdl, sr: SRManager) -> int | None`
- **Lines:** 849–870
- **Returns:** `11`, `12`, `31`, `32`, or `0` depending on quadrant. Returns `None` implicitly in unmatched cases.
- **SR reads:** `nR50`, `nR25`, `nS20`, `nS50`, `nS75` — note `nS50` and `nS75` are computed twice (redundant lines 855–856); port verbatim.
- **Non-obvious:** `nnS20 = sr.getPercentage(0.20, False, False, True)` — calls `getPercentage` with 4 args. The 4th arg is likely a special flag. Port exactly.

#### `MPdoublehit(TpPdLKey, j_data, hitvalid=False) -> dict`
- **Lines:** 872–903
- **Behavior:** Manages a `'MP-doublehit'` sub-dict inside `j_data[TpPdLKey]`. Mutates `j_data` in-place. Port the exact mutation semantics; the function has side effects.

#### `MPdoublehitV2(F03Data, Alldata) -> dict`
- **Lines:** 905–918
- **Behavior:** Mutates `Alldata['MP-doublehit']` in-place based on `F03Data["route"]` string and `Alldata["MP"]` integer. Returns `Alldata['MP-doublehit']`.

---

### 3.8 `__init__.py:MRCEnd` — MR String Output (DUAL-USE, KEEP)

#### `MRCEnd(pMP, cMP, order, tpaction, cross, id, RRPZ=None) -> int`
- **Lines:** 1928–1962
- **Args:**
  - `pMP`: `j.data['Last_MP']` — previous MR counter.
  - `cMP`: `j.data['MP']` — current MR counter.
  - `order`: `orders` list (list of dicts with `data.id_mag` key).
  - `tpaction`: `TPAction` list (list of dicts with `id_mag` key).
  - `cross`: `CROSS` polarity value.
  - `id`: `j.id` — track object id string.
  - `RRPZ`: optional; if not `None`, short-circuit path fires.
- **Returns:** integer MR value used to fill the `MR` column in tracker rows.
- **Behavior (exact branch order):**
  1. `RRPZ is not None` → immediately `return cMP - 4` (short-circuit, no counting).
  2. Else:
     - Count `ordercnt`: number of entries in `order` where `order[i]['data']['id_mag'] == id`.
     - Count `tpactcnt`: number of entries in `tpaction` where `tpaction[i]['id_mag'] == id`.
     - If `pMP != cMP`:
       - `ordercnt != tpactcnt and ordercnt > tpactcnt` → `return pMP`.
       - else → `return cMP`.
     - Else (`pMP == cMP`) → `return cMP`.
- **Non-obvious:**
  - When `RRPZ` triggers: result is `cMP - 4`, which encodes the "RR Price Zone" adjustment. The subtraction of 4 is intentional and not a bug.
  - The commented-out alternative branch (lines 3350–3360, old frozenset approach) must remain dead — do not port it.
  - The id used for counting in `order` is `j.id` (full track id string including uuid prefix), but `tpaction` entries store `(j.id).split(":")[0]` — these comparison strings are NOT the same. This means `ordercnt` matches full id while `tpactcnt` matches the uuid prefix only. This is the production behavior; port verbatim.

**DUAL-USE CLARIFICATION:** `MRCEnd` is used at 5 sites total:
- **SYSTEM-A (keep):** lines 3347, 3364, 3370 — supply the `MRnum` argument to `tableinfo()` calls and the `'cMP'` in `TPAction`.
- **SYSTEM-B EXCLUDED (drop):** lines 4043, 4096 — inside the AQ-pass block (`orders_copy` loop, `DataDetailTable(…,"AQlogic")`). These calls must NOT be ported into `new_main_crypto`.

---

## 4. System-A Call Sites for MRCEnd (Load-Bearing for MR Column)

### Line 3347
```
TPAction.append({
    "orders": magroute["orders"]['EA'],
    'cMP': MRCEnd(j.data['Last_MP'], j.data['MP'], orders, TPAction, CROSS, j.id)
              if Data_order['entryTP1x'] == False else j.data['Last_MP'],
    'lMP': j.data['Last_MP'],
    'id_mag': (j.id).split(":")[0]
})
```
Context: Inside mag-route EA exit block, guarded `Data_order['exit'] is True and trackActive(j.id) == False`.

### Line 3364
```
LatestData.extend([misc.C4Buy.tableinfo(
    xlabels[i], CROSS, j.data,
    {**point, 'pdh': ..., 'mdh': ...},
    ...,
    MRnum=MRCEnd(j.data['Last_MP'], j.data['MP'], orders, TPAction, CROSS, j.id, RRPZ),
    tppdlnum=list(j.data['TpPdL'].keys())[0],
    ...
)])
```
Context: `CROSS in sC and trackActive(j.id) == False` — 2nd-cross (positive/short-cross) tracker row emission.

### Line 3370
```
LatestData.extend([misc.C4Buy.tableinfo(
    xlabels[i], CROSS, j.data,
    {**point, 'pdl': ..., 'mdl': None},
    ...,
    MRnum=MRCEnd(j.data['Last_MP'], j.data['MP'], orders, TPAction, CROSS, j.id, RRPZ),
    tppdlnum=list(j.data['TpPdL'].keys())[0],
    ...
)])
```
Context: `CROSS in fC and trackActive(j.id) == False` — 1st-cross (negative) tracker row emission.

**In all three System-A sites:** `RRPZ` is a local variable in the enclosing mag-route loop. Its value is `None` unless the current route returned `'RRPZ': True` (see `magnetic_route('3xn1stC', ...)` line 662 and `'5xn1stC'` line 775).

---

## 5. Exclusion Edges (Lines to STOP At / Skip)

| File | Lines | Reason |
|------|-------|--------|
| `misc/C4Buy.py` | 423–461 | `AQfn_eth` and `AQfn_btc` — System B AQ logic. EXCLUDE entirely from port. |
| `__init__.py` | 4043 | `MRCEnd(...)` call inside AQ-pass block (`MCMR=f"{MRCEnd(…)}"` in `DataDetailTable("AQlogic")` path) — DROP. |
| `__init__.py` | 4096 | Same — second AQ-pass `MRCEnd` call inside `DataDetailTable("AQlogicAO")` path — DROP. |
| `__init__.py` | 3468–4106 | Entire AQ-pass block — boundary is the `orders_copy` loop including all `AQlogic*` DataDetailTable calls — out of scope for `new_main_crypto`. |

**Boundary clarification for `misc/C4Buy.py`:** The functions `tableinfo()`, `routecheck()`, `tableTransfer()`, `dataTransferDetail()`, `closeAction()`, `tableTransferCombine()`, `tableTransfer2()` at lines 5–253 are documented as a SEPARATE atlas region (row-assembly). They are in scope for the overall refactor but not assigned to this region.

---

## 6. State Read/Written

### Module-Level Globals (in `__init__.py`) Read by These Functions at Call Sites

| Variable | Type | Where read |
|----------|------|-----------|
| `xlabels[i]` | datetime | `tableinfo()` call at lines 3364, 3370 |
| `CROSS` | float | all three MRCEnd call sites; sling call sites |
| `orders` | list | MRCEnd args at 3347/3364/3370 |
| `TPAction` | list | MRCEnd args at 3347/3364/3370 |
| `RRPZ` | None or bool | MRCEnd kwarg at 3364/3370 |
| `C3`, `C4`, `C5`, `C6` | dicts with `'mdl'.'macd'` key | sling call sites |
| `sr` | `SRManager` | `C3Buy`, `TPRoute`, `qualify*`, `delay`, `imm_entry_req`, `new_capC52mag`, `invertion_persentage`, sling variants |
| `PdH2nd` | dict of lists | `C3Buy`, `delay`, `imm_entry_req` |
| `tracker` | list | checked via `trackActive()` at call sites |

### State Read from Track Object (`j`)

| Field | Used by |
|-------|---------|
| `j.data['Last_MP']` | MRCEnd pMP arg |
| `j.data['MP']` | MRCEnd cMP arg |
| `j.id` | MRCEnd `id` arg |
| `j.data['TpPdL']` | `magnetic_route` data arg |
| `j.data['PdLMag']`, `j.data['PdHMag']`, `j.data['MdHMag']` | `magnetic_route` data arg |
| `j.data['Cross']` | `magnetic_route` data arg |
| `j.data['pdh']` | `TPRoute` CPdH arg (line 2118) |
| `j.data['TpPdLData']` | `tableinfo` tppdlnum resolution |

### State Written by Functions in This Region

- `MPdoublehit` and `MPdoublehitV2` mutate `j_data` / `Alldata` in-place (the `'MP-doublehit'` subdict).
- All other functions in this region are pure — they return values, do not mutate state.

---

## 7. External Dependencies

| Dependency | From |
|-----------|------|
| `SRManager`, `TP_ON_NEXT_2ND`, `TP_ON_NEXT_NEXT_2ND`, `TP_ON_NEXT_2ND_CROSS_3X` | `modules/types.py` — `C3Buy.py` imports |
| `BUY_ON_C5_FIRST_CROSS`, `VOID_C5_BUY`, `SHORT_VIA_PDL_PDH_RULE`, `TP_ON_C5_MACDp_CROSS_3X`, `TP_ON_NEXT_C3_FIRST_CROSS`, `SHORT_ON_MACDm_REENTRY`, `SHORT_ON_NEXT_NEGATIVE_SECOND_CROSS` | `modules/types.py` — `sling/sling_C3_Mdl_HL_lt_SR.py` imports |
| `BUY_ON_C4_FIRST_CROSS`, `SHORT_ON_IMMEDIATE_C4_MACD_PLUS_CROSS_OR_BPR`, `SHORT_ON_IMMEDIATE_C3_MACD_PLUS_CROSS_OR_BPR`, `TP_ON_MACD_PLUS_CROSS_1X`, `TP_ON_MACD_PLUS_CROSS_3X`, `TP_ON_NEXT_C3_1ST_CROSS_OR_CURRENT_C4_1ST_CROSS`, `TP_ON_NEXT_C3_1ST_CROSS_OR_CURRENT_C5_1ST_CROSS` | `modules/types.py` — `sling/sling_C3_Mdl_LL_lt_SR.py` imports |
| `imm_bpr_shrt_rule` | `modules/types.py:377` — called from `sling_C3_Mdl_LL_lt_SR.py` via `from ...types import *` |
| `cross_raw` | `modules/cross.py` — imported in sling variants (not actively called in current active code) |
| `signal` | `modules/base_indicator.py:signal` — imported in `sling_C3_Mdl_HL_lt_SR.py` but not called in active branches |
| `BUY_ON_NEXT_1ST_CROSS`, `TP_ON_NEXT_C3_1ST_CROSS`, `TP_ON_NEXT_C4_1ST_CROSS_OR_NEXT_NEXT_C3_1ST_CROSS`, etc. | `modules/types.py` — `C4Buy.py` imports via `from ...types import *` |
| `inf` | Python built-in `float('inf')` — used throughout `magnetic_route` |
| `misc.C4Buy.tableinfo` | Called at MRCEnd call sites (3364, 3370) — separate region |
| `trackActive(j.id)` | Function in `__init__.py` — checks if a track id is active |
| `sC`, `fC` | Sets defined in `__init__.py` — 2nd-cross and 1st-cross polarity sets |
| `MagCrossType` | String in `__init__.py` mag-route loop — controls `sC`/`fC` dispatch |

---

## 8. Faithful-Port Risks

### R1 — Mutable Default Argument in `magnetic_route` and `magroute`
Both use `data: dict={}`. In CPython, the default is created once at function definition. Callers always pass explicit `data`, so this is safe in production. Port as-is; do NOT change to `data=None` default — it would change the function signature.

### R2 — `MRCEnd` id Comparison Asymmetry
`order` entries are matched against the full `j.id` (e.g., `"uuid:timestamp:extra"`), but `TPAction` entries are stored with `(j.id).split(":")[0]` (uuid prefix only). This asymmetry means `ordercnt` and `tpactcnt` use different id formats. Replicating this exactly is critical for parity of the MR column.

### R3 — `MRCEnd` RRPZ Short-Circuit (`cMP - 4`)
When `RRPZ is not None`, the function returns `cMP - 4`. This produces negative MR values in some cases (e.g., `cMP == 2` → `MR == -2`). The calling `tableinfo` then displays these as `"MR2+0"`, `"MR1+0"`, `"MR3+0"` etc. via `dataTransferDetail`. Do not clamp or modify the output.

### R4 — `sling.qualifyC2` Apparent Bug
The ternary in `qualifyC2` swaps the operand:
- `C3MdL is not None` → compares `C2MdL >= C4MdL` (ignores `C3MdL`).
- `C3MdL is None` → compares `C2MdL >= C3MdL` (which is `None >= None`, TypeError).
This is a latent bug in the reference. Since no active call site invokes it (no grep hits in `__init__.py`), port verbatim.

### R5 — `delay()` Duplicate Branch Guards
Lines 316 and 321 in `delay()` have identical `if` guards (`C4PdL < mSR and C4PdL > nS50`). The comment says "upper half" and "bottom half" but both test `> nS50`. This is a reference bug. Port verbatim — changing the second guard would alter behavior.

### R6 — `qualify()` Input Semantics
Arguments are MACD values at the candle MdL, NOT price. The field path is `C3['mdl']['macd']` not `C3['mdl']['l']`. Getting this wrong produces incorrect sling detection.

### R7 — `C3Buy()` Call Is a No-Op at Line 4388
The result of `misc.C3Buy.C3Buy(...)` is evaluated but not used (the `tracker.append(...)` that would use it is commented out at line 4390). The function must still be called (it reads `sr`, logs nothing, has no side effects), but the return value is discarded. In `new_main_crypto`, keep the call and discard the result.

### R8 — `TPRoute()` Dead Branch
The `TP_ON_NEXT_2ND_CROSS_3X` return at the `CPdH > mSR` guard is commented out. If uncommented, it would be the first check for `CROSS == 1`. Do not resurrect it.

### R9 — `invertion_persentage()` Redundant SR Calls
`nS50` and `nS75` are computed twice on lines 853–856. The second assignment overwrites the first — effectively both are the same value. Port all 6 lines verbatim.

### R10 — `MPdoublehit()` Mutation
This function has in-place side effects on `j_data`. It must not be converted to a pure function. The mutation order (check key, increment, setdefault) must match exactly.

### R11 — `magnetic_route` `bidaskdata` Guard Verbatim
Every AQ dict value uses:
```python
point['bidaskdata'][-1][1] if 'bidaskdata' in point and point['bidaskdata'] != 'None' else inf
```
Note: the comparison is `!= 'None'` (string), not `is not None`. This must be preserved exactly — poly candles may have `bidaskdata` set to the string `'None'`.

### R12 — `new_capC52mag` SR Call Arity
`sr.getPercentage(0.6)` at line 381/400 is called without the second (`nS`/`nR`) positional arg. Check `SRManager.getPercentage` signature to ensure 1-arg call returns the resistance-side value by default.

---

## 9. Summary of AQ Exclusion Boundary in C4Buy.py

| Lines | Functions | Disposition |
|-------|-----------|-------------|
| 5–119 | `tableinfo()` | Separate atlas region |
| 120–125 | `routecheck()` | Separate atlas region |
| 128–155 | `tableTransfer()` | Separate atlas region |
| 157–205 | `dataTransferDetail()` | Separate atlas region |
| 207–209 | `closeAction()` | Separate atlas region |
| 211–252 | `tableTransferCombine()` | Separate atlas region |
| 255–278 | `tableTransfer2()` | Separate atlas region |
| 280–299 | `magroute()` | IN SCOPE — this region |
| 301–302 | `BBB()` | IN SCOPE |
| 306–330 | `delay()` | IN SCOPE |
| 332–357 | `imm_entry_req()` | IN SCOPE |
| 359–369 | `CAP_SHORT_TP()` | IN SCOPE |
| 371–375 | `BBS()` | IN SCOPE |
| 378–420 | `new_capC52mag()` | IN SCOPE |
| **423–461** | **`AQfn_eth()`, `AQfn_btc()`** | **EXCLUDED — System B AQ** |
| 464–807 | `magnetic_route()` | IN SCOPE |
| 809–919 | `Lowest_Newest*`, `Lowest`, `Highest`, `invertion`, `BBS_INV`, `invertion_persentage`, `MPdoublehit`, `MPdoublehitV2` | IN SCOPE |
