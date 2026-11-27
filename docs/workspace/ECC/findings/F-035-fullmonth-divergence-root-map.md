# F-035 — Full-month divergence ROOT MAP (where the ~1,700 in-scope missing/divergent rows come from)

**Status:** MAPPED (Session 119). Diagnostic finding — the full-month (not 300-row) in-scope work.
**Repo:** main_crypto (System A) · **Family:** F-006 creation + F-012 cross-depth + F-027 RR-Maxcap.

## Context

The 300-row (`--limit 300`, May 1-3) parity was effectively 100% in-scope, but the FULL month
(`--limit 5000`) is ~94-98%: global crossnum 0 · MR 149 · TpPdLtime 269 · TpPdLnum 546; NoTime 104-224/pair.
Classified (`classify_fullmonth_diffs.py`): **~2,365 in-scope vs ~353 OOS (F-026 companion)**. The dominant
in-scope class = **1,700 missing/divergent ROUTE rows** (671 timestamp-absent + 1,029 content-divergent).

## Symptom-level clustering (`cluster_missing_routes.py`) — looks distributed

The 1,700 missing rows are spread across the whole month (43-92/day), all cross-types (-1stC 274, 2xn1stC
209, …), all MR levels (MR2 454, MR1 430, MR3 419, MCEND 190), and **294 distinct lineages** (top lineage
33 rows; top 38 cover 50%, top 93 cover 80%). No single lineage/date/cross-type dominates the SYMPTOMS.

## Root-level clustering (`cluster_earliest_divergence.py`) — concentrates into a few mechanisms

Taking the EARLIEST divergence per lineage (first route row that fails to triple-align) reveals shared
roots:

- **294 lineages diverge: 100 at BIRTH (first route row), 194 mid-lineage.**
- **🎯 TOP CLUSTER — `3xn2ndC [FS] → 3xn1stC [RR Maxcap +0]`: 70 lineages (~24% of all diverging
  lineages).** After an `FS` on a 3xn2ndC, the pipe mishandles the `RR Maxcap +0` route at the following
  3xn1stC. First-divergent action `RR Maxcap +0` = 73 total (70 from this transition). This is the single
  highest-leverage isolatable candidate (related to F-027, which already touched the `RR Maxcap +0` /
  `action_needs_mr_close` handling). `RowBuilder.tableinfo` maps action `"RR Maxcap +0"`→`"RR"` (`:1170`).
- **~100 BIRTH/creation divergences** — `<birth> → n2ndC` 36, `<birth> → n1stC` 32, `<birth> → 2xn2ndC`
  16, … = the missing-track-CREATION family (F-006/F-028 cap-lifecycle / creation-anchor), spread across
  cross-types but all at the lineage's first row.
- Smaller mid-lineage clusters: `-2ndC → -1stC` 23, `5xn1stC → 5xn1stC` 21, `-1stC → 2xn2ndC` 13.
- First-divergent MR-level: MCEND 86 (many lineages diverge at their end transition), MR1 62, MR2 38.

## Interpretation / next targets

There is NO single root that fixes the full month, but the work concentrates into ~3 mechanism families,
in leverage order:
1. **`RR Maxcap +0` route at 3xn1stC-after-FS (~70 lineages)** — the cheapest, most concentrated; an
   F-027/F-034-style single route-handler fix is plausible. **Attack first.**
2. **Track creation at birth (~100 lineages)** — the F-006/F-028 missing-track-creation family
   (cap-lifecycle / creation-anchor). Multi-session, but high count.
3. **Mid-lineage cross-depth/MP drift (~124 lineages)** — the F-012/F-034 family at scale.

## Tools

`classify_fullmonth_diffs.py` (in-scope vs OOS), `cluster_missing_routes.py` (symptom clustering),
`cluster_earliest_divergence.py` (root clustering). All read existing CSVs; run with
`PYTHONPATH=<workspace>`. Standard metric = full-month (`--limit 5000`).
