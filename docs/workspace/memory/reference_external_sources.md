---
name: reference-external-sources
description: "Where the OASUS rule/example sources and services live: Lucid doc, gsheet, VM, GitHub remotes, connectors"
metadata:
  type: reference
---

- **Lucid** "Copy of Horokono" — document id `7d4d5eba-4df4-4540-b1e5-6b31e9859e7c` (rule source; Set Story = page 2 regions; local export `new_main_aqset_story/docs/spec/lucid/`). Access through the claude.ai Lucid connector.
- **Google Sheet** "packages mvp" — id `1jM9y2Qci_10NhSzMv9NMOxQhjvCiXC3nEEkoEEKxcyI`, tab `sept 2026` (left: Single-Action list for B; right: Story-Actions table = Set Story examples). Exports: `new_main_crypto/data_source/gsheet_packages_mvp/sept_2026_sheet.json`, `new_main_aqset_story/docs/spec/examples/sheet_set_story_actions_sept2026.csv`. Access through the Google Sheets / Drive connectors.
- **VM** `oasusserver` (SSH alias), dashboard `http://54.183.150.92:3000`, Postgres container `postgres_container`, db `forex`, table `sst` — details and policy `docs/workspace/SERVER-AND-ACCESS.md`.
- **GitHub** (private, account itsnurdin): `new_main_crypto`, `new_main_aqsingle`, `new_main_aqset_story-` (trailing dash), `new_main_dashboard`, `new_main_aqset` — registry `new_main_crypto/tools/workspace/repos.json`.
- **PETH review artifact** (Single Story): https://claude.ai/artifact/YK412L2muoeJKMVnFPHPXv (republished after every B change).

How to apply: cite these ids instead of re-searching; never store credentials here.
