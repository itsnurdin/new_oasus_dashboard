# F-047 — Cold B-vs-monolith guard must be LIVE; a frozen-fixture replay is fragile (datetime fidelity)

**Status:** ✅ ground-truthed (Session 121, council PHASE 2). Built BOTH approaches; chose live.
**Repo:** main_aqsingle (System B) · **Family:** parity oracle · implements D-007 · follows F-045/F-046.

## Context
Council PHASE 2 asked for a standing cold B-vs-monolith parity guard, ideally "replaying a frozen
fixture (no monolith dependency in CI)". Built the replay-complete capture
(`capture_replay_complete.py` → `replay_complete_peth.jsonl`, 9964 records, all zones, 144 TP-branch)
+ a fixture-replay feeder (`replay_core.feed_system_b`).

## Finding — the fixture-replay diverges from the proven live harness
Feeding System B from the JSON fixture produced cCycle 84% / MRFlag 66% / 27 engine errors, vs the
PROVEN live harness's 99% / 100% / 0 errors. Root cause: **System B's `process()` consumes rich TYPED
objects**. Specifically `orders[*]["orderdata"]["OpenTime"]` is a **datetime**, and `vgva_flag` →
`oaoc_validation` (`zone_processor.py:81`) calls `.replace(tzinfo=...)` on it. JSON serialization
coerces datetime→str, so the replayed `OpenTime` is a str → `TypeError: str.replace() takes no keyword
arguments` → the stateful engine cascades → broad divergence. (Two earlier fixture bugs were also found
+ fixed first: a tz-suffixed timestamp string broke strptime, and a flat-vs-nested mono compare bug —
see compare_flat. But the datetime-in-orders issue is intrinsic, not fixable without re-hydrating every
datetime field, which is fragile.)

## Decision — the LIVE harness is the oracle (gated, not CI-monolith-free)
The standing guard (`tests/test_feed_compare_parity.py`) wraps the proven live
`feed_compare_clean.run_feed_compare()` and SKIPS when `reference_main_crypto` is absent — exactly how
main_crypto's existing parity suite already requires the reference repo. This trades the council's
"no-monolith-in-CI" ideal for FAITHFULNESS (the live feed uses the real in-memory objects). The project
ships reference repos locally, so the guard runs in the normal ladder (~16s).

Two-tier gate (D-007): HARD (VA0num/VA2num/SVAcnt/MRFlag.cMR/MRFlag.nMR = 100%) + FLOOR
(cCycle 99 / DomainName 94 / GTAtype 94 / cMC-id 95 / VA1num 92 / Xpip 92 / cMR-id 82). The floor gap to
100% is monolith version drift (B26.1); a drop BELOW the floor is the regression caught.

## Artifacts kept
`replay_core.py` pure helpers (18 unit tests, reusable), the capture scripts, and the captured fixtures
remain as artifacts (the captured authentic TPAction is real). The fixture-replay path is documented as
an experiment in `tests/harness/README.md`, not the guard basis.

## Lesson
Don't serialize a stateful engine's rich-typed inputs to JSON for replay parity — typed fields
(datetimes in orders) don't round-trip and cascade. Feed the live objects (gated reference repo), or
re-hydrate EVERY typed field (fragile). See L-NNN.
