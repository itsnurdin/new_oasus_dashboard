# aq/state — AQSingleState

**Source:** `main_aqsingle/aq/state/aq_single_state.py`
**Spec:** `aqsingle.py` `dataTemp()` — verbatim port

## Responsibility

Holds the full AQ single-story state dict (`data_temp()`): FrA/SvA counters, GTA,
AQcnt, route, MRFlag, DomainAQ (eGVA/Ghost flags), TpPdLHist, zone counters.

## Key Facts

- NO `TpPdLnum` field — only `TpPdLHist` (list). Populated at `cMCEHit` landing, then
  cleared by `reset_data_global()` at the same event (L-168). Current TpPdLnum cannot be
  derived from a snapshot.
- Structure must stay field-for-field identical to the reference `dataTemp()` —
  parity Layer 3 compares the serialized dict against `reference_static_data_aqsingle`.
