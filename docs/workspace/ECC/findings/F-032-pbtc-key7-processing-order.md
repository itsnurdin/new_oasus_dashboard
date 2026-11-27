# F-032 — pbtc key-7 deleted at 12:08 (post-F-031): to-F03 successor inserted at idx+1, not head

**Status:** ✅ RESOLVED (Session 119). The pbtc-specific residual after F-031. Monolith order confirmed
(dual-run); root = the to-F03 successor track insert index; faithful 2-site fix landed, regression-free.
**Repo:** main_crypto (System A) · **Family:** F-006 track-population/order (deepest class) · pbtc-only.

## Resolution (Session 119)

**Root (confirmed by dual-run):** at the pbtc **11:59→12:00** transition two tracks change cycle type —
0307-5000 (MAGROUTE_MAIN → STP_F03, the "to-F03") and 0310-5200 (CAP_BUY → MAGROUTE_MAIN key-7). The
**monolith inserts the to-F03 successor at the HEAD (index 0)** (`tracker.insert(index+1 if
maginsert['index'] != 0 else 0, ...)`, reference `__init__.py:3438`; F03() always sets `INSERT_MAG_DATA
"index":0`) and appends the key-7 → order `[STPF03, CAP, key-7]`. The **pipe inserted the STP_F03 at
`idx+1`** (`_core.py` is_magroute_main path, ignoring the maginsert index) and, combined with its
batch-remove-then-insert (stale pre-removal indices, reverse-index order), produced the **reversed**
order `[key-7, STPF03, CAP]`. Because the tracker is processed in list order, the pipe dispatched the
newer key-7 FIRST — while the older STP_F03 was still MP=2 (its 12:08 magexit→MP=3 hadn't run) — so the
key-7's `track_active` delete-gate (`_magroute_main.py:502` = monolith `:1250`) saw the STP at MP=2 and
over-deleted the key-7 (the pbtc 14:03-18:01 block went missing).

**Dual-run proof:** `trace_mono_tracker_order_1208.py` (monolith @12:08 = STPF03@0, CAP@1, key-7@2;
STPF03 magexit=True) vs `trace_pipe_tracker_order_1208.py` (pipe @12:08 = key-7@0, STPF03@1, CAP@2).
`trace_pipe_insert_ops_1159.py` + the monolith insert-sequence trace pinned the swap to the 11:59 batch:
pipe `INSERT idx=2 key-7` then `INSERT idx=1 STPF03` (reverse-sorted) → `[key-7, STPF03]`.

**Fix (faithful, 2 sites + 1 consumer):**
- `_magroute_main.py` — both to-F03 branches (`route_val=="F03"` :446 and the 3xn `RMS/F03` :613) set
  `insert_idx_override = 0` when `mag_ins["index"] == 0` (the monolith rule); returned as
  `lifecycle["insert_idx"]`.
- `_core.py` — the `is_magroute_main` insert honors `lifecycle["insert_idx"]` when present, else `idx+1`.

**Result (scoped, `compare_5col_coldstart.py all --limit 300`):** pbtc 95.9→**96.4** (NoTime 20→**0**,
14:03-18:01 block fully recovered, recovered rows clean — global TpPdLnum still 20, MR still 3); aeth
98.1→98.2, fxeth 96.0→96.3; abtc/fxbtc held; **peth held 100**. No pair regressed. Global MR 3 /
TpPdLnum 20 / crossnum 0 / TpPdLtime 0 unchanged. TDD `test_f032_tof03_head_insert.py` GREEN.

**Residual:** pbtc's remaining gap (96.4) is the F-026 AQlogicAC companion-TpPdLnum class (AQ-gated, out
of System-A scope). fxeth NoTime 5 = the F-028/F-029 cap-lifecycle missing-track family (separate root).

---

## Original analysis (pre-resolution, kept for reference)

## Symptom (post-F-031)

F-031 made pbtc's `0307-5000` STPF03 evaluate `HITivSTPv` at 12:08 → exit to `MRM[0307-5000] key=R5 MP=3`
(close), recovering 14:03. BUT the key-7 (`0310-5200`, MP=0) is STILL deleted at 12:08, so pbtc 12:09-13:17
+ 14:15-18:01 remain `NoTime` (pbtc 5col-neutral 95.9). aeth/fxeth/fxbtc fully recovered; only pbtc has
this extra layer.

## Root (pipe-side confirmed)

`trace_pbtc_key7_death.py` (post-F-031): at 12:08 the key-7 gets `cross=-1` and the handler returns
`delete=True` with **`track_active(key-7)==True`** — same as before F-031. The STPF03 exit (`HITivSTPv` →
`track_data["MP"]=3`, `_f03_route.py:158`) mutates the STPF03's MP to 3 in-place, which `track_active`
EXCLUDES (MP!=3 filter) — so IF the STPF03 were processed before the key-7, `track_active(key-7)` would be
False and the key-7 would survive. It is True ⇒ **the pipe processes the key-7 (`0310-5200`) BEFORE the
STPF03 (`0307-5000`) exits**, so the STPF03 still has MP=2 when the key-7 calls `track_active`. The
monolith keeps its key-7 (ref MC `0baeeb4f` emits `2xn1stC TPFS,Magbuy` at 12:08) ⇒ it processes the older
STPF03 first (→ MP=3) OR orders the tracker so the key-7 is not suppressed.

This is a **tracker processing/insertion-ORDER divergence** at the 11:59 transitions: the pipe's lineage
snapshot shows `MRM[0310-5200](key-7)` listed BEFORE `STPF03[0307-5000]` (newer-before-older), so the
key-7 is dispatched first. The monolith likely orders older-first (by id-time / insertion index). The
`track_active` gate and the `:502` delete are FAITHFUL (R5) — the fix is the track ORDER, not the gate.

## Next step (monolith confirm + fix)

Dual-run the monolith tracker ORDER at pbtc 11:59-12:08 (hook `F03`/`F03STPTrack` keyed on `xlabels[cData]`
+ snapshot `[ (id, cycle, MP) for t in tracker ]` each candle; run ALONE — monolith full run OOMs;
delegate to a Sonnet subagent). Confirm the monolith processes `0307-5000` before `0310-5200` at 12:08.
Then find where the pipe inserts the 11:59 to-F03 STPF03 / the cap-buy→key-7 MRM at the wrong relative
index (the `tracker.insert(index, ...)` sites) vs the monolith, and port the index faithfully. HIGH
regression risk (track order drives all pairs) — TDD + all-6 regen + peth-100 gate.

## Scope note

F-031 (the STP-seed fix) is KEPT — it recovered aeth/fxeth/fxbtc and is faithful. F-032 is the pbtc-only
residual on top. pbtc's other diffs (TpPdLnum) are F-026 (AQ-gated, out of System-A scope).
