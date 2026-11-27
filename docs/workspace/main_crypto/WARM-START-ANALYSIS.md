# Warm-Start Analysis — Root Cause of Parity Gaps

**Last Updated:** 2026-06-09

---

## Problem Statement

V5/V6 achieve only 44-54% parity vs reference for 5 of 6 pairs.
Only `peth` achieves 99%.

Why?

---

## Root Cause: Warm-Start History Mismatch

### How the pipeline processes data

```
NPY file (April/May 2025 start)
    ↓
loaddatastatic() → load price bars
    ↓
for each bar → runMain()
    ↓
Tracker object → picks SR level based on price history
    ↓
Writes row to Transferdata_tablereal
```

### The problem

The **reference CSVs** were generated from a system that had been running for **months** before May 2025. The system had seen many price cycles → its SR levels were well-calibrated.

The **NPY files** (used by V5/V6) only start from **April/May 2025**. The pipeline starts "cold" with no prior price history.

```
Reference system (ground truth):
  Jan 2025 → Feb 2025 → Mar 2025 → Apr 2025 → May 2025 ← CSV generated from here
  [warm history] ←←←←←←←←←←←←←←←←←←←←←←←←←←←←←↗

V5/V6 pipeline:
  NPY starts here → Apr 2025 → May 2025 ← pipeline starts cold
                    ↗ first track is WRONG ← causes cascade
```

### Why the first track is wrong

When V5/V6 starts, the tracker processes the very first bar. Without warm history:
1. It picks the **wrong SR level** for the first track
2. Every subsequent track inherits the wrong context
3. SR level choices compound → diverges from reference

### Why peth is 99%

`peth` (Poly ETH/USD) achieves sync at **row 0** — its very first bar. This is because:
- The NPY start time for peth aligns with a natural market reset point
- The first track happens to be initialized to the same SR level as the reference
- Once the first track is correct, everything cascades correctly

### Why non-peth pairs are ~50%

For aeth, abtc, fxeth, fxbtc, pbtc:
- The pipeline diverges on the first track (wrong SR level)
- It eventually resyncs when a new track resets state
- But then diverges again on the next new track
- Pattern: **sync → diverge → sync → diverge** (per track)

---

## Evidence: Consecutive Segment Pattern

The 100% consecutive segments (see [PARITY-RESULTS.md](PARITY-RESULTS.md)) confirm this:
- Each segment is **within a single track** (stable SR context)
- Breaks occur at **track boundaries** (new track = new SR level choice)
- After a break, pipeline picks wrong SR for the new track → diverge
- peth has very few breaks because its initial SR is correct

---

## Why Subsequent Syncs Don't Fix It

Even when the pipeline accidentally picks the right SR for a new track:
- The "after-sync" percentage for non-peth is only 50-56%
- This is because the sync itself is just measuring from the **first** natural match
- After that first sync, new tracks still diverge

---

## Solutions (Not Yet Implemented)

### Option 1: Warm-Start Injection
Seed the pipeline's initial state from reference CSV rows before starting.
- Inject the first N rows from reference into `Transferdata_tablereal`
- Pipeline then has correct warm history for its first track
- Estimated result: 95%+ parity for all pairs

### Option 2: Longer NPY History
Obtain NPY data from January 2025 or earlier to match reference warm history.
- Status: **Not available** — MT5 servers only retain 60 days (~April 2026)
- The `/Users/nurdin/Documents/server_compress_backup/` NPY files are identical to reference_main_crypto/datastatic/

### Option 3: Run On Live Data
Connect to live MT5 servers and run on current data (June 2026+).
- Both servers have data from April 2026 onwards
- Would produce fresh output but cannot compare against May 2025 reference

---

## NPY File Start Times

| Pair | NPY Start (UTC) |
|------|----------------|
| aeth | 2025-05-01 03:45 |
| abtc | 2025-04-30 10:04 |
| peth | 2025-05-02 06:40 |
| pbtc | 2025-05-02 06:40 |
| fxeth | 2025-05-01 07:12 |
| fxbtc | 2025-04-30 13:21 |

---

## Timezone Offset Impact

| Version | Amarkets/FX offset | Poly offset | Impact |
|---------|-------------------|-------------|--------|
| V5/V6 | -3h | -3h | Consistent |
| orginal_main | **-2h** | -3h | aeth/abtc/fxeth/fxbtc all 0% |

The 1-hour difference in orginal_main causes ALL timestamps for amarkets/fx pairs to shift:
- Reference expects `2025-05-01 15:20:00` (aeth)
- orginal_main produces `2025-05-01 16:20:00`
- → zero matches on `time` column → 0% parity
