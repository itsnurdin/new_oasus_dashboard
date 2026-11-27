# F-042 — System B next-roots roadmap (post-B34), with main-loop corrections to the agent investigation

**Status:** ✅ ground-truthed (Session 121). Read-only investigation (7 Explore agents) + main-loop re-verification.
**Repo:** main_aqsingle (System B) · **Family:** parity-leverage ordering (L-192) · agent re-verification (L-194/L-196).
**Use this as the next-session starting map — but RE-VERIFY each fix against the live spec before implementing.**

## Context

After B34 (Xpip `inf→None`, F-041) the per-pair parity is aeth 68.4 · abtc 53.1 · peth 55.1 · pbtc 47.8 ·
fxeth 46.4 · fxbtc 54.2. A read-only `Explore`-agent workflow (`aqsingle-root-investigation`, 7 agents,
590k tok) localized the next roots. The agent ranking is recorded below **with corrections** — three of its
top picks did not survive main-loop verification (L-194/L-196). Tools built this session (read-only,
reusable): `/tmp/cooccur.py` (per-row diff-SET leverage) and `/tmp/field_dump.py <pair> <dotted.field> [N]`
(first-N divergences of any field with parent-dict context + star = only-this-field rows).

## Post-B34 single-field leverage (pure "★ only-this-field" rows → exact if just that field fixed)

| Field | peth | fxbtc | aeth | Notes |
|---|---|---|---|---|
| `AQcnt.Fpfa.SVAcnt` | 193 | 133 | 57 | + `{SVAcnt,GTAtype}` cluster 120/102/53 |
| `cMC-id` | 52 | 183 | 75 | + `{cMC-id,GTAtype}` 101 fxbtc |
| `GTAtype` | 47 | 58 | 97 | standalone + many clusters |
| `AQcnt.FrA` | 107 | 47 | 66 | + `{FrA,DomainName,GTAtype,…}` clusters |
| `{MRFlag.cMR,MRFlag.nMR}` | 166 | — | 209 | always a 2-field cluster (one root sets both) |
| `AQcnt.PreTotal` | — | 129 | — | pair-specific |
| `cCycle` Z1.1↔Z3 cascade | 141 | (92 pbtc) | 75 | drags ~8 fields per row |

## The six roots (agent finding → MAIN-LOOP CORRECTION)

1. **SVAcnt over-count (~326 ★ rows).** Agent: harness Step-3c (`compare_output.py:709-714`) fires
   `fpfa_hit` after Zone3Check set `DomainName='cMCELanding'` → double `+=1` at
   `ao_fpfa_processor.py:201/247`; proposes adding `'cMCELanding'` to the Step-3c exclusion.
   **CORRECTION:** this is a HARNESS change → master-prompt §2.3 requires "provably wrong vs spec." The
   harness fires multiple per-timestamp calls to mirror production's per-ROW invocation; whether production
   would also increment must be PROVEN by tracing the `AQlogic` per-row dispatch (`aqsingle.py:~1982-2105`,
   AC gate `:2018` vs AO gate `:2071`) before touching the harness. **NOT proven this session — verify first.**

2. **MRFlag cMR/nMR (~375 cluster rows; medium conf).** Agent: port lacks `resetDataGlobal` time-boundary
   reset (`aqsingle.py:1314-1343`, called from `:1114/:1138/:1247/:1298`); `engine.reset()` exists but is
   never called. **discriminator_exists=NO** — a genuine multi-site lifecycle port (hour-boundary +
   `setPrioTimestamp` tracking + `activeMRMC=='cMCEHit'` gate). **DEFER (port-lifecycle-first, riskiest);**
   its leverage overlaps the Z1.1↔Z3 cascade, so true marginal value is unknown until #6 is settled.

3. **GTAtype / IsoSafe stale-read (~155 ★ rows).** Agent: `zone3_processor.py:156` reads cached
   `fpfa['IsoSafe']`; spec `IsoSafevalidation` (`aqsingle.py:1624-1629`) recomputes at point-of-use
   (`isoregfp` if `FrA is None or FrA<0` else `safefp`). Fix = recompute before each GTAtype read.
   **CORRECTION:** **depends on FrA being correct** (IsoSafe is a function of FrA) — do AFTER FrA. Engine-code
   fix, plausible but discriminator currently absent at the read sites.

4. **cMC-id (~183 ★ fxbtc).** Agent: harness feeds 8-char `mc_id`; "inject full UUIDs into the harness."
   **CORRECTION — likely MISDIAGNOSED:** `compare_aq` (`compare_output.py:454-457`) ALREADY prefix-matches
   cMC-id, so an 8-char engine value matches a full-UUID ref. The 183 diffs are **different-prefix** (e.g.
   engine `d6f6b02c` vs ref `3934fc40-…`) = a lock-VALUE mismatch (the ref's cMC-id is a value LOCKED on an
   earlier candle; the engine emits the current candle's id_mag). This is an ENGINE lock-lifecycle bug
   (`lock_ids`/`SeacrhnlockIdMagCycle :557`/`setlockIDMRMC :1841`/`resetDataGlobal`), NOT harness data-prep.
   **Re-localize before any fix.**

5. **FrA (~173 ★ rows).** Agent: change `aq_single_state.py:45` `"FrA":0`→`"FrA":None` (high conf, zero risk).
   **CORRECTION — UNFAITHFUL, REJECTED:** the spec's live `dataTemp()` **line 56 is `'FrA': 0`** (the agent
   read only the commented template at `:42`). Port init `0` is FAITHFUL; and `lock_ids` (`va_processor.py:242`)
   ALREADY resets `FrA=None` on a new cycle. The divergence (engine `SvAFrAZone` vs ref `FSP`, FrA=0.0 vs
   None) is a deeper **wrong-branch** issue in the FrA/Xpip-FSP discriminator — port the missing FrA→None
   reset path / branch (`aqsingle.py:562/570/718/726/906`), not the init.

6. **Zone Z1.1↔Z3 cascade (~430-500 rows; biggest leverage, discriminator=NO).** Agent: remove the
   `!= 'Z1.1'` guard at `zone12_processor.py:426` so cCycle transitions Z6→Z3 (the Z1.1 setter,
   ShadowSS-AQH `aqsingle.py:1363-1368`, was skipped per L-071 → guard is dead in the test path).
   **CORRECTION — GATED:** a cascade shortcut that is only "faithful" because ShadowSS-AQH was never ported.
   Do NOT land before #1/#3/#5 are measured on a clean baseline. If the cluster stays pure after those, the
   guard-removal is an acceptable documented shortcut; if it shifts, PORT ShadowSS-AQH properly instead.

## Corrected next-session order (leverage-ordered, ENGINE-code first, re-verify each)

1. **SVAcnt** — first PROVE the AC/AO mutual-exclusivity claim by tracing `AQlogic` dispatch; only then
   decide harness-vs-engine. Highest leverage (~326).
2. **FrA wrong-branch** — port the SvAFrAZone-vs-FSP discriminator / the missing FrA→None reset path
   (engine code; do NOT touch the faithful `dataTemp` init).
3. **GTAtype/IsoSafe** — recompute IsoSafe at point-of-use (AFTER FrA is correct).
4. **cMC-id** — re-localize as a lock-VALUE bug (engine lock lifecycle), not harness truncation.
5. **Z1.1↔Z3 cascade** — decide guard-removal vs ShadowSS-AQH port on the clean post-1-4 baseline.
6. **MRFlag/resetDataGlobal** — last; multi-site time-boundary lifecycle port.

**Discipline (this session proved its value):** every agent fix is a LEAD, not a validated change (L-194);
read the live (uncommented) spec before any init/default fix (L-196); scrutinize any fix that edits the
parity HARNESS rather than the engine (risk of gaming the metric, master-prompt §2.3); check NEWLY-broken
rows not just net (L-193); track absolute ★ counts not the % ratio (L-192).
