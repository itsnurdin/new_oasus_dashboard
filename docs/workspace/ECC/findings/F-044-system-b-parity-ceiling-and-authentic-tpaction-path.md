# F-044 — System B parity ceiling = AC/AO invocation (TPAction); authentic-TPAction is the only faithful unlock

**Status:** ✅ ground-truthed (Session 121, multi-turn). Read-only analysis + 1 reverted measured experiment.
**Repo:** main_aqsingle (System B) · **Family:** TPAction-reconstruction limit · supersedes F-042/F-043 framing.
**TL;DR:** the entire remaining post-B34 gap converges on one root — the per-candle AC-vs-AO invocation —
which is decided by the authentic `TPAction` and CANNOT be faithfully reconstructed from the static CSV
columns (proven by a column-collision test). The only faithful 100% path is authentic TPAction in the feed.

## 1. The root (verified from 6 independent fields)

Production decides AC vs AO per candle at `aqsingle.py:328`:
```python
process_orders = process_order(...) if AQ_data['tpaction'] and AQ_data['orders'] else None
```
i.e. AC path (Zone*Check, which writes cMC/cMR/Xpip/zone/route) runs iff an authentic `TPAction` exists.
`TPAction` is used 68× in aqsingle.py and is the backbone: its EXISTENCE picks AC/AO, its
`cMP/lMP/id_mag/CloseTime` drive `cMR`→`cMR-id`→`checkActiveMRMC`→zone routing→`cMC-id`→SVAcnt→GTAtype→MRFlag.

Every remaining diverging field traces to the AC/AO decision:
| Field | Root |
|---|---|
| cMC-id | AC-path re-lock fires/not (row 227: harness over-fires AC via `TPRMS` substring) |
| SVAcnt | AC-path Zone3Check increment |
| PreTotal | AC-path Zone02Check over-fire |
| vGVAFlag → Z1.1/Z3 | route_type ← AC-path cycle-change (row 684: under-fires AC) |
| route.type | AC-path cycle-change |
| cMR-id | AC-path cycle-lock at END candles (cMP/lMP reconstruction is ALREADY correct; engine just doesn't run AC there) |

## 2. The harness ALREADY hardcodes from columns — and it can't be 100% (collision proof)

`compare_output.py:_intercept_ref_row` (200+ lines, tuned via B22/B24/L-117–L-122) reconstructs `tpaction`
from `action`/`mr`/`entrytype`/`exittype`/`mc_id`. That gets ~46–68%. The ceiling is PROVEN by a
column-collision test (peth, brute-force AC/AO oracle):
- **21 signatures `(action, entrytype, exittype, mr, crossnum)` are IDENTICAL but production chose AC vs AO
  differently** — 528 candles. E.g. `('', '-', 'FSA(c)-1', '1', '')` = 4 AC / 5 AO; `('-2ndC','-','-','1','n2ndC')` = 1 AC / 7 AO.
- No column-based rule can be right on both sides of a collision. The deciding factor (cumulative tracker
  TPAction state) is not in per-candle columns.
- A measured route-on-hit AC-suppression rule scored net +2.25 across all 6 pairs BUT was wrong on 44/79
  aeth veto-matched rows → REVERTED (faithfulness > net, L-188/L-193).

Note: the AC/AO over-fire is modest (~105 peth candles); the bulk of the gap is the downstream VALUE
cascade + cMC-id UUID (F-010) + warm-start (F-001).

## 3. Why the frozen reference can't be regenerated (it's irreproducible)

`reference_static_data_aqsingle/*.csv` = production PostgreSQL exports (README) with FIXED 28 columns; no
`TPAction`/order-state column (it's runtime state). Even the generator (the monolith) cannot reproduce them:
- **F-001:** months of warm EMA → cold re-run shifts cross timing → early window can't match.
- **F-010:** `mc_id = uuid4()` (monolith `__init__.py:2585/3406`) → never matches across runs.
Hence 100% byte-exact vs the warm CSVs is impossible by construction (UUID + warm-start), independent of code.

## 4. Authentic TPAction — where it lives

- **main_crypto** builds it faithfully: `GlobalState.TPAction` (`state_models.py:49`), appended in
  `cycle_engine.py:336-350` (`{orders, CloseTime, cMP, lMP, id_mag}`) — but `row_builder.py` DROPS it at export.
- **Monolith** builds it (`__init__.py` TPAction.append sites) when `AQlogic` runs.
- **`pipeline_runs/may_2025_A_to_B/run_orginal_main.py`** runs the monolith on cold May 2025 →
  `{pair}_orginal_main.csv` (has A-side + `AQSingleData` B-output, but not TPAction). The monolith HAS run
  successfully here, so a single capture run is feasible (OOM-prone; run one pair, fresh process).

## 5. The faithful path (in progress)

Capture authentic TPAction by monkeypatching `misc.aqsingle.AQlogic` during a monolith run (R3-safe), then
test `main_aqsingle` against the monolith's own cold-May output fed with that authentic TPAction. This is the
System-A parity model extended to B (B vs reference_main_crypto on the same cold input), and it dissolves both
blockers (TPAction-missing + irreproducibility). Outcome is decisive either way:
- If B matches the monolith given authentic TPAction → B logic is faithful; the residual gap is purely
  TPAction reconstruction → fix is in the FEED (add TPAction/`ac_ran` to the reference), not in B.
- If B still diverges → real B bugs, now testable against authentic input.

100% vs the WARM production CSVs remains impossible (UUID + warm EMA); the achievable faithful target is
B-vs-monolith on reproducible cold input with authentic TPAction.
