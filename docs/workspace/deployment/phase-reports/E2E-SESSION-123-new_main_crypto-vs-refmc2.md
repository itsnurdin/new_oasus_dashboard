# E2E Verification — `new_main_crypto` (A+B fused) vs `reference_main_crypto2`, all 6 pairs
> **Date:** 2026-07-02 · **Session:** 123 · **Status:** COMPLETE — 100% match (e2e_pass=true)
> **Author:** Claude Code + nurdinhijra · **Track:** `new_main_crypto` (manual-commit only, G1 — CODE not committed)

---

## 1. Executive Summary

Fresh, end-to-end regeneration of the clean-arch `new_main_crypto` engine with the inline System-B AQ pass
(`EngineRunner(aq=True)`, D-012) from raw static npy, scored against the frozen `reference_main_crypto2`
golden — **100% match on all 6 pairs across every layer**: full 15-col SCORE_COLS, CORE-9 System-A columns,
and a full-CSV cell-by-cell byte-diff (0 cell diffs, excluding only the per-run uuid MC_id). Deterministic
(fresh vs backup differs only in MC_id) and independently re-verified in a separate process. Orchestrated via
a dynamic workflow with Sonnet-5 subagents (regen fan-out → score/byte-diff/determinism → adversarial verify).

| Metric | Result |
|--------|--------|
| Pairs regenerated fresh | 6/6 (aeth 1440, abtc 1457, peth 1811, pbtc 1541, fxeth 1450, fxbtc 1391 full rows) |
| `score_parity.py` full SCORE_COLS | **GATE PASS 6/6 @ 100%** (0 extra rows) |
| `score_parity.py --core` (CORE-9) | **GATE PASS 6/6 @ 100%** |
| Full-CSV byte-diff (excl. uuid MC_id) | **0 cell diffs, all 6 pairs** |
| Determinism (fresh vs backup) | identical except MC_id (row counts identical) |
| Adversarial independent re-run | both gates 6/6 @ 100%, no anomalies |
| Harness self-check (`--ref-self`) | 6/6 @ 100% (scorer sound) |

## 2. Why this is the correct e2e path (architecture)

- `new_main_aqsingle/` = EMPTY, never built (planned future Rust rewrite; `docs/new_deployment/B-*.md`).
- Per **D-012**, `new_main_crypto` ports System B **inline** into `new_main_crypto/new_main_crypto/aq/`
  (`aq_pass.py` = port of `reference_main_crypto2/modules/cycles/__init__.py:3468-4106` + `emission.py` =
  port of the `AQlogic` DataDetailTable branch `1900-1926`). One `EngineRunner(aq=True)` run = A→B fused.
- The golden for this lineage IS `reference_main_crypto2` (frozen `rows_june_v2/*_V5_maincrypto.csv`, D-008).
- The separate `main_aqsingle/` System B ports a DIFFERENT reference (older `aqsingle.py`) and is measured on
  its own cold oracle (D-007); it would NOT match reference_main_crypto2 (that comparison is the ~46–68%
  warm-CSV diagnostic — structurally capped, not applicable here).

## 3. Commands (reproducible)

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
# 1. Fresh regen (per pair, aq=True):
for p in aeth abtc peth pbtc fxeth fxbtc; do
  PYTHONPATH=new_main_crypto python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py --emit $p
done
# 2. Score vs reference_main_crypto2 golden:
python3.10 new_main_crypto/harness/score_parity.py            # full SCORE_COLS → GATE PASS 6/6
python3.10 new_main_crypto/harness/score_parity.py --core     # CORE-9         → GATE PASS 6/6
python3.10 new_main_crypto/harness/score_parity.py --ref-self # golden self-check → 6/6
```

## 4. Non-Obvious Discoveries (→ LESSONS)

- **L-202:** two distinct "new System B" lineages exist — do not conflate. `new_main_aqsingle/` is empty; the
  reference_main_crypto2-faithful System B lives INLINE in `new_main_crypto/aq/` (D-012). Only the inline path
  can match reference_main_crypto2 100%.
- Regen is fast + light (~3.4s / ~67 MB RSS per pair) — full 6-pair e2e is comfortably 16 GB-safe.

## 5. Known Issues / Deferred

- `new_main_crypto` CODE is **manual-commit only** (G1) — nothing committed by this session; only regenerable
  CSV artifacts were refreshed (byte-identical to golden modulo uuid). Release/localhost:3000 load await user.
- The `new_main_aqsingle` / `new_aqset` Rust rewrite remains unstarted (out of scope; a future track).

## 6. Checklist

- [x] Fresh regen all 6 pairs from raw npy (not trusting on-disk CSVs)
- [x] score_parity full SCORE_COLS + CORE-9 → 6/6 @ 100%
- [x] Full-CSV byte-diff → 0 cell diffs all 6 (excl. uuid)
- [x] Determinism (fresh vs backup) → MC_id-only
- [x] Adversarial independent re-verify → both gates 6/6
- [x] Finding F-064 + LESSONS L-202 filed; PROGRESS + mirror updated
- [x] No source edits to new_main_crypto; golden (reference_main_crypto2) untouched (R3/R13)
