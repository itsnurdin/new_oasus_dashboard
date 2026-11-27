# Pipeline Versions — Detailed Reference

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Last Updated:** 2026-06-09

---

## Version Inventory

### V5_maincrypto ✅ RUNNABLE — Primary Baseline

| Field | Value |
|-------|-------|
| **Path** | `/Users/nurdin/Documents/SERVER_OASUS/main_crypto` |
| **main1.py size** | 21,889 bytes |
| **cycles/__init__.py size** | 353,950 bytes |
| **Timezone offset** | -3h (hardcoded in loaddatastatic) |
| **NPY data source** | `reference_main_crypto/datastatic/` |
| **Status** | ✅ Fully runnable, produces all 6 pairs |
| **CSV output** | `pipeline_runs/may_2025_A_to_B/rows/{pair}_V5_maincrypto.csv` |
| **Date range tested** | 2025-05-01 → 2025-06-07 |

**Notes:**
- This is the "production" main_crypto directory
- Uses `-3h` timezone for all pairs (both amarkets and fx)
- Peth achieves 99% parity — highest of all versions
- Other pairs 44-54% due to warm-start cascade divergence

---

### V6_refmaincrypto ✅ RUNNABLE — Identical to V5

| Field | Value |
|-------|-------|
| **Path** | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_main_crypto` |
| **main1.py size** | 21,889 bytes |
| **cycles/__init__.py size** | 354,540 bytes |
| **Timezone offset** | -3h |
| **NPY data source** | `reference_main_crypto/datastatic/` (same files) |
| **Status** | ✅ Runnable, output 100% identical to V5 |
| **CSV output** | `pipeline_runs/may_2025_A_to_B/rows/{pair}_V6_refmaincrypto.csv` |

**Notes:**
- cycles file is 590 bytes larger than V5 but has **zero behavioral difference** on May 2025 data
- MD5 of output CSVs differs from V5 (due to minor write-path formatting differences) but all 5 parity columns are byte-for-byte identical
- Purpose: frozen reference snapshot for reproducibility

---

### orginal_main ⚠️ PARTIAL — Timezone Issue

| Field | Value |
|-------|-------|
| **Path** | `/Users/nurdin/Documents/SERVER_OASUS/main_crypto` (original script runner) |
| **Timezone offset** | **-2h** (amarkets/fx), -3h (poly) |
| **Status** | ⚠️ Runs, but aeth/abtc/fxeth/fxbtc have 0% match |
| **CSV output** | `pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv` |

**Notes:**
- Uses `-2h` offset for amarkets and fx pairs → all timestamps shift by 1h vs V5/V6
- This causes time mismatch on all non-poly pairs
- peth/pbtc still match because poly pairs use -3h in this version too
- **Root cause:** `original_main` uses `main2.py` which has `-2h` hardcoded for non-poly

---

### ref_old_script ❌ POOR — Different Version

| Field | Value |
|-------|-------|
| **Path** | `/Users/nurdin/Documents/Work/Projects/OASUS Project/forex_terupdate_7_crypto` |
| **cycles size** | 462,818 bytes |
| **Status** | ❌ Cannot run on May 2025 data (pandas incompatibility) |
| **CSV output** | Pre-generated: `pipeline_runs/may_2025_A_to_B/rows/{pair}_ref_old_script.csv` |

**Notes:**
- Different, older cycles version (462,818 bytes vs 353,950/354,540)
- Pre-generated CSVs exist but are from older pipeline run
- peth=76%, everything else ~0%
- Not useful as a baseline — different business logic era

---

### refactor_crypto ❌ NOT COMPARABLE

| Field | Value |
|-------|-------|
| **Path** | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto` |
| **Architecture** | Clean Python rewrite (modular packages) |
| **cycles/__init__.py size** | 7,648 bytes (stub) |
| **Entry point** | `run.py` (async) |
| **Status** | ❌ Cannot produce comparable pipeline output |

**Notes:**
- This is `refactor_crypto` — the target architecture for future development
- Extracted from main_crypto into modular packages: `cycles/`, `aq/`, `core/`, `trading/`
- `cycles/__init__.py` is a 7,648-byte stub (not the full 353,950-byte monolith)
- The business logic extraction is in progress (Phase 4 as of session 86)
- **Cannot be used for parity testing** — it does not yet implement full cycle detection

---

### new_main_crypto ❌ NOT RUNNABLE (Rust)

| Field | Value |
|-------|-------|
| **Path** | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_crypto` |
| **Language** | Rust |
| **Build tool** | Cargo (workspace) |
| **Status** | ❌ Phase 2 skeleton — all functions are `todo!()` |

**Notes:**
- Rust reimplementation of the OASUS HLOC system (System A)
- Crates: `hloc-worker`, `oasus-common`, `oasus-kafka`, `oasus-observability`, `oasus-pg`, `oasus-proto`
- Build succeeds (`cargo build --workspace`) but produces no output
- Phase 3+ will add parity harness: `cargo test --release --test parity -- aeth`
- **Cannot be used for Python pipeline comparison**

---

## Size Comparison Summary

| Version | main1.py | cycles/__init__.py | Runnable |
|---------|----------|-------------------|----------|
| V5_maincrypto | 21,889b | 353,950b | ✅ |
| V6_refmaincrypto | 21,889b | 354,540b | ✅ |
| orginal_main | varies | varies | ⚠️ partial |
| ref_old_script | varies | 462,818b | ❌ (pandas compat) |
| refactor_crypto | N/A | 7,648b (stub) | ❌ (not same arch) |
| new_main_crypto | N/A | N/A (Rust) | ❌ (different lang) |
