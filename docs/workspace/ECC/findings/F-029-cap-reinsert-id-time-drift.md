# F-029 — cap reinsert minted a new id-time (pipe) vs preserved `TrackObj.id` (monolith) → cap-lineage drift

**Status:** RESOLVED (Session 119) — cap-id preservation + renew-format fix LANDED (faithful, regression-free,
5-col-NEUTRAL). The cap-id drift was NOT the missing-block cause; block-root redirected to the post-11:59
key-7 F03 lifecycle (F-012 family). TDD `test_f029_cap_reinsert_preserves_id.py` GREEN.
**Repo:** main_crypto (System A) · **Family:** R-A cap-lifecycle reconstruction (the F-028 deeper root).

## Symptom

After the F-028 dict-reorder fix preserved the cap's accumulated MSPdL (95920.29) through reinserts, the
pbtc **14:03→18:01 key-7 / MP=2→MP=3 magnetic block (20 in-scope NoTime rows)** was STILL never created by
the pipe. Same family on fxeth (07:10–08:34 / May-1 08:37–09:09 blocks). pbtc scoped 95.9 %, fxeth 96.0 %.

## Bisect — dual-run cap-population traces (07:50–09:35)

Built `trace_capcount_{mono_,}pbtc.py` (full C4_CAP population per candle: id-time, typeCap, fc/sc, MSPdL):

| | MONOLITH (`trace_pbtc_mono_prepcap.py`, `trace_capcount_mono_pbtc.py`) | PIPE (`trace_capcount_pbtc.py`) |
|---|---|---|
| cap id-time | **constant `0307-5000`** 07:51 → 08:46+ (through every reinsert) | **drifts** `0307-5200`→`0308-0800`→`0308-1300`→`0308-3600` |
| MSPdL | 95920.29 preserved (F-028) | 95920.29 preserved (F-028) ✓ |
| reinserts | 07:52, 08:08, 08:13 — same id reused each time | each reinsert mints a NEW id-time |
| cap fate | one lineage survives → feeds the ~09:28+ magroute | lineage **dies 08:47**, single magroute key=['3'] @ 09:34 |

## Root (both sides, code + trace confirmed)

The monolith `CAP_INSERT` magdata carries **`'id': TrackObj.id`** (`reference_main_crypto/modules/cycles/
__init__.py:1778` for the 0.1 / negative-2ndC reinsert, `:1798` for the +2ndC 1xcap reinsert). So the
reinserted `MISC_C4_CAP` **keeps the original id (and creation id-TIME)** — the monolith cap is ONE lineage
from creation through the cap→magroute transition. Only the new `Track(... )` resets the cross counters.

The pipe (`main_crypto/cycles/processors/tracker/_cap_handlers.py:230, :296`) minted
`new_id = str(uuid4()) + ":" + time.strftime("%Y%m-%d%H-%M%S:")` on each reinsert → the cap's id-TIME
drifted forward each reinsert. That id-time is the **creation anchor** consumed by `trackActive` /
`trackActive_delOldDoubleCap` (id-time `<` / `==` comparisons, `__init__.py:1017/1044`), the magroute
lineage, and `TpPdLtime`. A drifting id-time flips the older/newer comparisons → the wrong cap is
marked/blocked → the cap dies early (pbtc 08:47) → MP stalls at 2 → the to-F03 that spawns key-7 (14:03+)
never fires. (The cap-buy transition `:284` already preserved `track.id`; only the two reinserts were wrong.)

## Fix (faithful — mirrors the ref)

`_cap_handlers.py:230` and `:296`: `new_id = track.id` (was `str(uuid4()) + ":" + time.strftime(...)`),
mirroring `'id': TrackObj.id`. The old track is deleted (`delete: True`) and the new Track inserted with the
same id (resets cross counters only) — exactly the monolith's delete-`j` + insert-`Track(TrackObj.id, …)`.

TDD: `test_f029_cap_reinsert_preserves_id.py` (RED→GREEN: reinsert `new_track.id == track.id`).
F-028's `test_f028_cap_reinsert_preserves_mspdl.py` still GREEN (id change is orthogonal to MSPdL).

## First attempt — id-preservation ALONE regressed (the diagnostic that found the coupling)

`new_id = track.id` at both reinsert sites ALONE: aeth NoTime **0→44**, peth **100→99**, pbtc 95.9→91.7,
MR 3→6. Reverted. The workflow `cap-lifecycle-id-coordinated-port` (5 agents, NOT-REFUTED) code-verified
that NO `<`-ordering consumer needs editing (the del_old_double_cap callers/line 509 already pass fresh or
correct ids per monolith :1253/:3406). Cross-referenced with the empirical regression, the culprit was a
**pre-existing latent bug the id-preservation EXPOSES**: the renew-cap mint at `_cap_handlers.py:1423` used
`time.strftime("%Y-%m-%d%H-%M%S:")` (stray dash after `%Y`) → an id UNPARSEABLE by `_parse_id_time`
(hc.py:124 `"%Y%m-%d%H-%M%S"`) and unlike the monolith renew (`__init__.py:2585`). Preserving cap ids
extends cap lifetime so a renew-cap coexists with a survivor during `track_active`/`_parse_id_time`
iteration → `strptime` ValueError → swallowed by the dispatch `try/except` (L-187) → silent track drops =
aeth NoTime 0→44.

## Fix (faithful, regression-free) — TWO coupled edits

1. `_cap_handlers.py:1423` — `"%Y-%m-%d%H-%M%S:"` → **`"%Y%m-%d%H-%M%S:"`** (= monolith :2585 + `_parse_id_time`).
2. `_cap_handlers.py:230` and `:296` — `new_id = str(uuid4())+…` → **`new_id = track.id`** (= monolith
   `'id': TrackObj.id` :1778/:1798).

The format fix alone is baseline-neutral; with it in place the id-preservation is regression-free.

## Results — faithful + safe, but 5-col-NEUTRAL (cap-id was NOT the missing-block cause)

Per-pair regen + measure (both fixes): scoped 5col = aeth 98.1 · abtc 99.5 · peth **100** · pbtc 95.9 ·
fxeth 96.0 · fxbtc 99.5; MR 3 · TpPdLnum 20 · TpPdLtime 0 — **EXACTLY baseline** (peth held 100, aeth
NoTime stayed 0). The pipe cap now holds idt `0307-5000` constant through every reinsert (= monolith;
`trace_capcount_pbtc.py`), so the fix is faithful — but it does **not** change 5-col output.

**Why the missing block did NOT recover (the cap-id thesis is DISPROVEN):** dual-run `trace_pbtc_0847_branch.py`
shows the pipe's cap transitions to `MISC_C4_CAP_BUY` at 08:47 (1xCap=1, 2xCapPdH=96309 > nS50=96250) —
**matching the monolith's `→capinsert`** (the earlier "cap dies at 08:47" reading was an artifact: the
lineage becomes a CAP_BUY, which the C4_CAP-only count doesn't show). And the pbtc 11:33 (`+1stC
ResetValid,TPFS,RR`) / 11:42 / **11:59 (`2xn1stC to F03`)** chain now fires in **both** pipe and ref. So
the cap-lifecycle (MSPdL via F-028 + cap-id/format via F-029) is faithful through the `to F03` that spawns
key-7. **The pbtc 14:03-18:01 block's true root is the post-11:59 key-7 F03 track lifecycle** (the spawned
track's later crosses diverge) — a separate, deeper root in the **F-012 cross-depth family**, NOT the cap
lineage.

## Conclusion

F-029 LANDED two faithful, regression-free, 5-col-neutral fixes (renew-format + cap-id preservation) that
make the pipe cap lineage match the monolith. It **disproved** that the cap-lifecycle causes the pbtc/fxeth
missing-track blocks. **Next root (next session):** the post-11:59 key-7 `MISC_HITFN_F03`/F03 track
lifecycle — dual-run the spawned key-7 track from 11:59 forward to find where its crosses diverge from the
ref's 14:03-18:01 emissions. Kept both fixes (faithful + safe + prerequisite). Lesson: L-188 (faithful-in-
isolation can regress via a coupled pre-existing bug; map the surface first — the workflow + empirical
cross-ref found it).
