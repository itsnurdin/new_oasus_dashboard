# Cross-Version Comparison Report

**Generated:** 2026-06-09  
**Method:** Compare pipeline output of each version against every other version  
**Metric:** Rows where `(time, crossnum)` exist in both AND all 5 columns match exactly  
**5 columns:** `time | crossnum | MR | TpPdLnum | TpPdLtime`  
**Data file:** `docs/main_crypto/data/cross_version_comparison.csv`

---

## Versions Compared

| ID | Version | Source |
|----|---------|--------|
| V5 | `V5_maincrypto` | `/Users/nurdin/Documents/SERVER_OASUS/main_crypto` |
| V6 | `V6_refmaincrypto` | `oasus_dev/reference_main_crypto` |
| OM | `orginal_main` | original script runner (−2h timezone for amarkets/fx) |
| RS | `ref_old_script` | `forex_terupdate_7_crypto` (older cycles, 462,818b) |

---

## Summary: V5 vs V6 vs orginal_main vs ref_old_script

### aeth (AMarkets ETH/USD)

| Pair | A rows | B rows | Common keys | 5-col match | % of common |
|------|--------|--------|-------------|-------------|-------------|
| V5 vs V6 | 4,395 | 4,395 | 4,395 | **4,395** | **100%** |
| V5 vs orginal_main | 4,395 | 4,434 | 63 | 10 | 15.9% |
| V5 vs ref_old_script | 4,395 | 3,477 | 53 | 9 | 17.0% |
| V6 vs orginal_main | 4,395 | 4,434 | 63 | 10 | 15.9% |
| V6 vs ref_old_script | 4,395 | 3,477 | 53 | 9 | 17.0% |
| orginal_main vs ref_old_script | 4,434 | 3,477 | 3,477 | **3,477** | **100%** |

**Key finding:** V5 = V6 (identical). orginal_main = ref_old_script (identical within shared keys).  
V5/V6 dan orginal_main/RS hampir tidak overlap — hanya 63 common keys dari 4,395+ rows.

---

### abtc (AMarkets BTC/USD)

| Pair | A rows | B rows | Common keys | 5-col match | % of common |
|------|--------|--------|-------------|-------------|-------------|
| V5 vs V6 | 3,639 | 3,639 | 3,639 | **3,639** | **100%** |
| V5 vs orginal_main | 3,639 | 3,648 | 56 | 7 | 12.5% |
| V5 vs ref_old_script | 3,639 | 2,867 | 41 | 5 | 12.2% |
| V6 vs orginal_main | 3,639 | 3,648 | 56 | 7 | 12.5% |
| V6 vs ref_old_script | 3,639 | 2,867 | 41 | 5 | 12.2% |
| orginal_main vs ref_old_script | 3,648 | 2,867 | 2,867 | **2,867** | **100%** |

**Key finding:** Same pattern as aeth. V5/V6 vs OM/RS: only 41-56 common keys.

---

### peth (Poly ETH/USD) ★ Perfect Agreement

| Pair | A rows | B rows | Common keys | 5-col match | % of common |
|------|--------|--------|-------------|-------------|-------------|
| V5 vs V6 | 4,403 | 4,403 | 4,403 | **4,403** | **100%** |
| V5 vs orginal_main | 4,403 | 4,403 | 4,403 | **4,403** | **100%** |
| V5 vs ref_old_script | 4,403 | 3,382 | 3,382 | **3,382** | **100%** |
| V6 vs orginal_main | 4,403 | 4,403 | 4,403 | **4,403** | **100%** |
| V6 vs ref_old_script | 4,403 | 3,382 | 3,382 | **3,382** | **100%** |
| orginal_main vs ref_old_script | 4,403 | 3,382 | 3,382 | **3,382** | **100%** |

**Key finding:** ALL versions agree 100% for peth. Every pair of versions produces identical output  
for any row that exists in both. ref_old_script has fewer rows (3,382) but they all match V5/V6/OM.

---

### pbtc (Poly BTC/USD) ★ Perfect Agreement

| Pair | A rows | B rows | Common keys | 5-col match | % of common |
|------|--------|--------|-------------|-------------|-------------|
| V5 vs V6 | 3,850 | 3,850 | 3,850 | **3,850** | **100%** |
| V5 vs orginal_main | 3,850 | 3,850 | 3,850 | **3,850** | **100%** |
| V5 vs ref_old_script | 3,850 | 3,019 | 3,019 | **3,019** | **100%** |
| V6 vs orginal_main | 3,850 | 3,850 | 3,850 | **3,850** | **100%** |
| V6 vs ref_old_script | 3,850 | 3,019 | 3,019 | **3,019** | **100%** |
| orginal_main vs ref_old_script | 3,850 | 3,019 | 3,019 | **3,019** | **100%** |

**Key finding:** Same as peth — all versions agree perfectly for pbtc (Poly pairs).

---

### fxeth (FX ETH/USD)

| Pair | A rows | B rows | Common keys | 5-col match | % of common |
|------|--------|--------|-------------|-------------|-------------|
| V5 vs V6 | 4,418 | 4,418 | 4,418 | **4,418** | **100%** |
| V5 vs orginal_main | 4,418 | 4,407 | 53 | 10 | 18.9% |
| V5 vs ref_old_script | 4,418 | 3,455 | 30 | 1 | 3.3% |
| V6 vs orginal_main | 4,418 | 4,407 | 53 | 10 | 18.9% |
| V6 vs ref_old_script | 4,418 | 3,455 | 30 | 1 | 3.3% |
| **orginal_main vs ref_old_script** | 4,407 | 3,455 | 49 | **0** | **0.0%** |

**Key finding:** fxeth is the worst case. orginal_main and ref_old_script share 49 keys but  
**zero rows match** on all 5 columns — they diverge completely even for shared timestamps.

---

### fxbtc (FX BTC/USD)

| Pair | A rows | B rows | Common keys | 5-col match | % of common |
|------|--------|--------|-------------|-------------|-------------|
| V5 vs V6 | 3,616 | 3,616 | 3,616 | **3,616** | **100%** |
| V5 vs orginal_main | 3,616 | 3,585 | 50 | 3 | 6.0% |
| V5 vs ref_old_script | 3,616 | 2,769 | 33 | 0 | 0.0% |
| V6 vs orginal_main | 3,616 | 3,585 | 50 | 3 | 6.0% |
| V6 vs ref_old_script | 3,616 | 2,769 | 33 | 0 | 0.0% |
| **orginal_main vs ref_old_script** | 3,585 | 2,769 | 18 | **0** | **0.0%** |

**Key finding:** V5 vs ref_old_script = 0 matches. orginal_main vs ref_old_script = 0 matches.

---

## Cross-Version Heatmap (% of common keys that match)

| | V5 | V6 | orginal_main | ref_old_script |
|---|---|---|---|---|
| **V5** | — | aeth:100% abtc:100% peth:100% pbtc:100% fxeth:100% fxbtc:100% | aeth:16% abtc:13% peth:100% pbtc:100% fxeth:19% fxbtc:6% | aeth:17% abtc:12% peth:100% pbtc:100% fxeth:3% fxbtc:0% |
| **V6** | identical | — | same as V5 | same as V5 |
| **orginal_main** | | | — | aeth:100% abtc:100% peth:100% pbtc:100% fxeth:0% fxbtc:0% |
| **ref_old_script** | | | | — |

---

## Key Findings

### Finding 1: V5 ≡ V6 — Completely Identical
`V5_maincrypto` and `V6_refmaincrypto` produce **identical output** for all 6 pairs.  
100% match on all common keys (which is all keys — same row count too).  
The 590-byte difference in `cycles/__init__.py` has zero behavioral effect.

### Finding 2: Poly Pairs Agree Across ALL Versions
`peth` and `pbtc` show **100% agreement** between every pair of versions for all shared rows.  
This is because Poly pairs use the same -3h timezone in all versions, and the business logic  
path taken by Poly data happens to be identical across all cycles versions tested.

### Finding 3: AMarkets/FX Pairs Split Into Two Groups
There are **two distinct groups** for amarkets/fx pairs:

| Group | Versions | Behavior |
|-------|---------|---------|
| Group A | V5, V6 | -3h timezone, cycles 353,950/354,540b |
| Group B | orginal_main, ref_old_script | -2h timezone, older cycles |

Within each group, versions agree 100%.  
Between groups: only 41-63 common keys (time matches) out of 3,500-4,400 rows — because  
the -1h timezone difference shifts timestamps, making (time, crossnum) keys non-overlapping.

### Finding 4: fxeth/fxbtc Are Most Divergent
Even the small overlap between Group A and Group B timestamps yields near-zero matches:
- fxeth: orginal_main vs ref_old_script = **0 matches** out of 49 common keys
- fxbtc: V5 vs ref_old_script = **0 matches** out of 33 common keys

These pairs diverge in business logic (MR, TpPdLnum, TpPdLtime) even on the rare rows  
where timestamps happen to align between the two groups.

### Finding 5: ref_old_script Has Fewer Rows
`ref_old_script` consistently has fewer rows than V5/V6/orginal_main:
- peth: 3,382 vs 4,403 (77%)
- pbtc: 3,019 vs 3,850 (78%)
- aeth: 3,477 vs 4,395-4,434 (79%)

The old cycles version (462,818b) generates fewer tracks/rows — different detection sensitivity.

---

## Conclusion

There are effectively **3 distinct pipeline behaviors** across the 4 versions:

| Pipeline Behavior | Versions | Poly pairs | AMarkets/FX pairs |
|------------------|---------|-----------|------------------|
| **Behavior A** (current) | V5, V6 | ✅ Identical | -3h, cycles 353k/354k |
| **Behavior B** (legacy) | orginal_main | ✅ Identical to A | -2h, same cycles |
| **Behavior C** (old) | ref_old_script | ✅ Identical to A/B (subset) | -2h, old cycles 462k |

For **production use**, V5 or V6 (identical) is the correct baseline.  
For **Poly pairs**: all versions agree — any version is valid.  
For **AMarkets/FX pairs**: only V5/V6 have correct -3h timezone matching the current system.
