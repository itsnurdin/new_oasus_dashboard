# Code-Path Scheme — AQ Single Story Detection Tracing

> Every labeled code unit in the AQ Single engine has a stable code-number.
> During pipeline execution `CodePath.hit(code)` records the sequence per
> candle; the result is attached to each row as the `code_path` column and
> shown in the dashboard (http://localhost:8801).
>
> Read a `code_path` value left→right as the execution flow that produced
> that detection. Example:
> `E1 > E-TP > ZD-Z3 > Z3 > Z3.2` means: engine entry → TP path →
> dispatch to Z3 → Zone3 check → Branch 2 fired.

---

## 1. Engine (`aq_single_engine.py`)

| Code | Unit | Meaning |
|------|------|---------|
| `E1` | `AQSingleEngine.process` entry | Every candle starts here |
| `E-AO` | AO path | `process_orders is None` (aqsingle.py:2055) |
| `E-TP` | TP path | `process_orders` present (aqsingle.py:328) |
| `E-INITCC` | `init_ccycle` ran | cCycle initialized this candle |

## 2. Zone dispatch (`aq_single_engine.py`)

| Code | Unit | Meaning |
|------|------|---------|
| `ZD-Z0` | dispatch cCycle=Z0 | routed to Zone02 check |
| `ZD-Z1` | dispatch cCycle=Z1 | routed to Zone12 check |
| `ZD-Z1.1` | dispatch cCycle=Z1.1 | routed to Zone12 check |
| `ZD-Z3` | dispatch cCycle=Z3 | routed to Zone3 check |
| `ZD-Z6` | dispatch cCycle=Z6 | routed to Zone6/eGVA |
| `ZD-NONE` | dispatch cCycle=None | no dispatch (cold start) |

## 3. Zone12 (`zone12_processor.py`)

| Code | Unit | Meaning |
|------|------|---------|
| `Z12` | `check_zone12` entry | — |
| `Z12.1` | Branch 1 | cMCEHit landing (active_mrmc='cMCEHit') |
| `Z12.2` | Branch 2 | MRE2nMR |
| `Z12.3` | Branch 3 | active_mrmc is True (FrA sub-branches) |

## 4. FrA (`fra_processor.py`)

| Code | Unit | Meaning |
|------|------|---------|
| `FR` | `fra_logic` entry | — |
| `FR.1` | Branch 1 | FSA early-return guard |
| `FR.2` | Branch 2 | MRE2nMR (FrA=None, pink route) |
| `FR.3` | Branch 3 | Z1/FSP/FrA=None → FHR |
| `FR.4` | Branch 4 | regSVA path |
| `FR.5` | Branch 5 | eGVA path |
| `FR.6` | Branch 6 | fallthrough / no-op |

## 5. Zone02 + active MR/MC (`zone_processor.py`)

| Code | Unit | Meaning |
|------|------|---------|
| `Z02` | `check_zone02` entry | — |
| `Z02-MRMC` | `check_active_mrmc` | MR/MC activity resolution |
| `Z02-AO` | `check_active_ao` | AO activity resolution |
| `Z0-VA0` | Z0-VA0 init logic | (feature-flagged; Session 82) |

## 6. Zone3 / Fpfa (`zone3_processor.py`)

| Code | Unit | Meaning |
|------|------|---------|
| `Z3` | `check_zone3` entry | — |
| `Z3.1` | Branch 1 | cMCEHit landing |
| `Z3.2` | Branch 2 | MRE2nMR (Fpfa SVAcnt/Dom updates) |
| `Z3.3` | Branch 3 | active_mrmc=True (Fpfa progress) |

## 7. Zone6 / eGVA (`zone6_processor.py`)

| Code | Unit | Meaning |
|------|------|---------|
| `Z6` | `check_zone6` / eGVA entry | — |
| `Z6-EGVA` | eGVA detected | vGVAFlag / DomainName='eGVA' / cCycle='Z6' |

## 8. Counters / sub-processors

| Code | Unit | Meaning |
|------|------|---------|
| `XP` | `XpipProcessor` | Xpip accumulation |
| `AC` | `ACProcessor` | Auto-Close trigger fired |
| `AO` | `AOProcessor` | Auto-Open trigger fired |
| `VA0` | VA0 counter update | — |
| `VA1` | VA1 counter update | — |
| `VA2` | VA2 counter update | — |

---

## 9. How to extend

When adding a new function / branch / class to the AQ engine:

1. Pick the next code in its section's namespace (e.g. `Z3.4` for a new
   Zone3 branch).
2. Add `from main_aqsingle.aq.processors.code_path import CodePath` (if not
   already imported) and call `CodePath.hit("Z3.4")` at the top of the unit.
3. Append a row to the relevant table above.

The scheme is intentionally hierarchical and compact so a `code_path` string
stays readable in a dashboard cell.

---

## 10. Reading the column in the dashboard

- The `code_path` column appears in the AQ-detection table at
  http://localhost:8801.
- Each cell is a ` > `-joined flow.
- Empty cell = no labeled unit fired (e.g. pure cross-fallback rows that
  don't go through the AQ engine).
