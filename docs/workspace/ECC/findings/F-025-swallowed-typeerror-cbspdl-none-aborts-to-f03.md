# F-025 — Swallowed TypeError (CBSPdL=None) silently aborts `2xn1stC → to F03`

**Status:** FIXED (Session 118) · **Repo:** main_crypto (System A) · **Family:** R-A (magroute)
**Supersedes the F-012/F-006 aeth-07:00 hypotheses** (cross-depth off-by-one, dispatch skip,
RR_F02→MAGROUTE re-creation seed) — all of those were **disproved** by clean instrumentation; the
true root is a swallowed exception. Keep F-012 for the fxeth/pbtc cross-depth thread, but the aeth
07:26 MR ref=3/pipe=2 is THIS.

## Symptom

aeth 2025-05-03, 5-col parity: MR ref=3/pipe=2 from 07:26 onward; aeth capped at **83.3%** (300 rows).

## Root cause (ground-truthed, candle-for-candle)

At aeth **07:00** the R5 `MISC_MAGROUTE_MAIN` (id-time 0303-2400, MP=1) takes a real fc-cross
(`cross=-1`). Everything up to the route decision is **faithful**:

- The dispatch loop (`_core.py`) **does** call `_run_magroute_main` at 07:00 (verified with an
  external wrapper — an earlier gated trace hid the call).
- `data['Cross'].fC == 1` → `MagCrossDef` returns **`2xn1stC`** (correct; the pipe's cross-depth seed
  is faithful — `data['Cross']` = fC1/sC1 at 06:50, matching the monolith's 06:49).
- `TrackerQuery.track_active(R5) == False` → `_prev_active == False` (correct).
- `MagneticRouteEngine.determine_route("2xn1stC", …)` returns **`route='F03', action='to F03'`**
  (correct — matches the monolith's `mag_route='F03'`).

So the `elif not _prev_active and route_val == "F03":` branch (`_magroute_main.py:446`) **is entered**.
It then calls `self._compute_f03_mag_hit(...)` (`:450`), which **raises**:

```
TypeError: '>=' not supported between instances of 'float' and 'NoneType'
  _magroute_builders.py:881  c5_cbs_ok = (pdh_shrt >= ms_pdl or pdh_shrt >= cbs_pdl) and (...)
```

`cbs_pdl` is `track_data['PdLMag']['CBSPdL'] == None` (key present, value None), with `ms_pdl == inf`
→ `pdh_shrt(1824.18) >= inf` is False, so Python evaluates `pdh_shrt >= None` → **TypeError**.

That exception is **swallowed by the per-track `try/except` in the dispatch loop** (`_core.py:171`,
logs + `continue`), so:
- the `to F03` transition (delete + insert F03 successor) **never applies** — the pipe keeps laddering
  → MR ref=3/pipe=2 from 07:26;
- `data['Cross'].fC` was already bumped 1→2 at `_magroute_main.py:292` *before* the crash, so the
  cross-depth still looked correct downstream (this is why the off-by-one hypothesis was a red herring);
- the call "vanished" from any cycle-gated trace, which masqueraded as a "dispatch skip."

The monolith never crashes here because its `data['PdLMag']['CBSPdL']` is the **inf** no-constraint
sentinel (confirmed: `trace_mono_f03_aeth.py` → aeth 07:00 `MSPdL=inf, CBSPdL=inf`), so
`pdh_shrt >= inf` is cleanly False and `c5_cbs_ok` short-circuits to False.

## Where the None came from

The R5 MAGROUTE_MAIN is created at the **06:49→06:50 `MISC_HITFN_F03 → MISC_MAGROUTE_MAIN`** transition
(NOT the RR_F02 path), by `F03RouteMixin._make_fo3_hit_magroute_main_data` (`_f03_route.py:713`, the
`MAGROUTE_DATA('R5','HIT3n2nC_NEW')` port). That builder already coalesces `MSPdL`→inf (via
`_hit_ms_pdl_for_magbuy`) but line 746 left `CBSPdL: pdl_hit.get("CBSPdL", -inf)` — and the upstream
`PdLHit.CBSPdL` is a leaked **None**, so it passed straight through. The monolith's `HIT3n2nC_NEW`
carries `j_data['PdLHit']['CBSPdL']` directly (variables.py:480), which is the inf sentinel.

## Fix (faithful, surgical)

`_f03_route.py:_make_fo3_hit_magroute_main_data` — coalesce a **present-but-None** CBSPdL to **inf**
(the monolith's carried sentinel for this lineage, symmetric with the inf MSPdL it already produces):

```python
_cbs_pdl = pdl_hit.get("CBSPdL", -inf)
if _cbs_pdl is None:
    _cbs_pdl = inf
... "CBSPdL": _cbs_pdl,
```

Missing-key default left at `-inf` (never occurs for a faithful lineage; the monolith always carries
the value). **Distinct from F-013** (sibling `_stp_hit_c5_valid`), which coalesces None→**-inf** for the
4n2nC_C5 / STP-hit lineage — different branch, different seed default. The sentinel here is inf, proven
by the monolith F03 trace.

## Result (300 rows, vs reference_main_crypto)

| pair | before | after |
|------|--------|-------|
| aeth | 83.3% | **93.0%** |
| MR (all pairs) | 82 diffs | **55 diffs** |

peth held 100%; abtc/pbtc/fxeth/fxbtc unchanged. Zero regression. Suite: **423 passed, 2 failed**
(the 2 are the pre-existing global-tracker isolation fails `test_cap_tracks_purged_on_f02_mcend` +
`test_pipeline_pair_state_reset`, unchanged all session; 423 = 420 prior + 3 new F-025 tests).
TDD: `main_crypto/tests/test_f025_hit3n2nc_cbspdl_none.py` (3 tests, RED→GREEN).

## Lesson (→ LESSONS-LEARNED)

The per-track `try/except` in the dispatch loop (`_core.py:171`/`:597`) **silently swallows real
porting bugs** — a leaked `None` reaching a `>=`/`<=` comparison raises TypeError, the track is dropped,
and a transition vanishes with no visible error, presenting as a "logic divergence" or "dispatch skip."
F-013 hit the same class (STP-hit). **When a transition the monolith takes simply doesn't happen in the
pipe and the route/gate/depth all look faithful, suspect a swallowed exception** — wrap the handler with
an external `try/except` that re-raises and prints the traceback (see `trace_dispatch_0700_aeth.py`).
Audit all `PdLMag`/`PdLHit` MSPdL/CBSPdL reads for present-but-None before `>=`/`<=` (the monolith never
has None; the pipe leaks it through `.get(k, default)`).
