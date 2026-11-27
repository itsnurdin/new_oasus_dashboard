# 01 — The Two Reference Monoliths (ref1 vs ref2)

> The two READ-ONLY legacy engines that every refactor track copies from. This page pins down exactly what each
> one contains, where System A and System B live inside it, how different they really are (66.9% similar → *two
> distinct engines*), which one produced the production golden, and why they must never be conflated.

New to the workspace? Read `00-INDEX.md` first for the one-screen picture, then this page, then
`02-REFACTOR-TRACKS.md` (which folder refactors which reference).

---

## 0. TL;DR

There are **two** legacy monoliths, both untracked READ-ONLY golden specs, ~1/3 of their code genuinely different:

- **ref1 = `reference_main_crypto`** (the *older* engine). System A lives in `modules/cycles/__init__.py`
  (**4247 lines**); System B (the AQ single story) is a **standalone module** `modules/cycles/misc/aqsingle.py`
  (**2105 lines**) that System A *calls into* per candle.
- **ref2 = `reference_main_crypto2`** (the *newer* SERVER / oasusserver engine). System A **and** System B are
  fused into one file `modules/cycles/__init__.py` (**4667 lines**) — the AQ logic is **inline** (loop + helper
  functions), and there is **no `aqsingle.py` at all**.

They share only **66.9%** of their `__init__.py` lines. **ref1** produced the warm-live production golden CSVs in
`reference_static_data_aqsingle/` (F-078). Different track → different reference: `main_crypto`, `main_aqsingle`,
and `new_main_aqsingle` copy **ref1**; `new_main_crypto` copies **ref2** (see `02-REFACTOR-TRACKS.md`).

---

## 1. At-a-glance comparison

<div style="overflow-x:auto">

| Aspect | ref1 — `reference_main_crypto` | ref2 — `reference_main_crypto2` |
|---|---|---|
| Nickname / origin | "OLDER" engine | "NEWER" engine, from **SERVER / oasusserver** |
| System-A core file | `modules/cycles/__init__.py` — **4247 lines** *(verified `wc -l`)* | `modules/cycles/__init__.py` — **4667 lines** *(verified `wc -l`)* |
| System-B (AQ) location | **STANDALONE** file `modules/cycles/misc/aqsingle.py` — **2105 lines** *(verified)* | **INLINE** inside `__init__.py` — no separate file |
| `aqsingle.py` present? | **Yes** (imported via `misc.aqsingle`) | **No** — `grep aqsingle` on ref2 `__init__.py` = 0 matches *(verified)* |
| AQ invocation | A calls `misc.aqsingle.AQlogic(...)` at `__init__.py:3851` (AQ-pass block 3847–3874) | Inline AQ-pass loop at `__init__.py` ~3468–4106 + helper fns 143–265 |
| AQ helper fns | inside `aqsingle.py` | `VA2Check` (143), `FrA` (149), `Fpfa`, `SingleStory` … module-level in `__init__.py` |
| Extra `misc/` files | `aq_service.py` (217.8K), `datacollect.py` (36.4K), C3Buy/C4Buy, variables | only C3Buy/C4Buy, variables, `__init__.py` |
| poly input handling | engine `main1.py` reverses input: `dataRaw = dataRaw[::-1]` (lines 55 & 69) | same family; engine reverses internally |
| Produced the golden CSV? | **YES** — `reference_static_data_aqsingle/` warm-live export (F-074/F-075/F-078) | No |
| Status | READ-ONLY golden spec (R3/R13/G2) — never modify | READ-ONLY golden spec (R3/R13/G2) — never modify |

</div>

All line counts above were re-verified this session:

```
$ wc -l reference_main_crypto/modules/cycles/__init__.py \
        reference_main_crypto2/modules/cycles/__init__.py \
        reference_main_crypto/modules/cycles/misc/aqsingle.py
4247  reference_main_crypto/modules/cycles/__init__.py       # ref1 System A
4667  reference_main_crypto2/modules/cycles/__init__.py      # ref2 System A+B fused
2105  reference_main_crypto/modules/cycles/misc/aqsingle.py  # ref1 System B (standalone)
```

---

## 2. ref1 = `reference_main_crypto` (older; two-file A/B split)

ref1 is the **classic** architecture: System A and System B are physically separated, and A *reaches out* to B.

### 2.1 System A — `modules/cycles/__init__.py` (4247 lines)

The cycle engine: HLOC → MACD/signal → cross detection → C1–C6 cycle state machine → tracker rows. This is the
file `main_crypto` refactors (excluding the AQ-pass block below).

### 2.2 System B — `modules/cycles/misc/aqsingle.py` (2105 lines)

The AQ single story: `cCycle`, `VA0/VA1/VA2`, `Xpip`, zones, AC/AO. It is a **standalone module** exposing
`AQlogic(...)` and a module-level `globalvar_instances` state object. `main_aqsingle` and `new_main_aqsingle`
both port *this* file.

### 2.3 How A calls B — the AQ-pass block (`__init__.py:3847–3874`)

Per candle, after A finishes cycle work, it invokes B and lets B emit its own rows. The load-bearing lines
(verified in the file):

```python
# reference_main_crypto/modules/cycles/__init__.py
3847  PreAQRangetimeTmp, PostAQRangetimeTmp = PrePostRange(i)
3848  app_config = types.SingletonAQtimeConfig(...)                              # AQ Pre/Post time ranges
3851  resultAQ, tmpAQTpaction, flgAQSS = misc.aqsingle.AQlogic(...)             # <-- the System-B pass
3853  data_single = misc.aqsingle.globalvar_instances
3858  DataDetailTable_new(..., "tracker", data_single) if <time gate> else None # tracker row (A, in scope)
3865  DataDetailTable_new(..., "AQlogicAC", ...) if flgAQSS ...                 # AQ close/companion rows (B)
3874  DataDetailTable_new(..., "AQlogicAO", ...) if resultAQ['MainSS']['OA'] ...# AQ open rows (B)
```

This block is the **A/B seam** and is the reason the `main_crypto` refactor *excludes* lines 3847–3874: those
lines are System B (deferred, F-020/F-026). Line 3858 (`"tracker"`) stays in System-A scope; only its
AQ-derived inputs are deferred. See `.claude/rules/main_crypto.md` (§Parity Scope) and `02-REFACTOR-TRACKS.md`.

### 2.4 ref1's `misc/` ecosystem

ref1 carries a larger support layer that ref2 does not have:

| `reference_main_crypto/modules/cycles/misc/` | ref2 has it? |
|---|---|
| `aqsingle.py` (178.0K, System B) | No |
| `aq_service.py` (217.8K) | No |
| `datacollect.py` (36.4K — companion/history TpPdL logic, F-026) | No |
| `C3Buy.py`, `C4Buy.py`, `variables.py` | Yes |

`misc/__init__.py` for ref1 explicitly imports the extras: `from . import aqsingle` and `from . import
datacollect`. ref2's `misc/__init__.py` imports none of them (they don't exist there).

---

## 3. ref2 = `reference_main_crypto2` (newer; one-file A+B fused)

ref2 is the **SERVER** engine (from oasusserver). It collapses the two-file split into a single monolith: the AQ
logic that ref1 kept in `aqsingle.py` was **inlined** into `__init__.py`.

### 3.1 System A + System B in one file (`__init__.py`, 4667 lines)

- **System A** — same conceptual pipeline (cross/C1–C6/tracker), but ~420 lines longer and materially rewritten
  vs ref1 (see §4).
- **System B (inline)** — the AQ pass is an **inline loop** at roughly `__init__.py:3468–4106`, supported by
  **module-level helper functions** at lines **143–265**: `VA2Check` (line 143), `FrA` (line 149), `Fpfa`,
  `SingleStory`, etc. (verified). These are the inline analogues of what ref1 kept inside `aqsingle.py`.

### 3.2 No `aqsingle.py`

A `grep -n aqsingle` over ref2's `__init__.py` returns **zero** matches (verified), and
`reference_main_crypto2/modules/cycles/misc/` contains only `C3Buy.py`, `C4Buy.py`, `variables.py`,
`__init__.py` — **no `aqsingle.py`, no `aq_service.py`, no `datacollect.py`**. This is why `new_main_crypto`
(which refactors ref2) is an **A+B fused** track: its `aq/aq_pass.py` is a port of the ref2 inline loop
3468–4106, toggled by `EngineRunner(aq=True)` (D-012). See `02-REFACTOR-TRACKS.md`.

---

## 4. The 66.9% similarity — genuinely different engines

Running `difflib.SequenceMatcher` on the two `__init__.py` files (independently reproduced this session):

| Metric | Value |
|---|---|
| Similarity ratio | **66.9%** (`0.6688`, verified) |
| Shared (matching) lines | **2981** (verified) |
| ref1-only lines | **1337** |
| ref2-only lines | **1757** |
| Diff hunks | **470** |

> Reproduction note: the ratio (0.6688 → 66.9%) and shared-line count (2981) were re-computed exactly this
> session. The only-line and hunk counts (1337 / 1757 / 470) are the ground-truthed figures from the fact brief;
> a quick opcode tally can land slightly differently (≈1266 / 1686 / 437) depending on how `replace` hunks are
> split — the *conclusion is identical either way*: roughly **one third of the code differs**.

**Interpretation:** ~33% divergence across ~4–5K-line engines is not cosmetic drift. ref1 and ref2 are **two
different engines**, not two revisions of one. This is why:

- each has its **own** parity gate (ref1-copiers vs ref1; `new_main_crypto` vs ref2 — `02-` / `04-`), and
- neither reproduces the golden CSV exactly (the golden is ref1-lineage warm-live; even cold-ref1 differs from
  it, F-001/F-074 — see `05-PARITY-RESULTS.md`).

Concrete engine-level divergences (all inherent, **not refactor bugs**, F-079): `aqnum` (ref2 keeps raw 2dp,
ref1 ceil-rounds to 1dp), `aqgtatype` labels (`'GVA-ResetPost'` vs `'Invalid VA0'`), `tppdlnum` semantics
(`'C5'` vs `'6a'`), and an `mr` off-by-one. Details in `06-FINDINGS-AND-LESSONS.md`.

---

## 5. Where System A and System B live in each

<div style="overflow-x:auto">

| System | ref1 (`reference_main_crypto`) | ref2 (`reference_main_crypto2`) |
|---|---|---|
| **A** — cycle/tracker engine | `modules/cycles/__init__.py` (4247 L) | `modules/cycles/__init__.py`, System-A portion (of 4667 L) |
| **B** — AQ single story | `modules/cycles/misc/aqsingle.py` (2105 L), called from `__init__.py:3851` | **inline** in `__init__.py`: loop ~3468–4106 + helpers 143–265 |
| **A→B seam** | AQ-pass block `__init__.py:3847–3874` (`misc.aqsingle.AQlogic`) | inline — no cross-file call |
| Companion / history TpPdL | `misc/datacollect.py` (F-026) | folded into `__init__.py` |

</div>

Both engines run **A then B inline per candle** (A produces cycle/tracker state, B consumes it to build the AQ
story). The difference is purely *packaging*: ref1 crosses a module boundary; ref2 does not.

---

## 6. READ-ONLY status (R3 / R13 / G2) — never modify either

Both monoliths are **untracked golden specifications**. They are the *spec*, not code to be improved:

- **R3 (Monolith Protection):** never modify `reference_main_crypto/modules/cycles/__init__.py` or its
  `misc/aqsingle.py` without explicit user approval.
- **R13 (Reference Code is READ-ONLY):** `reference_main_crypto/` and `reference_static_data_aqsingle/` are
  untracked golden references — no change without explicit approval, and any approved change requires an incident
  entry (`docs/ECC/incidents/`) plus `[STATIC]`/`[ORIGINAL]` comment pairs.
- **G2** extends the same READ-ONLY rule to **ref2** (`reference_main_crypto2`), the SERVER golden spec for the
  `new_main_crypto/` track — distinct from ref1.
- **R5 (Behavioral Equivalence):** when refactoring, **legacy code IS the spec** — verify the refactor matches
  the reference exactly; do not "fix" the reference.

Practical rule: read them, port them, diff against them — but the *only* files you write are the refactor
packages and these docs. Never edit anything under `reference_main_crypto/` or `reference_main_crypto2/`.

---

## 7. Which one produced the production golden? → ref1 (warm-live)

The 6 CSVs in `reference_static_data_aqsingle/` (the "golden") are **warm live-production DB exports** produced by
the **ref1 lineage**, *not* ref2 and *not* any cold-static run:

- **F-078 (definitive):** golden = ref1 output. The decisive test: **peth ref1 vs golden = 100%** on
  `tppdltime`/`tppdlnum`/`mr` across the full 3045/3045 timestamp overlap. Per-column, **ref1 ≫ ref2** vs golden
  (row-exact 41–92.5% for ref1 vs 7–11% for ref2).
- **F-074 / F-075:** golden is a warm live export; poly golden matches ref1 timing.
- **F-001:** warm-EMA production exports are **not** cold-comparable — so even ref1 (its own lineage) does not hit
  100% against the golden when run cold. That is *expected*, not a defect.

Consequence for the reader: matching `reference_static_data_aqsingle/*.csv` is a **diagnostic**, never a 100%
gate. Full numbers, columns, and the warm-vs-cold reasoning live in `03-DATA-SOURCES-AND-DATASETS.md` (§ golden
CSV) and `05-PARITY-RESULTS.md` (§ Type ② diagnostic).

---

## 8. Why they must NEVER be conflated

Treating ref1 and ref2 as interchangeable is the single most expensive mistake available here. Three concrete
failure modes:

1. **Wrong parity target.** A `main_crypto` (ref1 System A) change measured against ref2 — or a `new_main_crypto`
   (ref2) change measured against ref1 — will show phantom "regressions" that are really the ~33% engine
   difference (F-079). Each track has exactly one correct reference (`02-`/`04-`).

2. **Wrong golden expectation.** Because the golden CSV is **ref1's** warm-live output, a *perfect* ref2 refactor
   (`new_main_crypto` = 100% byte-exact vs ref2) still will *not* byte-match the golden — and that is correct, not
   a bug (F-078/F-079). Expecting ref2 to reproduce the golden confuses "faithful to my reference" (Type ① gate)
   with "matches the warm production export" (Type ② diagnostic).

3. **Wrong port surface.** ref1's System B is a 2105-line standalone file; ref2's System B is an inline loop with
   module-level helpers and *no `aqsingle.py`*. Porting "the AQ logic" without knowing which engine you're in
   means porting the wrong code from the wrong location.

The safe mental model: **two engines, two lineages.** ref1 → `main_crypto` / `main_aqsingle` /
`new_main_aqsingle`, and produced the golden. ref2 → `new_main_crypto` (A+B fused). Keep them apart and every
parity question in `05-PARITY-RESULTS.md` resolves cleanly.

---

### Cross-references

- `00-INDEX.md` — one-screen big picture + the gate-vs-diagnostic distinction.
- `02-REFACTOR-TRACKS.md` — which folder refactors ref1 vs ref2, architecture and status of each.
- `03-DATA-SOURCES-AND-DATASETS.md` — npy inputs, poly ordering, tz offsets, the golden CSV, `rows_*` catalog.
- `04-PARITY-METHODOLOGY.md` — the two comparison types; per-gate columns/keys/exclusions/harness.
- `05-PARITY-RESULTS.md` — all measured numbers (ref1 vs ref2 vs golden).
- `06-FINDINGS-AND-LESSONS.md` — F-074/F-078/F-079 (golden = ref1; ref1↔ref2 differences) and the poly bug/fix.
- Source of truth for findings: `docs/ECC/findings/F-001..F-079`; lineage: `docs/SYSTEM-LINEAGE-MAP.md`,
  `docs/SYSTEM-LINEAGE-MAP-REPORT.md`.
