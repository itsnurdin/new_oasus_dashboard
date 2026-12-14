# SST / Crypto Set Story — naming + Set-numbering standard (user, 2026-10-23; current grammar 2026-11-11)

> Shared rule: canonical copy in the hub `new_main_crypto/.claude/rules/`, mirrored into every OASUS repo (`workspace-ssot.md`).
> Standard for the rows of `forex.sst` (page "Crypto Set Story" on the VM dashboard). Reference data = May 2025 rows
> (270 rows, batch 9–14 May is the cleanest). Tools in `new_main_dashboard/backend/migrations/`: `audit_sst_standard.py`
> (run before AND after every load), legacy gsheet loader `gen_sst_from_gsheet.py` + `verify_sst_vs_gsheet.py`.
> Log: `docs/workspace/Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md`; procedure: `docs/workspace/Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`.
> Writes to the server need fresh approval (R16).

> **CURRENT (read this first, 2026-11-12):** the Set Story rows are produced by System C (`new_main_aqset_story`), loaded per
> trading day (5-6, 6-7, 7-8 Sep 2026 so far). Grammar = the update of 2026-11-11 at the end of this file:
> `<pass|fail> <ACTION> - {tag}`; plain `{MaxCap +V}` / `{InV MaxCap +Vp}`; no `invalid-`. The older glossary lines below are
> history (4-5 Sep still carries the gsheet-era form). Engine knowledge base: `main_aqset_story.md`.

> **2026-11-02:** Sept 2026 days outside 4-7 Sep are loaded from the B script output (`gen_sst_from_b_output.py`, migration 025): label = B `SingleAction` part, no `#Set`, status `None`, empty glossary (user: no Set-Story logic). Days are replaced by System C rows one by one (migrations 029+, see `docs/workspace/DEPLOYMENT-PLAN.md`).

## `#Set=N` numbering (MANDATORY)
- Counted **per trading day (17:00–17:00), across ALL six charts**, per action type, in time order.
- `#Set=1` = the first occurrence of that action in the day; `#Set=2` = the second (found later in time); and so on.
- Simultaneous hits (same minute, several charts) share the cumulative count after the group (e.g. two charts hit at once → both `#Set=2`).
- Sheet `x.SET=N` already follows this; `x.SET=a --> HC x.SET=b` = user hardcode → use **b**. A row without `x.SET` gets the computed N.
- Actions that carry a Set: general-preMCE, 1-preMCE, 2-preMCE, 1-postMCE, 2-postMCE, 1SP cMCE, 0SP Blue cMCE, ShadowBlue VA1,
  RT Blue VA2 normal xPip, RT pink normal xPip. (Not: preAQ, cMCE, Blue vGVA xPip, Blue-VA2-XPip to eGVA, AQH/FrA/FSP/SVA rows.)

## Naming / columns
- `InV` prefix = Inversion detected before (`InV FrA1-nMR AO`); no `InV` = normal (`FrA1-nMR AO`). Never `FHR`.
- FSP range → one row `FSP` (Action Open) at the range start. `FrAn-nMR AC | nMRE-Landing | regSVA` → 3 rows (AC, `nMRE-Landing`, `regSVA`, same AQ).
- No word "Interrupt" and no word "turn" anywhere. An interrupted regSVA = row `regSVA` + status `#dePrio` + glossary `{SVA.3-1regSVA}`.
- **status** = short tokens only: `#tSP-N` (N = the sheet's tSP number, e.g. `#tSP-1`; blank number -> `#tSP`), `eGVA #tSP-N`, `#iSP`, `#dePrio`, `#isoeGVA`, else `None` (user 2026-10-28: numbered tSP).
- **glossary** = `{TOKEN}` when it passed, `invalid-{TOKEN}` when it failed (btSP, IQ/InV, SVA, RT Scan, MaxCap, ...).
- **AQH RTQ gates** (user 2026-11-02, replaces the `invalid-{X}` gate rule of 2026-10-28): every gate is shown with its result as
  `pass {X}` / `fail {X}`, gate names exactly as in the sheet — `{p-offPost.RTQ-1..3}`, `{p-offPre.RTQ-1..3}`, `{nonP-1SP.RTQ-1..3}`,
  and the sheet's `{nonP-0SP.RTQ-..}` (e.g. `-3or3`; HC `{p-offPre.RTQ-3or6}`). Never `invalid-` for a gate.
  - `pass gate to {X}` / `Gate {X}` = reached; result `pass` unless a later `fail RTQ {X}` -> `fail {X}` (one token per gate, legend order).
  - Unnumbered `fail RTQ` -> `fail {<family>.RTQ}` (e.g. `fail {nonP-0SP.RTQ}`); dropped when a later RTQ passed (superseded).
  - Placement: on the AQH row (`nP-0SP AQH xPip`, `P-offPost AQH xPip`, `P-offPre AQH xPip`); the pink row keeps btSP/IQ/SVA/RT Scan.
  - Code: `gate_tokens()` in `gen_sst_from_gsheet.py`; verifier check (8); loaded days fixed by `024_update_sst_sept4_to_sept7_aqh_gates.sql`.
- **Update 2026-11-03 (user):** (a) a gate that was reached and then failed shows BOTH tokens, in order: `pass {p-offPost.RTQ-1}`, `fail {p-offPost.RTQ-1}` (legend `pass gate to {X} fail RTQ {X}`; FXBTC/ABTC 5 Sep 10:57); (b) btSP / atSP results are `pass {X}` / `fail {X}` (e.g. `pass {vGVA.btSP-00}`, `fail {AQH.btSP-1a}`), never `{X}` / `invalid-{X}`; (c) `nP-0SP AQH xPip` rows carry NO RTQ gates (nonP-0SP has no gates). `InV` is a Set-Story concept only: the Single Story (System B) has no `InV` prefix. Migration `026_update_sst_btsp_gates_pass_fail.sql`.
- Personal-offPre AQH -> `P-offPre AQH xPip` (gates) + `Inversion-P-offPre` (IQ `pass IQ to {X}` -> `{X}`), same split as P-offPost.
- `Action Close` for every row incl. cMCE-type; FrA/FSP AO rows `Action Open`. Personal AQH = `P-offPost AQH xPip` (not "(Personal-offPost)").
- Split rows: pink normal → `RT pink normal xPip #Set=N` + `nP-0SP AQH xPip`; personal AQH → `P-offPost AQH xPip` + `Inversion-P-offPost` (inversion type in the Story-Action column, as in the sheet; user 2026-10-28).
- The sheet's `[MRn]` tag is NOT part of a story name (`RT pink normal xPip #Set=3`, never `... [MR1] #Set=3`; user 2026-10-28). Original text stays in the row-mapping CSV.
- No data loss: every sheet row must exist in the DB with the same AQ; run `verify_sst_vs_gsheet.py` before AND after each load.
- **Update 2026-11-10 (user, supersedes the glossary lines above):** no `invalid-` prefix any more; every outcome token is `pass {X}` / `fail {X}` (gates, btSP/atSP, IQ/InV-Qual, InV-iSP.SIM, InV.<type>.AQH, RT Scan, FSP/SVA/FHR-EZreg lanes, lockouts, eGVA): interrupter that takes `pass`, holder that loses `fail` (e.g. regSVA `#dePrio` `fail {SVA.3-1regSVA}`); only `{MaxCap +V}` / `{InV MaxCap +Vp}` stay plain. `nP-0SP AQH xPip` rows now carry their RTQ result (`pass {nonP-0SP.RTQ-3or3}` / `fail {nonP-0SP.RTQ}`), reversing (c) of 2026-11-03. Source: System C `docs/spec/examples/sst_naming_standard.md`; audit `backend/migrations/audit_sst_standard.py`.
- **Update 2026-11-11 (user, supersedes the `pass {X}` text above):** every outcome token names its action: `<pass|fail> <ACTION> - {tag}`, e.g. `pass RTQ - {nonP-0SP.RTQ-3or3}`, `pass btSP - {AQH.btSP-2}`, `pass interrupt - {SVA.3-1regSVA}`, `fail RT - {RT Scan}`, `fail IQ - {InV-Qual.1}`; actions RTQ / btSP / atSP / RT / IQ / InV / interrupt / eGVA / FrA (System C `tokens.action_of`); `{MaxCap +V}` / `{InV MaxCap +Vp}` stay plain. Loaded for 5-6 Sep by migration 037.
  The word `interrupt` stays forbidden in story_action and status; in the glossary it is allowed only as the action label `pass interrupt - {X}` / `fail interrupt - {X}` (audit_sst_standard.py).
- **Update 2026-11-12 (user):** new status `#isoeGVA #dePrio` = the tSP holder is dePrio'd AND turned ISO-eGVA anoChart on the same row
  (sheet 'turn iSOeGVA anoChart' + 'dePrio # tSP-cC'; 7-8 Sep FXETH 8 Sep 02:03 FSP `fail interrupt - {FSP.3-4}`, System C ebec25f,
  migration 041). Only this order; `audit_sst_standard.py` `ALLOWED` lists it.
- **Update 2026-11-13 (user):** the reached RTQ gate bracket is its own token `pass Gate - {F.RTQ-N}` (sheet 'Gate {X}' / 'pass gate to {X}'),
  followed by the RTQ result: `pass RTQ - {F.RTQ-NorM}` (passed, e.g. 7-8 Sep FXETH 8 Sep 01:50 `pass Gate - {p-offPre.RTQ-3}`,
  `pass RTQ - {p-offPre.RTQ-3or6}`) or `fail RTQ - {F.RTQ-N}` (reached and failed; replaces the `pass {G}` reached token of 2026-11-03 (a)).
  A reached numbered gate is `pass Gate - {F.RTQ-N}`; when NO gate of the family is reached every gate is listed as `fail Gate - {F.RTQ-N}` (update 2026-12-13 below, D-46); nonP-0SP prints its passed gate alone. Audit: `audit_sst_standard.py` `GATE_REACHED`.
- **Update 2026-11-13 (user, whole September from System C, migrations 050 / 051):** `0SP pink cMCE` carries `#Set=N` like `0SP Blue cMCE`
  (Lucid '0.SP pink/Blue-MCE' is a Set marker; C AMB-78, own counter per action type). 'Never FHR' is a story-name rule: Lucid tags in the
  glossary keep their text (`pass interrupt - {FHR-EZreg.1-1}`). `audit_sst_standard.py` C_DAYS = every Sept 2026 trading day.
- **Update 2026-11-14 (user):** a btSP scan in which no if-branch fires still shows its pass: `pass btSP - {neutral}` (Lucid JItaP1DVCZmL
  'Always valid by virtue of no if-statement'; System C AMB-14, migration 053; reverses 'tanpa token' of 2026-11-13).
- **Update 2026-11-14 (user, B P21; amended D-7, user 2026-12-01 "Close positif pertama"):** `nP-1SP AQH xPip` = the AQH of the 1.SP active cycle (first POSITIVE (aq > 0) MR1 close after the first PostZone cMCE; negative / zero closes are skipped, an out-of-band positive still ends the search,
  0.1 <= AQ < 9.3). With no RT pink row in the same minute it carries its own AQ (CONV-09 refinement, sheet 9-10 Sep fxbtc 08:24 '1.1'). Migration 054.
- **Update 2026-11-16 (user, sheet 9-10 Sep HC2):** a family-void RTQ attempt shows its Lucid tag: `fail RTQ - {VoidRTQattempt.nonP1SP-3}`
  (allAQH-0a/0b, nonP1SP-1..4); the iSP dePrio of an InV FrA1 AC with InV-AQ >= 10p shows `fail interrupt - {FHR.InV-AQdePrio}`. Migration 055.
- **Update 2026-11-16 (user, second answer):** a sheet `--> HC Set=0` on a #k-postMCE marker means the marker does not exist: no Single
  Story label (repo A `single_story_label_hardcodes.csv`) and no Set Story row (C `drop` scope; 9-10 Sep peth 10 Sep 02:25). VoidRTQattempt
  is its own step after the RT scan and before the usual RTQ; the p-offPost gate voids print `fail RTQ - {VoidRTQattempt.PoffPost-N}` (not the
  gate pass + fail). The RT Scan token of an nP-1SP AQH without an RT pink row sits on the AQH row. Migration 057.
- **Update 2026-11-18 (user):** `{FSP.2-3}` = the Lucid K1.32vjXzIqx Blue vGVA FSP.2 ShadowVoid clause (text tag `{FSP.2-eGVAtrig}`) and it
  also fires on the #2-postMCE marker (System C AMB-123): 7-8 Sep pbtc 8 Sep 03:05 `FSP` `#tSP-3` `pass interrupt - {FSP.2-3}` (sheet HC3
  AD-AI row 190). The kept holder's row shows its own `#tSP-N`. Migration 058.
- **Update 2026-11-18 (user, second):** the VoidRTQattempt step prints its own result: `valid void - {VoidRTQattempt.<rule>}` when a rule fires
  (only the valid ones), else every rule of the AQH's own family as `invalid void - {..}` (nonP-1SP: nonP1SP-1..4, p-offPost: PoffPost-1/2/3a/3b)
  before the gates; `valid` / `invalid` only with the action `void`. A valid void does not enter the Inversion scan (System C AMB-124;
  9-10 Sep fxbtc / abtc 10 Sep 08:24). `audit_sst_standard.py` VOID. Migration 059.
- **Update 2026-11-19 (user):** Set Prio is SHARED during an active eGVA (System C AMB-125, Lucid CzRxN42jyYBi / XHG~oU4dpIWX): a vGVA /
  AQH / Set-eGVA take keeps the eGVA holders (`eGVA #tSP` charts stay until 11:01); a Set-eGVA trigger dePrios a holder only in an XHG Win
  zone (an AQH in SVA.3 / FHR.3 shares: 3-4 Sep peth `#dePrio` at its 05:03 cMCE). 7-8 Sep = sheet HC4 (AD-AI 239-305); aeth 8 Sep 03:04
  'HC Blue vGVA xPip' is an `insert` row of `set_story_hardcodes.csv` (AMB-126). Migration 061.
- **Update 2026-11-19 (user, audit D3):** vGVA atSP `{vGVA.atSP-1}` / `{2a}` compare the PostAQ progress (FrA1-AC / cMRE-Landing /
  cMCE) of the CURRENT AQH / vGVA xPip tSP-currChart only (System C AMB-127, Lucid s0c-eZwWGlw7), in the Lucid if/elif order; a ShadowVoid
  interrupter still wins the FSP (7-8 Sep aeth 03:04 `{vGVA.atSP-1}` + pbtc `fail interrupt - {FSP.2-1a}`); an already ShadowVoid holder
  gets no `{FSP.2-3}` (AMB-128). Migration 062.
- **Update 2026-11-19 (user, HC4 strikethrough):** a struck-through sheet cell does not exist: System C `drop` hardcode (now also for a B row
  part, e.g. `ShadowBlue VA1`, `RT Blue VA2 normal xPip turn eGVA trigger`, and `3-postMCE`). 7-8 Sep aeth 01:03 / 03:22 / 08:02 dropped; cascade
  accepted (fxeth 01:50 `pass RTQ - {p-offPre.RTQ-3or5}` `#tSP-3`, pbtc 03:02 `{vGVA.atSP-2a}` + `pass interrupt - {FSP.3-1a}`). Migration 063.
- **Update 2026-11-20 (user):** a cMCE that hits SIM a vGVA xPip of its chart is no '0.SP pink/Blue-MCE' (System C AMB-129; 7-8 Sep fxbtc /
  abtc 8 Sep 01:07): fxeth 01:50 keeps `fail RTQ - {p-offPre.RTQ-3}` + Inversion, pbtc 03:02 `{vGVA.atSP-2b}`. Migration 064 (replaces the 063 cascade).
- **Update 2026-11-20 (user, AMB-130):** {vGVA.atSP-1} 'Set=0ct. tSP-currChart PostAQxPipClass progress' also holds with no AQH / vGVA tSP-cC
  (7-8 Sep pbtc 8 Sep 03:02 `pass atSP - {vGVA.atSP-1}`, was {2b}). Migration 065.
- **Update 2026-11-21 (user, D-6 / AMB-131):** a plain cMCE (MC that hit an xPip) is no '0.SP pink/Blue-MCE': only the B parts `0.SP Blue MCE`
  / `0.SP pink MCE` count (no eGVA, no normal xPip, no SIM vGVA). Changes only pbtc 16-17 Sep (17 Sep 10:31 `pass RTQ - {nonP-0SP.RTQ-1}`);
  Migration 066 (applied 2026-11-21).
- **Update 2026-12-02 (user, D-9 / AMB-154):** the vGVA btSP glossary uses only the tags under the heading 'vGVA xPip' of Lucid s0c-eZwWGlw7
  ({3} {3a} {3aa} {3b} {4} {5a-5b} {00} {01} {6}..{13}); the part above the heading ({vGVA.btSP-1} / {2} / {3c} / {3d} / {4a}, and the
  YES-eGVA note of its {4} copy) is disabled. No Sept row changes (C month byte-identical, 897 rows); no migration.
- **Update 2026-12-13 (operator D-46 'List every gate scanned', System C AMB-174 `c3c92b8`, audit D `b8c9131`):** the RTQ gate scan is always
  visible: when no gate of the AQH family is reached, the glossary lists every gate of that family in Lucid legend order as
  `fail Gate - {F.RTQ-N}`, then `fail RTQ - {F.RTQ}` (void tokens first; family void / gate void / RT Scan lost / nonP-0SP unchanged).
  `Gate` is no longer always `pass`. With D-45 (B P41, Personal AQH counts only MC-end markers strictly before the row) loaded by
  migration 109 (Nov 2026, OA-INC-26; poly-ethusd TD 24-25 Nov 25 Nov 03:19 `P-offPre AQH xPip` `pass Gate - {p-offPre.RTQ-1}`).
