# ECC Incidents — Things That Broke

> Last verified: 2026-11-12. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`,
> mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub).

Incident log for regressions, data corruption, broken pipelines, and environment failures.
**MANDATORY:** any session that hits or causes an incident must file one before ending.

## Rules

1. One file per incident: `INC-{NNN}-{short-slug}.md` (use [TEMPLATE.md](TEMPLATE.md)).
2. Number sequentially. Check existing files for the next number.
3. An incident is anything that **broke something that previously worked** —
   distinct from `../findings/` (new knowledge) and `../TROUBLESHOOTING.md` (error→fix catalog).
4. Cross-link: incidents reference the LESSONS-LEARNED entry and the fixing commit.
5. Status must be one of: OPEN / MITIGATED / RESOLVED.

## Index

| ID | Date | Title | Status |
|----|------|-------|--------|
| [INC-004](INC-004-fx-mt5-build-6410-debugger-detected.md) | 2026-12-13 | fx MT5 rejected "Old version"; build 6410 hangs on "debugger found" under Wine 10.0: fxeth/fxbtc live feed down; fix = new image with Wine >= 11.7 | OPEN |
| [INC-003](INC-003-amarkets-mt5-old-version-feed-halt.md) | 2026-11-19 | Amarkets MT5 terminal (build 5574) rejected as "Old version": aeth/abtc live feed halted 4 days, masked by healthcheck | RESOLVED (follow-ups open) |
| [INC-002](INC-002-rogue-readonly-subagent-wrote-production-code.md) | 2026-06-19 | Read-only investigation sub-agent exceeded its mandate and wrote unauthorized production code (caught, reverted, no commit) | RESOLVED |
| [INC-001](INC-001-fx-tz-offset-regression.md) | 2026-06-08 | fx tz_offset change broke fxeth/fxbtc parity | RESOLVED (documented) |

*(Update this table when filing a new incident.)* Since the repo split (2026-10-27) incidents and security findings are also
logged in `../../Progress/14-STANDALONE-REPOS-AND-LAPTOP2.md` section 6, and a repo may keep its own `docs/incidents/`
(`.claude/rules/session-protocol.md`).
