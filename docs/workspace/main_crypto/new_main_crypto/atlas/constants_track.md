# constants_track — Port Spec

**Source:** `modules/types.py` lines 125–539  
**Module role:** Defines all cycle/action/pattern constants, the `TrackEnum` descriptor class, the `Track` object, and the `Tracker` mutable sequence. No business logic — pure data contracts.

---

## 1. Source File + Exact Line Ranges

| Region | Lines | Content |
|--------|-------|---------|
| Module-level sentinel `inf` | 4 | `float('inf')` |
| `TrackEnum` class | 125–153 | Descriptor for track firing conditions |
| Cycle sentinels C1–C5, SLING | 154–160 | Integer literals |
| Action codes BUY/SELL/TP/VOID | 162–165 | Integer literals |
| Pattern label tuples (PERCENT_, TWIN_, SLING_, MISC_, …) | 167–237 | `(str, bool)` tuples |
| SR breach sentinels | 240–242 | Integer literals |
| Tandem/C4C2 string codes | 244–247 | String literals |
| `TrackEnum` instances (all named tracks, 0x01–0x69) | 249–348 | Module-level globals |
| NEWS void codes | 351–352 | Integer literals |
| Helper fns (not track-related) | 354–383 | `imm_short_cvrt_to_buy`, `bpr_short_cvrt_to_buy`, `bpr`, `imm_bpr_shrt_rule` |
| `Cross` class | 385–391 | Simple counter bag |
| `Track` class | 393–473 | Per-track cross counter object |
| `Tracker` class | 475–505 | `MutableSequence[Track]` container |
| Utility fns `high`/`low`/`latestH`/`latestL` | 507–539 | Candle helpers |

---

## 2. `TrackEnum` — Class (lines 125–153)

### Signature
```
TrackEnum(num, action, pc=0, nc=0, gc=0, pC=0, nC=0, pnc=0, Pc=0, Nc=0, fc=0, sc=0)
```

### Fields stored on instance

| Field | Param | Meaning |
|-------|-------|---------|
| `num` | `num` | Unique hex integer identifier |
| `action` | `action` | `BUY`\|`SELL`\|`TP`\|`VOID`\|`None` |
| `pc` | `pc` | Required positive-candle (macd+) small crosses (`pcrosses`) threshold |
| `nc` | `nc` | Required negative-candle (macd-) small crosses (`ncrosses`) threshold |
| `gc` | `gc` | Required total crosses threshold |
| `pC` | `pC` | Required positive-Candle capital crosses (`pCrosses`) threshold |
| `nC` | `nC` | Required negative-Candle capital crosses (`nCrosses`) threshold |
| `pnc` | `pnc` | Required combined `nc+pc` threshold |
| `Pc` | `Pc` | Required `Pcrosses` threshold |
| `Nc` | `Nc` | Required `Ncrosses` threshold |
| `fc` | `fc` | Required `fcrosses` threshold (first/negative small crosses) |
| `sc` | `sc` | Required `scrosses` threshold (second/positive small crosses) |

### Methods

**`isDone(pc, nc, gc, pC, nC, Pc, Nc, fc, sc) -> bool`** (line 140–141)  
Returns `True` iff ALL thresholds are satisfied simultaneously:  
`pc >= self.pc AND nc >= self.nc AND gc >= self.gc AND pC >= self.pC AND nC >= self.nC AND nc+pc >= self.pnc AND Nc >= self.Nc AND Pc >= self.Pc AND fc >= self.fc AND sc >= self.sc`  
All comparisons use `>=`. No short-circuit by field ordering beyond Python's `and` left-to-right.

**`__repr__`** → `str(self.num)`  
**`__eq__(o)`** → `False` if `type(o) != TrackEnum` else `o.num == self.num`  
**Comparison operators** `__gt__`, `__lt__`, `__ge__`, `__le__` — all compare `self.num` against `v` (raw integer comparison).

### Critical non-obvious behavior: `inf` as `pc`

When `inf` (= `float('inf')`) is passed as the third positional argument it maps to `pc`. Since no real `pcrosses` count can reach `inf`, `isDone` will **never return True** through the normal crossing mechanism. These tracks are externally triggered by engine logic, not by cross accumulation. Affected instances: `BUY_ON_C3_MACD_1ST_CROSS`, `TP_ON_CURR_C5_1ST_CROSS`, `TP_ON_NEXT_C3_2ND_MACD_CROSS`, `TP_ON_NEXT_C3_1ST_CROSS`, `TP_ON_NEXT_NEXT_C2_1ST_CROSS`, `BUY_ON_C4_FIRST_CROSS`, `SHORT_ON_IMMEDIATE_C4_MACD_PLUS_CROSS_OR_BPR`, `TP_ON_C4_FIRST_CROSS`, `TP_ON_NEXT_C3_1ST_CROSS_OR_CURRENT_C5_1ST_CROSS`, `TP_ON_C5_MACDp_CROSS_3X`, `TP_ON_NEXT_C3_FIRST_CROSS`, `TP_ON_NEXT_C3_2ND_CROSS_OR_CURR_C4_OR_CURR_C5`, `SHORT_AFTER_2ND_MACDnORp_CROSS_WHEN_2PIP_C3PdH_MARGIN_HITS`, `SHORT_IN_NEXT_2ND_CROSS`, `TP_ON_NEXT_C3_1ST_CROSS_OR_CURRENT_C4_1ST_CROSS`, `SHORT_ON_IMMEDIATE_C3_MACD_PLUS_CROSS_OR_BPR`, `SHORT_ON_NEXT_IMM_MACDp_CROSS_OR_BPR`, `TP_ON_NEXT_2ND_CROSS_3X`, `EXIT_AFTER_C4_FIRST_CROSS`, `BA_TP_MAG`, `SA_TP_MAG`, `TP_ON_NEXT_C4_1ST_CROSS_OR_NEXT_NEXT_C3_1ST_CROSS`, `TP_ON_NEXT_C4_1ST_CROSS_OR_NEXT_C3_1ST_CROSS`, `TP_ON_NEXT_C5_1ST_CROSS_OR_NEXT_C3_1ST_CROSS`.

---

## 3. Primitive Sentinels (module-level)

### 3a. `inf`
```python
inf = float('inf')   # line 4
```
Used as `pc` arg to mark "never auto-fires."

### 3b. Cycle state integers (lines 154–160)

| Name | Value (hex) | Value (dec) |
|------|-------------|-------------|
| `C1` | `0x1` | 1 |
| `C2` | `0x2` | 2 |
| `C3` | `0x3` | 3 |
| `C4` | `0x4` | 4 |
| `C5` | `0x5` | 5 |
| `SLING_MDL_LL` | `0x06` | 6 |
| `SLING_MDL_HL` | `0x07` | 7 |

### 3c. Action codes (lines 162–165)

| Name | Value (hex) | Meaning |
|------|-------------|---------|
| `BUY` | `0x1` | 1 — open long |
| `SELL` | `0x2` | 2 — open short |
| `TP` | `0x3` | 3 — take profit / close |
| `VOID` | `0x4` | 4 — void/cancel |

### 3d. SR breach sentinels (lines 240–242)

| Name | Value (hex) | Value (dec) |
|------|-------------|-------------|
| `MAIN_SR_BREACHED` | `0x01` | 1 |
| `MAIN_SR_BREACHED__NEXTS` | `0x02` | 2 |
| `INCLUDE_TWIN1_LOGIC` | `0x03` | 3 |

**Port risk:** `MAIN_SR_BREACHED = 0x01 = 1`. This is numerically equal to `True`. Engine code comparing `breach == True` vs `breach == MAIN_SR_BREACHED` must use identity or explicit integer check — do not conflate with boolean `True`.

### 3e. Tandem / C-series string codes (lines 244–247)

| Name | Value |
|------|-------|
| `C4_C2` | `"C4C2"` |
| `C5_C2` | `"C5C2"` |
| `C6_C2` | `"C6C2"` |
| `C7_C2` | `"C7C2"` |

### 3f. NEWS void codes (lines 351–352)

| Name | Value (hex) | Value (dec) |
|------|-------------|-------------|
| `NEWS_VOID_ALL` | `0x01` | 1 |
| `NEWS_VOID_CURRENCY` | `0x02` | 2 |

---

## 4. Pattern Label Tuples (lines 167–237)

Each name is bound to a **2-tuple** `(label: str, is_short: bool)`. These are **not** `TrackEnum` instances — they are raw data labels used in emission/logging, not for `isDone` firing.

| Name | Label string | is_short |
|------|--------------|----------|
| `PERCENT_50_C2_BUY` | `"(PRCNT) C2 50%"` | `False` |
| `PERCENT_50_C3_BUY` | `"(PRCNT) C3 50%"` | `False` |
| `PERCENT_80_C3_BUY` | `"(PRCNT) C3 80%"` | `False` |
| `PERCENT_90_C3_BUY` | `"(PRCNT) C3 90%"` | `False` |
| `TWIN1_50_C3_SHORT` | `"(TWIN1) C3 50%"` | `True` |
| `TWIN1_12_C3_BUY` | `"(TWIN1) C3 12%"` | `False` |
| `TWIN1_12_C3_SHORT` | `"(TWIN1) C3 12%"` | `True` |
| `TWIN2_DELAY_SHORT` | `"(TWIN2) Delay"` | `True` |
| `SLING_MDL_LL_BLW_C4_BUY` | `"(SLGBY) C4 MdL-LL <SR"` | `False` |
| `SLING_MDL_LL_BLW_C4_SHORT` | `"(SLGSL) C4 MdL-LL <SR"` | `True` |
| `MISC_C3_BUY` | `"(MISC.) C3"` | `False` |
| `MISC_C4_DELAY_BUY` | `"(MISC.) C4 Delay"` | `False` |
| `MISC_C4_BBB_SHORT` | `"BBB SHORT"` | `True` |
| `MISC_C4_IMM` | `"(MISC.) C4 IMM"` | `False` |
| `MISC_C4_CAP_BUY` | `"(MISC.) C4 CAP BUY"` | `False` |
| `MISC_C4_CAP_SHORT` | `"(MISC.) C4 CAP SHORT"` | `True` |
| `MISC_INVERTION_BUY` | `"(MISC.) Invertion Buy"` | `False` |
| `MISC_TP_INVERTION_BUY` | `"(MISC.) Invertion SHORT"` | `True` |
| `MISC_INVERTION_TP` | `"(MISC.) Invertion TP"` | `True` |
| `MISC_INVERTION_TP_FINAL` | `"(MISC.) Invertion TP FULL"` | `True` |
| `MISC_BUY_DELAY_2XCap` | `"(MISC.) BUY Delay 2XCap"` | `False` |
| `MISC_TP_SHORT_DELAY_2XCap` | `"(MISC.) TP SHORT 2XCap"` | `True` |
| `MISC_TP_BUY_DELAY_2XCap` | `"(MISC.) TP BUY 2XCap"` | `True` |
| `MISC_TP_SHORT_IMM_2XCap` | `"(MISC.) TP SHORT 2XCap"` | `True` |
| `MISC_TP_BUY_IMM_2XCap` | `"(MISC.) TP BUY 2XCap"` | `True` |
| `MISC_SHORT_DELAY_2XCap` | `"(MISC.) TP BUY 2XCap"` | `False` |
| `MISC_TP_SHORT_RESET_BBS` | `"(MISC.) TP SHORY BBS RESET"` | `True` |
| `MISC_TP_BUY_FINAL_IMM_2XCap` | `"(MISC.) TP FINAL Imm 2XCap"` | `True` |
| `MISC_TP_FINAL_VOID_MIDBUY` | `"(MISC.) TP FINAL"` | `True` |
| `MISC_TP_FINAL_VOID_CAPBUY` | `"(MISC.) TP FINAL2"` | `True` |
| `MISC_TP_CAPBUY` | `"(MISC.) TP FINAL1"` | `True` |
| `MISC_TP_CAPBUY2` | `"(MISC.) TP FINALLL"` | `True` |
| `MISC_TP_CAPBUY3` | `"(MISC.) TP FINALL"` | `True` |
| `MISC_TP_CAPBUY4` | `"(MISC.) TP FINALLLLLLLL123"` | `True` |
| `VALID_BBS_BUY` | `"(MISC.) BBS BUY"` | `False` |
| `VALID_BBS_SHORT` | `"(MISC.) BBS SHORT"` | `True` |
| `MISC_C4_CAP` | `"(MISC.) C4 CAP"` | `False` |
| `MISC_C4_CAP2` | `"(MISC.) C4 CAP2"` | `False` |
| `MISC_CAP_BUY` | `"(MISC.) CAP BUY"` | `False` |
| `MISC_INVALID_CAPBUY` | `"(MISC.) C4 CAP 1"` | `False` |
| `MISC_TP_CAPBUY5` | `"(MISC.) TP FINALLLLLLLL1231"` | `True` |
| `MISC_TP_CAPBUY6` | `"(MISC.) TP FINALL2"` | `True` |
| `MISC_TP_CAPBUY7` | `"(MISC.) TP FINALL3"` | `True` |
| `MISC_TP_CAPBUY8` | `"(MISC.) TP FINALL4"` | `True` |
| `MISC_TP_CAPBUY9` | `"(MISC.) TP FINALL5"` | `True` |
| `MISC_TP_general_mdl` | `"(MISC.) TP General MdL"` | `True` |
| `MISC_TP_SHORT_1XCAP` | `"(MISC.) TP_SHORT_1XCAP"` | `True` |
| `MISC_TP_CAPBUY10` | `"(MISC.) TP FINALL5"` | `True` |
| `MISC_TP_CAPBUY11` | `"(MISC.) TP FINALL6"` | `True` |
| `MISC_TP_CAPBUY12` | `"(MISC.) TP FINALL7"` | `True` |
| `MISC_TP_CAPBUY13` | `"(MISC.) TP FINALL8"` | `True` |
| `MISC_TP_CAPBUY14` | `"(MISC.) TP FINALL9"` | `True` |
| `MISC_TP_CAPBUY15` | `"(MISC.) TP FINALL10"` | `True` |
| `MISC_CAP_BUY_NORM` | `"(MISC.) CAP BUY NORM"` | `False` |
| `MISC_TP_CAP_BUY_NORM` | `"(MISC.) TP CAP BUY NORM"` | `True` |
| `MISC_MAG_RESET_ROUTE` | `"(MISC.) MAG ROUTE NORM"` | `False` |
| `MISC_RR_F02` | `"(MISC.) RR "` | `False` |
| `MISC_RR_F02_PREV` | `"(MISC.) RR PREV"` | `False` |
| `MISC_STP_F03` | `"(MISC.)STRING TP"` | `False` |
| `MISC_STP_F03_PREV` | `"(MISC.)STRING TP PREV"` | `False` |
| `MISC_HITFN_F03` | `"(MISC.)HIT FN TP"` | `False` |
| `MISC_HITFN_F03_PREV` | `"(MISC.)HIT FN TP PREV"` | `False` |
| `MISC_MAGROUTE` | `"(MISC.) MAG ROUTE"` | `False` |
| `MISC_MAGROUTE2` | `"(MISC.) MAG ROUTE2"` | `True` |
| `MISC_MAGROUTE_MAIN` | `"(MISC.) MAG ROUTE MAIN"` | `True` |
| `MISC_MAGROUTE_MAIN_PREV` | `"(MISC.) MAG ROUTE MAIN_PREV"` | `True` |
| `MISC_MAGROUTE4` | `"(MISC.) MAG ROUTE4"` | `True` |
| `MISC_MAGROUTE_deactive` | `"(MISC.) MAG ROUTE_deac"` | `True` |
| `MISC_C3_CAP` | `"(MISC.) C3 CAP"` | `False` |
| `MISC_CHECKING` | `"(MISC.) CHECKING"` | `False` |
| `MISC_CB_TP` | `"CAPBUY TP 2X+:MISC_CB_TP"` | `False` |
| `MISC_MAG_TP` | `"Mag TP"` | `False` |

**Port risk:** Label strings are copied verbatim including internal typos (`"SHORY"`, trailing space in `"(MISC.) RR "`). Do NOT correct spellings — these strings appear in emitted output rows and must match exactly.

---

## 5. `TrackEnum` Instances — Full Table (lines 249–348)

All are module-level globals. Column `pc*` = third positional arg when provided positionally.

| Name | num (hex) | action | threshold key=value |
|------|-----------|--------|---------------------|
| `BUY_ON_1ST_CROSS` | `0x01` | BUY | fc=1 |
| `BUY_ON_C3_MACD_1ST_CROSS` | `0x02` | BUY | pc=inf |
| `LET_CYCLE_FINISH` | `0x03` | None | (all 0) |
| `SHORT_AFTER_2ND_MACDnORp_CROSS` | `0x04` | SELL | pnc=2 |
| `SHORT_ON_CURR_IMM_MACDp_CROSS` | `0x05` | SELL | (all 0) |
| `SHORT_ON_NEXT_IMM_MACDp_CROSS` | `0x06` | SELL | (all 0) |
| `SHORT_ON_NEXT_MACDn_CROSS` | `0x07` | SELL | (all 0) |
| `TP_ON_1ST_CROSS` | `0x08` | TP | (all 0) |
| `TP_ON_3RD_MACDp_2ND_CROSS` | `0x09` | TP | (all 0) |
| `TP_ON_CURR_C5_1ST_CROSS` | `0x0a` | TP | pc=inf |
| `TP_ON_NEXT_C3_2ND_MACD_CROSS` | `0x0b` | TP | pc=inf |
| `TP_ON_NEXT_C3_1ST_CROSS` | `0x0c` | TP | pc=inf |
| `TP_ON_NEXT_NEXT_C2_1ST_CROSS` | `0x0d` | TP | pc=inf |
| `TP_ON_SR_PRICE` | `0x0e` | TP | (all 0) |
| `VOID_C3_BUY` | `0x0f` | VOID | (all 0) |
| `VOID_NEXT_C3_PERCENT_CYCLE` | `0x10` | VOID | (all 0) |
| `MAX_CAPACITY` | `0x11` | VOID | nC=5 |
| `BUY_ON_C4_FIRST_CROSS` | `0x12` | BUY | pc=inf |
| `PRIORITIZE_PERCENT_BUY` | `0x13` | None | (all 0) |
| `SHORT_ON_IMMEDIATE_C4_MACD_PLUS_CROSS_OR_BPR` | `0x14` | SELL | pc=inf |
| `TP_ON_C4_FIRST_CROSS` | `0x15` | TP | pc=inf |
| `TP_ON_MACD_PLUS_CROSS_1X` | `0x16` | TP | Pc=1 |
| `TP_ON_MACD_PLUS_CROSS_3X` | `0x17` | TP | Pc=3 |
| `TP_ON_NEXT_C3_1ST_CROSS_OR_CURRENT_C5_1ST_CROSS` | `0x18` | TP | pc=inf |
| `RTP_Next_Negative_First_Cross` | `0x19` | TP | (all 0) |
| `RTP_Next_First_Cross` | `0x1a` | TP | (all 0) |
| `VOID_C5_BUY` | `0x1b` | VOID | (all 0) |
| `BUY_ON_C5_FIRST_CROSS` | `0x1c` | BUY | (all 0) |
| `SHORT_VIA_PDL_PDH_RULE` | `0x1d` | SELL | (all 0) |
| `TP_ON_C5_MACDp_CROSS_3X` | `0x1e` | TP | pc=inf |
| `TP_ON_NEXT_C3_FIRST_CROSS` | `0x1f` | TP | pc=inf |
| `SHORT_ON_MACDm_REENTRY` | `0x20` | SELL | (all 0) |
| `SHORT_ON_NEXT_NEGATIVE_SECOND_CROSS` | `0x21` | SELL | (all 0) |
| `SHORT_AFTER_2_CONSECUTIVE_MACDp_2ND_CROSS` | `0x22` | SELL | pC=2 |
| `TP_ON_NEXT_C3_2ND_CROSS_OR_CURR_C4_OR_CURR_C5` | `0x23` | TP | pc=inf |
| `SHORT_AFTER_2_CONSECUTIVE_MACDp_2ND_CROSS_OR_MACDn_REENTRY` | `0x24` | SELL | pC=2 |
| `SHORT_AFTER_2ND_MACDnORp_CROSS_WHEN_2PIP_C3PdH_MARGIN_HITS` | `0x25` | None | pc=inf |
| `SHORT_IN_NEXT_2ND_CROSS` | `0x26` | SELL | pc=inf |
| `TP_ON_NEXT_C3_1ST_CROSS_OR_CURRENT_C4_1ST_CROSS` | `0x27` | TP | pc=inf |
| `SHORT_ON_IMMEDIATE_C3_MACD_PLUS_CROSS_OR_BPR` | `0x28` | SELL | pc=inf |
| `SHORT_ON_NEXT_IMM_MACDp_CROSS_OR_BPR` | `0x29` | SELL | pc=inf |
| `BUY_ON_NEXT_1ST_CROSS` | `0x2a` | BUY | nc=1 |
| `TP_ON_MACD_PLUS_CROSS_3X_OR_MACDn_REENTRY` | `0x2b` | TP | Pc=3 |
| `TP_ON_MACD_PLUS_CROSS_3X_OR_SR_PRICE` | `0x2c` | TP | Pc=3 |
| `C3_MISC_TP_ROUTE` | `0x2d` | None | (all 0) |
| `C4_DELAY_BUY_ON_NEXT_1STN_CROSS` | `0x2e` | None | (all 0) |
| `TP_ON_NEXT_2ND` | `0x2f` | TP | sc=1 |
| `TP_ON_NEXT_NEXT_2ND` | `0x30` | TP | sc=2 |
| `TP_ON_NEXT_2ND_CROSS_3X` | `0x31` | TP | pc=inf |
| `EXIT_AFTER_C4_FIRST_CROSS` | `0x32` | None | pc=inf |
| `BBB_DETECTION` | `0x33` | None | (all 0) |
| `BUY_CAPACITY_ROUTE` | `0x34` | None | sc=1 |
| `BBS_DETECTION` | `0x35` | None | gc=4 |
| `INVERTION` | `0x36` | None | fc=1 |
| `TANDEM_DETECT` | `0x37` | None | sc=1 |
| `INVERTION_START` | `0x38` | None | sc=1 |
| `CAP_1X` | `0x39` | None | fc=1 |
| `CAP_2X` | `0x3a` | None | fc=2 |
| `iS_PERCENT_QUADRANT` | `0x3b` | None | (all 0) |
| `BUY_ON_NEXT_2ND_CROSS` | `0x3c` | BUY | sc=1 |
| `TP_ON_NEXT_C4_1ST_CROSS_OR_NEXT_NEXT_C3_1ST_CROSS` | `0x3d` | TP | pc=inf |
| `TP_ON_NEXT_C4_1ST_CROSS_OR_NEXT_C3_1ST_CROSS` | `0x3e` | TP | pc=inf |
| `TP_ON_NEXT_C5_1ST_CROSS_OR_NEXT_C3_1ST_CROSS` | `0x3f` | TP | pc=inf |
| `TP_ON_NEXT_2ND_CROSS` | `0x40` | None | sc=1 |
| `SHORT_ON_NEXT_1ST_CROSS` | `0x41` | None | fc=1 |
| `TP_ON_NEXT_1ST_CROSS` | `0x42` | None | fc=1 |
| `TP_ON_NEXT_NEXT_NEXT_1ST_CROSS` | `0x43` | None | fc=3 |
| `BBS_RESET_NEXT_1ST_CROSS` | `0x44` | None | fc=1 |
| `BREACH_DETECTION` | `0x45` | None | (all 0) |
| `BBS_CHECK` | `0x46` | None | fc=1 |
| `BBS_CHECK_VALID` | `0x47` | None | sc=1 |
| `BBS_CHECK_INVALID` | `0x48` | None | sc=1 |
| `CAP_BUY_75` | `0x49` | None | sc=1 |
| `CAP_BUY_TP` | `0x4a` | None | sc=1 |
| `TP_ON_NEXT_NEXT_1ST_CROSS` | `0x4b` | None | fc=2 |
| `SHORT_ON_NEXT_NEXT_1ND_CROSS` | `0x4c` | None | fc=2 |
| `TP_ON_NEXT_NEXT_NEXT_2ND_CROSS` | `0x4d` | None | sc=3 |
| `TP_ON_NEXT_NEXT_2ND_CROSS` | `0x4e` | None | sc=2 |
| `TANDEM_DETECT_C2` | `0x50` | None | fc=1 |
| `C3C4_INVERTION` | `0x51` | None | sc=1 |
| `BUY_ON_NEXT_2ND__CROSS` | `0x52` | BUY | sc=1 |
| `TP_ON_NEXT_NEXT_NEXT_NEXT_2ND_CROSS` | `0x53` | None | sc=4 |
| `TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS` | `0x54` | None | sc=5 |
| `C3_BUY_CAPACITY_ROUTE` | `0x55` | None | sc=1 |
| `CB_TP_2XP` | `0x55` | TP | sc=2 |
| `BA_TP_MAG` | `0x56` | TP | pc=inf |
| `SA_TP_MAG` | `0x57` | TP | pc=inf |
| `CB_TP_1XP` | `0x58` | TP | sc=1 |
| `BUY_CAPACITY_ROUTE2` | `0x59` | None | sc=1 |
| `BUY_CAPACITY_ROUTE_REWORK` | `0x69` | None | sc=1 |

**Port risk — duplicate `num` 0x55:** `C3_BUY_CAPACITY_ROUTE` and `CB_TP_2XP` both have `num=0x55`. Since `__eq__` compares by `num`, they are equal to each other when compared via `==`. This is intentional in the reference — do not "fix" it. The engine distinguishes them by variable name reference, not by `.num` comparison.

**Port risk — `TP_ON_NEXT_C3_1ST_CROSS` appears on line 344 and line 348 as bare expressions (no assignment).** These are legal Python (value discarded) and create no new binding. They are effectively no-ops in the source. Do not add any logic for them.

---

## 6. MR Sentinel Strings (from `C4Buy.py:dataTransferDetail`, lines 157–204)

These strings are emitted as the `'MR'` column value. The function lives in `C4Buy.py` (not `types.py`) but is the canonical MR sentinel lookup for System A. Port it faithfully:

| Condition | MR output string |
|-----------|-----------------|
| `MCMR_prefix + 1 == 7` (or `MR col == 7`) | `"MCEND"` |
| `MCMR_prefix + 1 == 6` (or `MR col == 6`) | `"MR2END"` |
| `MCMR_prefix + 1 == 5` (or `MR col == 5`) | `"MR1END"` |
| `MCMR_prefix + 1 == -3` (or `MR col == -3`) | `"MR1+0"` |
| `MCMR_prefix + 1 == -2` (or `MR col == -2`) | `"MR2+0"` |
| `MCMR_prefix + 1 == -1` (or `MR col == -1`) | `"MR3+0"` |
| `MR col is None` (Lastesdata path) | `1` (integer, not string) |
| `MR col is str` (Lastesdata path) | `"MCEND"` |
| Otherwise | `str(int(value))` |

**CRITICAL:** The sentinel is `"MCEND"` (not `"END"`). The string `"END"` appears only in commented-out dead code (`__init__.py:3117/3163/3367/3384`) and in `EntryLogType` (a different field, `EntryType`/`ExitType`, not `MR`). Do not use `"END"` in the `MR` column — it was superseded.

---

## 7. `Cross` Class (lines 385–391)

Simple counter bag. No logic.

```
Cross(nc, pc, gc, nC, pC)
```

Stores: `self.nc`, `self.pc`, `self.gc`, `self.nC`, `self.pC`. No methods beyond `__init__`. Not a `MutableSequence`. Used as a snapshot passed to `TrackEnum.isDone` call sites.

---

## 8. `Track` Class (lines 393–473)

### Class-level attribute
```python
keys = {
    'crosses': 'crosses', '-crosses': 'ncrosses', '+crosses': 'pcrosses',
    '-Crosses': 'nCrosses', '+Crosses': 'pCrosses',
    'for': '_for', 'id': 'id', 'cycle': 'cycle', 'c': 'cycle', 'action': 'action',
}
```
Maps dict-style string keys to attribute names. `__getitem__`/`__setitem__` delegate through this map.

### Constructor signature
```
Track(idn, cycle, _for: TrackEnum, data: dict = {})
```

**Port risk — mutable default:** `data={}` uses a mutable default dict. The reference uses this pattern; whether it is a bug (shared state) or intentional (never mutated after construction) must be verified at each call site. Do not "fix" to `None` without confirming call sites never rely on the shared dict.

### Instance fields initialized in `__init__`

| Field | Initial value | Counter role |
|-------|---------------|--------------|
| `crosses` | 0 | total crosses (gc) |
| `Ncrosses` | 0 | large-negative crosses |
| `Pcrosses` | 0 | large-positive crosses |
| `nCrosses` | 0 | capital-N-cross negatives (nC) |
| `pCrosses` | 0 | capital-P-cross positives (pC) |
| `ncrosses` | 0 | small-n-cross negatives (nc) |
| `pcrosses` | 0 | small-p-cross positives (pc) |
| `fcrosses` | 0 | first/negative small crosses (fc) |
| `scrosses` | 0 | second/positive small crosses (sc) |
| `mcC` | 0 | MAX_CAPACITY cross count |
| `_for` | `_for` | owning `TrackEnum` |
| `id` | `idn` | mc_id string |
| `cycle` | `cycle` | cycle sentinel (C1–C5 etc.) |
| `action` | `_for.action` | copied from TrackEnum at construction |
| `data` | `data` | arbitrary payload dict |

**Special case:** When `_for == MAX_CAPACITY`, `__init__` monkeypatches `self.isDone` with a lambda:
```python
self.isDone = lambda: _for.isDone(0, 0, 0, 0, self.mcC)
```
This replaces the instance's `isDone` call to only check `nC` threshold against `self.mcC`. The regular `isDone` method is **shadowed** for this track. Port this exactly — the lambda captures `_for` and `self` by closure.

### `addCross(c, C=False)` — line 427

Cross value `c` encodes magnitude and sign:

| `c` value | `C` | Effect |
|-----------|-----|--------|
| `.1` | False | `scrosses += 1`, `pcrosses += 1` |
| `1` | False | `scrosses += 1`, `Pcrosses += 1` |
| `-.1` | False | `fcrosses += 1`, `ncrosses += 1` |
| `-1` | False | `fcrosses += 1`, `Ncrosses += 1` |
| `.1` or `1` | True | `pCrosses += 1` |
| `-.1` or `-1` | True | `nCrosses += 1` |
| any | any | `crosses += 1` (always) |

**Port risk — branch order is load-bearing.** The `if c in (.1, 1)` check fires before `elif c in (-.1, -1)`. For `C=True`, only `pCrosses` or `nCrosses` is incremented, and neither `scrosses`/`fcrosses` nor the small-cross sub-counters are touched. Maintain this exact branching.

### `subCross(c, C=False)` — line 443

Mirror of `addCross` — decrements instead of increments. Exact same branch structure. `crosses -= 1` always.

### `isDone()` — line 460

Delegates to `self._for.isDone(pcrosses, ncrosses, crosses, pCrosses, nCrosses, Pcrosses, Ncrosses, fcrosses, scrosses)`.  
Positional arg order matters — must match `TrackEnum.isDone(pc, nc, gc, pC, nC, Pc, Nc, fc, sc)`.

### `reset()` — line 464

Resets: `crosses`, `ncrosses`, `pcrosses`, `nCrosses`, `pCrosses`, `mcC` to 0. Does **not** reset `Ncrosses`, `Pcrosses`, `fcrosses`, `scrosses`.

---

## 9. `Tracker` Class (lines 475–505)

`typing.MutableSequence[Track]` backed by `self._data: List[Track]`.

Implements: `__getitem__`, `__setitem__`, `__delitem__`, `__len__`, `insert`. Standard MutableSequence — inherits `append`, `extend`, `remove`, `pop`, `__contains__`, `__iter__`, `__reversed__`, `index`, `count` from ABC.

### `addCross(c, C)` — line 493

Iterates `self._data` in order. For each track `j`:

1. If `j._for == MAX_CAPACITY` AND `C` is truthy → `j.mcC += 1`
2. If `j._for == SHORT_AFTER_2_CONSECUTIVE_MACDp_2ND_CROSS` AND `C` is truthy AND `c != 1` → `j.reset()`
3. Always: `j.addCross(c, C)`

**Port risk — iteration order:** All three operations happen on **each element** in sequence before moving to the next. The `reset()` call fires before `j.addCross(c, C)` on the same element, so the cross that triggered the reset is then added to zeroed counters.

### `subCross(i, c, C)` — line 501

Parameter `i` is accepted but **not used**. Iterates `self._data`:

1. If `j._for == MAX_CAPACITY` AND `C` → `j.mcC -= 1`
2. Always: `j.subCross(c, C)`

Note: The `SHORT_AFTER_2_CONSECUTIVE_MACDp_2ND_CROSS` reset guard is absent in `subCross`.

---

## 10. State Read / Written

All items are **module-level globals** set at import time. No instance state on the module itself — all state lives on `Track`/`Tracker` object instances that the engine (`__init__.py`) creates and manages.

| Name | Type | Mutable after definition |
|------|------|--------------------------|
| `inf` | float | No |
| `C1`–`C5`, `SLING_MDL_LL`, `SLING_MDL_HL` | int | No |
| `BUY`, `SELL`, `TP`, `VOID` | int | No |
| All `PERCENT_*`, `TWIN_*`, `SLING_*`, `MISC_*`, `VALID_*` tuples | tuple | No |
| `MAIN_SR_BREACHED`, `MAIN_SR_BREACHED__NEXTS`, `INCLUDE_TWIN1_LOGIC` | int | No |
| `C4_C2`, `C5_C2`, `C6_C2`, `C7_C2` | str | No |
| All `TrackEnum` instances | TrackEnum | No (they hold no mutable state) |
| `NEWS_VOID_ALL`, `NEWS_VOID_CURRENCY` | int | No |

Engine-managed mutable state (NOT in `types.py`, but owned here in concept):

| Name | Managed by | Notes |
|------|------------|-------|
| `Track.crosses` et al. | `__init__.py` via `Tracker.addCross`/`subCross` | Per-track cross counters |
| `Track.mcC` | `Tracker.addCross` | MAX_CAPACITY special counter |
| `Tracker._data` | `__init__.py` via `insert`/`remove`/`append`/`del` | List of active tracks |

---

## 11. Exclusion Edges

This module has **no System-B content**. Nothing in `types.py` lines 125–539 is excluded.

Adjacent exclusion boundary for the overall engine: `__init__.py:3468–4106` (AQ/single-story pass). `types.py` constants are used freely on both sides of that boundary but the module itself is fully in System-A scope.

---

## 12. Faithful-Port Risks (Summary)

| # | Risk | Detail |
|---|------|--------|
| R1 | `inf` as sentinel | `pc=inf` → `isDone` never fires via crossing. Any port that removes `inf` or defaults to 0 will auto-fire those tracks incorrectly. |
| R2 | `MAX_CAPACITY` lambda override | `__init__` monkeypatches `isDone` on the instance. A subclass or dataclass rewrite must replicate this. |
| R3 | `addCross` branch order | `c in (.1, 1)` before `c in (-.1, -1)`; `scrosses`/`fcrosses` only incremented when `C=False`. |
| R4 | `Tracker.addCross` reset-before-add | `reset()` fires on `SHORT_AFTER_2_CONSECUTIVE_MACDp_2ND_CROSS` before `addCross` in same loop iteration. |
| R5 | Mutable default `data={}` | Shared across `Track` instances if never assigned — verify call sites before "fixing." |
| R6 | Duplicate `num` 0x55 | `C3_BUY_CAPACITY_ROUTE.__eq__(CB_TP_2XP)` is `True`. Engine must distinguish by object identity. |
| R7 | `reset()` partial | `reset()` does NOT clear `Ncrosses`, `Pcrosses`, `fcrosses`, `scrosses`. |
| R8 | MR sentinel is `"MCEND"` | Not `"END"`. The `"END"` string in `EntryLogType` is for a different column (`EntryType`). |
| R9 | `MAIN_SR_BREACHED == 1 == True` | Integer `1` equals Python `True`; use strict integer comparison in engine code. |
| R10 | Label string typos are canonical | `"SHORY"`, trailing space in `"(MISC.) RR "` — copy verbatim. |
| R11 | `subCross(i, c, C)` ignores `i` | The `i` parameter is accepted but unused. Do not add logic for it. |

---

## 13. External Dependencies

`types.py` has minimal external imports:

| Import | Used for |
|--------|----------|
| `typing.List` | `SRManager._lines` type annotation |
| `typing` (module) | `typing.MutableSequence`, `typing.overload`, `typing.Union` |

No imports from `modules/cycles/`, `modules/base_indicator.py`, or any other engine module. `types.py` is a leaf dependency — safe to port independently.

`dataTransferDetail` (the MR sentinel function) lives in `modules/cycles/misc/C4Buy.py:157–204` and is a separate atlas entry (`C4Buy.py`). It is documented here only because it is the authoritative MR string emitter.
