# F-030 — pbtc 14:03-18:01 block root = key-7 MRM deleted at 12:08 by `track_active` suppression (extra coexisting lineage)

**Status:** ROOT PINNED (Session 119, pipe-side conclusive); monolith population dual-run = next step.
**Repo:** main_crypto (System A) · **Family:** F-006 track-population / lineage-coexistence (the DEEPEST root class).
**Supersedes** the F-028/F-029 "cap-lifecycle causes the missing block" thesis (DISPROVEN — cap lineage is faithful through 11:59).

## Symptom

pbtc scoped 95.9 %, capped by 20 in-scope `NoTime` rows = the **14:03-18:01 key-7 magnetic block** the
pipe never emits. F-028 (MSPdL dict-reorder) + F-029 (cap-id preserve + renew-format) made the cap lineage
byte-faithful to the monolith, and the pbtc **11:33/11:42/11:59** chain (`+1stC ResetValid,TPFS,RR` /
`2xn2ndC RMS` / **`2xn1stC to F03`**) now fires in BOTH pipe and ref — the `to F03` that spawns key-7. So
the missing block is the **SPAWNED key-7 track's lifecycle AFTER 11:59**, not the cap.

## Bisect (dual-run, each step traced)

1. `trace_pbtc_f03_lifecycle.py`: the pipe DOES spawn the key-7 `MISC_MAGROUTE_MAIN` at 11:59 (`key=['7']`,
   MP=0, id `0310-5200`); it lives to 12:06 (`-2ndC Nothing`, fc0sc1) then is GONE at 12:08. Only the older
   `0307-5000` lineage (STPF03→HITF03→RRF02, MP=2) continues.
2. CSV diff 12:08: **ref `2xn1stC TPFS,Magbuy`** (key-7 survives, MP advances) vs **pipe `-1stC HITivSTPiv`**
   (that's the `0307-5000` STPF03 — the key-7 emitted nothing and died).
3. `trace_pbtc_key7_death.py` (wraps `_run_magroute_main` for the key-7): at 12:08 the key-7 gets `cross=-1`
   (2xn1stC, fc 1→2, MP=0) and the handler returns **`delete=True`, no insert, no row** — with
   **`track_active(key-7.id) == True`** (true every candle 12:00-12:08).

## Root

The pipe deletes the key-7 at 12:08 via `_magroute_main.py:502` — `elif _prev_active and
_magroute_entry_log_has_prefix(...) → delete_track = True` — the faithful port of monolith `__init__.py:1250`
(`trackActive(id)==True and EntryLogType(...)!="" → DeleteTrack: True`). The gate fires because
**`track_active(key-7)==True`**: `track_active` (`tracker.py:49`, faithful port of `trackActive` :973)
returns True when an OLDER `MISC_C4_CAP/MAGROUTE/...` track (MP!=3) exists before `check_id`. The key-7's
id-time is `0310-5200` (10:52); the `0307-5000` STPF03 (07:50, MP=2) is older → `track_active=True`.

The monolith KEEPS the key-7 (it emits `2xn1stC TPFS,Magbuy` and runs the whole 14:03-18:01 block) — so its
`trackActive(key-7)==False`, i.e. the monolith does NOT have an older MP!=3 track suppressing the key-7 at
12:08. Confirmed by the ref CSV: the `0307-5000` lineage is NOT emitting `-1stC HITivSTPiv` at 12:08 (the
pipe's is). **⇒ the pipe carries an EXTRA coexisting older track** (the pipe split the lineage into two —
`0307-5000` STPF03 + a separate `0310-5200` born ~10:52 — where the monolith keeps ONE), and that extra
older track flips `track_active(key-7)` True → the AQ-prefix delete branch fires → key-7 dies → block lost.

**Both the `track_active` gate and the :502/:1250 delete are FAITHFUL.** The divergence is the **track
POPULATION** (an extra coexisting lineage), the same class as F-006 (aeth 07:00) — the deepest root.

## Next step (next session)

Dual-run the monolith track population at pbtc 12:04-12:12 (`trace_capcount_mono_pbtc_f03.py` — wraps
`DataDetailTable_new`, snapshots MAGROUTE_MAIN/STP_F03/HITFN_F03 ids+MP+`trackActive`). **It DID NOT
COMPLETE this session** — the monolith full `process_message` run OOMs/dies silently under accumulated
memory pressure (an environment issue, NOT the trace — `trace_pbtc_mono_prepcap.py` ran fine earlier when
memory was free). Run it ALONE at the start of a fresh session to confirm the monolith has ONE lineage (no
older MP!=3 suppressor of the key-7) and find WHERE the pipe's second lineage (`0310-5200`, ~10:52) is born
vs the monolith. Then trace that creation back (the over-split is the
fixable divergence; the `track_active` gate must NOT be weakened — R5). This is F-006-class, multi-session,
high regression risk (track_active drives emission/deletion across all pairs).

## Lineage birth (pipe-side, `trace_pbtc_lineage_birth.py` 09:30-12:10) + ref MC_id structure

PIPE has TWO lineages by 11:59:
- `0307-5000` (original cap, 07:50): key-3 MRM (09:34) → RR → MP=1 (10:52) → MP=2 (11:33) → **to-F03 →
  STPF03 (MP=2)** at 11:59.
- `0310-5200` (SECOND cap, **born 10:53**): → CAPBUY (key 1) → **key-7 MRM (MP=0)** at 11:59.

REF (`pbtc_orginal_main.csv`, MC_id) ALSO has two: **`c3567775`** (main: 10:44 → 11:59 `to F03`, then
**SILENT** — no row after 11:59) and **`0baeeb4f`** (key-7: 12:08 `TPFS,Magbuy` → 12:09 → 14:03 → 14:15).

**Refined root:** the F03 `mag_hit` successor id is `cId` (parent, 2-segment) in BOTH pipe (`_magroute_
builders.py:866/896/909/922`) and monolith (`__init__.py:771/777/782`) — so the STPF03 id-time matches.
The divergence is the **STPF03 LIFETIME**: the ref's `c3567775` STPF03 goes silent after the 11:59 to-F03
(closes / no emission), so at 12:08 only the key-7 exists → `trackActive(key-7)=False` → it survives. The
pipe's `0307-5000` STPF03 is still ACTIVE at 12:08 (emits `-1stC HITivSTPiv` — HIT-invalid, so it does NOT
close, stays alive) → it suppresses the key-7. **So the pipe's STPF03 over-lives** (its 12:08 STP-hit
evaluates HITiv/no-close where the monolith's likely closes earlier, or the monolith's STPF03 never
receives the 12:08 -1stC). This is the F03 STP-hit lifecycle (R-C / F-013/F-014 family) crossed with the
track_active population gate.

## Next step (next session)

Confirm via the monolith trace (run ALONE — OOM-prone): does the monolith's `c3567775` STPF03 exist at
12:08 and what does its -1stC evaluate to (close vs HITiv)? If it closes earlier, find the STP-hit-close
divergence (why the pipe's STPF03 stays alive). If it's simply gone, find where the monolith deletes it
after 11:59. The fix is the STPF03 lifetime, NOT the track_active gate (faithful, R5).

## Workflow `pbtc-stpf03-overlive-divergence` (Sonnet, Session 119) — confidence MEDIUM, no edit applied

3-agent Sonnet workflow (monolith trace ALONE → pipe analysis → synthesize). Outcome:
- **Batch-removal-timing theory REFUTED:** the monolith uses the SAME deferred `to_remove_tracker` +
  post-loop apply (`__init__.py:3421` dispatch, `:3881-3882` apply) as the pipe (`_core.py:476`, `:613-617`).
  Not the divergence.
- **Confirmed root direction:** the pipe's `0307-5000` STPF03 over-lives — born 11:59 (`_compute_f03_mag_hit`
  STPivHITiv, `_magroute_builders.py:885-924`, id=cid 2-seg → idt stays 07:50); first reaches isDone/n1stC
  only at 12:08, evaluates `HITivSTPiv` (`_f03_route.py:239-255`, delete+reinsert successor that KEEPS idt
  07:50, faithful to monolith `:723-733`); so an older MP≠3 STPF03 is still in the tracker when key-7 is
  dispatched → `track_active(key-7)=True` → faithful `:502` delete. The monolith's STPF03 has left the
  tracker / advanced past 10:53 before 12:08.
- **`track_active` (`tracker.py:49`=`:973`) and the `:502`/`:1250` delete are FAITHFUL — do NOT weaken (R5).**
  The edit belongs in the F03 STP-hit LIFETIME. THREE candidates, disambiguated only by the monolith trace:
  - **(A) birth-time:** monolith STPF03 born earlier than 11:59 → reaches n1stC before 12:08 (upstream
    cap→to-F03 MAGROUTE_MAIN timing). NOTE: the HITivSTPiv successor keeps `track.id` (idt unchanged both
    sides), so a reinserted STPF03 would STILL suppress — birth-time alone doesn't escape unless the chain
    terminates.
  - **(B) cross-seed:** monolith STPF03 receives its -1stC at an EARLIER candle (different fc/sc seeding at
    birth — F-014 family) → pipe reaches isDone one+ candles late.
  - **(C) route-validity (most likely):** monolith STPF03 evaluates a CLOSING route (HITvSTPv/HITivSTPv →
    MP-advance/exit, or double→MP=3) at its n1stC where the pipe evaluates the NON-closing `HITivSTPiv`
    (reinsert-only). Site: `_compute_f03_stp_hit` `_magroute_builders.py:945+` (ref `:785-826`) — the
    PdH/nPdL vs MSPdL/CBSPdL/C5_New validity predicate (HITiv-vs-HITv).
- **fix_candidate = "needs more data"; confidence = MEDIUM** → NO edit applied (user: apply only if high).

### DECISIVE next step (clean Sonnet session, run the monolith trace ALONE — it OOMs under any contention)

Wrap `trackActive` (or `DataDetailTable_new`) in the monolith, dump for candles 11:58-12:09: every track's
`(cycle, id, split(':')[1] idt, MP, fcrosses, scrosses)` + `trackActive(key-7.id)` return + which
`to_remove_tracker` entries were appended each candle. This answers: is the `c3567775` STPF03 present at
12:08? if gone, at which candle + via which route did it leave (→ disambiguates A/B/C)? does it receive its
-1stC at 12:08 or earlier? Both Sonnet-subagent monolith runs (PID 52160 ~20min, 63262 ~9min) OOM'd
silently (0 bytes) — the full `process_message` run is too memory-heavy; needs a genuinely idle machine.

## Candidate-C bug FOUND (magexit hardcode) — real R5 fix, but likely NOT the block-fix

`main_crypto/cycles/processors/tracker/_magroute_builders.py:1009` — `_compute_f03_stp_hit` returns
**`"magexit": False` HARDCODED for all 4 STP-hit routes**. The monolith (`__init__.py:785-826`) sets
**`magexit=True` for the two STP-VALID routes** (`HITvSTPv` :799, `HITivSTPv` :810 — i.e. `nPdL > pPdL`)
and False only for the STP-invalid ones (`HITvSTPiv` :819, `HITivSTPiv` :826). Faithful fix:
`magexit = n_gt_p` (close iff `nPdL > pPdL`, regardless of the HIT half). This is a genuine faithfulness
bug at the candidate-C site — the pipe's STPF03 can NEVER close via an STP-valid hit.

**BUT it is likely NOT the pbtc-block fix (confidence LOW):** the pipe's STPF03 at 12:08 evaluates
`HITivSTPiv` (`nPdL ≤ pPdL`, STP-invalid → stays in BOTH pipe and monolith), so the magexit fix doesn't
change the 12:08 outcome. And the ref CSV shows the monolith's `c3567775` STPF03 emits NOTHING after the
11:59 `to F03` — it goes silent IMMEDIATELY, not at 12:08. That points to **candidate B** (the monolith's
STPF03 is born already `isDone` — fcrosses=1 inherited at birth — and evaluates/retires at 11:59, whereas
the pipe's STPF03 reaches its first fc-cross only at 12:08). So the block-fix is most likely the STPF03
BIRTH cross-seed (B), with the magexit hardcode (C) a separate, 5-col-neutral-here faithfulness bug.

**Not applied** (user: apply candidate C only if confidence high — it isn't). The decisive monolith trace
(early-abort version, see below) must confirm: at what candle does the monolith's STPF03 evaluate STP-hit,
with what fcrosses/scrosses at birth, and via which route does it leave the tracker.

## Candidate C is a DEAD END (magexit field unused); terminal route logic is faithful — NOT applied

Deeper read of the consumer `_f03_route.py:121-255` (the port of monolith `F03STPTrack` :674-733): it
branches on **`route_name`**, NOT on `f03_result["magexit"]`. So the `magexit: False` hardcode in
`_compute_f03_stp_hit:1009` is a **DEAD value** for the track lifecycle (at most an AQ/order-close concern,
out of 5-col scope). The terminal handling is structurally FAITHFUL:
- `HITvSTPv`/`HITivSTPv` (:155) → MP++ + delete + exit to MISC_MAGROUTE_MAIN (ref :691-716)
- `HITvSTPiv` (:224) → delete + insert MISC_HITFN_F03
- `HITivSTPiv` (:239) → delete + **reinsert MISC_STP_F03 with `track.id` (idt stays 07:50)** ← over-live path
- `HITivSTPiv && two_ndcp==2` (:148) → MP=3 + delete (close)

So there is **no clean candidate-C edit** — fixing `magexit` changes nothing. The real divergence is
UPSTREAM and needs the monolith trace to pin: either (a) the F03 `mag_hit` ROUTE at the 11:59 `to F03`
differs (monolith creates a HITFN_F03 / different successor where the pipe creates an STP_F03 — the
`_compute_f03_mag_hit` HIT-validity predicate inputs PdHShrt/MSPdL/CBSPdL/nPdL), or (b) the STPF03's n1stC
route/cross-seed differs. **Confidence NOT high → candidate C NOT applied** (user condition). 

**The monolith trace is INTRACTABLE in this environment** — 4 attempts failed: 2 OOM (workflow Sonnet
subagent), and 2 where the early-abort (raise `_StopEarly` BaseException, then `os._exit`) NEVER fired
after 30-32 min despite `DataDetailTable_new(time: datetime …)` having the right signature — i.e.
`DataDetailTable_new` is not called per-candle in chronological order reaching 12:13 under this `process_
message` path, OR the run is simply too slow/heavy. **Next session: needs a genuinely idle machine AND a
trace hook on a per-candle function with a reliable `xlabels[cData]` time (like the working
`trace_pbtc_mono_prepcap.py` PrepCap wrapper) — wrap `F03STPTrack`/`F03` (route-decider) + `trackActive`
keyed on `MC.xlabels[i]`, NOT `DataDetailTable_new`.**

## Scope note

F-028 + F-029 are KEPT (faithful cap lineage: MSPdL preserved + cap-id constant + renew-format fixed),
regression-free, peth 100 %. They are necessary faithfulness fixes but 5-col-neutral — the parity blocker
is this F-030 track-population root.
