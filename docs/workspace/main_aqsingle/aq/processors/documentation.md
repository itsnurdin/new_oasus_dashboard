# aq/processors — System B Processors

**Source:** `main_aqsingle/aq/processors/`

| Processor | File | Phase | Responsibility |
|-----------|------|-------|----------------|
| VAProcessor | `va_processor.py` | B4 | VA0/VA1/VA2 counting |
| ZoneProcessor | `zone_processor.py` | B4.6 | Base zone detection |
| Zone12Processor | `zone12_processor.py` | B4.7 | Z1/Z1.1 logic |
| Zone3Processor | `zone3_processor.py` | B10.1 | Z3 (SKIP zone) |
| Zone6Processor | `zone6_processor.py` | B9 | Z6 / eGVA detection |
| XpipProcessor | `xpip_processor.py` | B5 | Xpip accumulation |
| ACProcessor | `ac_processor.py` | B6 | Auto-Close trigger |
| AOProcessor | `ao_processor.py` | B7 | Auto-Open trigger |

## Conventions

- Max 400 lines per file; docstrings cite `aqsingle.py` line numbers
- TDD: every processor has a matching `tests/test_*_b{phase}.py`
- eGVA: `vGVAFlag==True` OR `DomainName=='eGVA'` OR `cCycle=='Z6'`
