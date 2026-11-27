# aq_system/config — Configuration (System C)

**Source:** `main_aqset/aq_system/config/` — **REAL configs are HERE, not repo-root `config/`**
**Reviewer agent:** `flink-architecture-reviewer`

| File | Covers |
|------|--------|
| `zones.yaml` | Zone definitions: zone1 (UTC+0), zone2 (+3h), zone3 (−3h) |
| `tasks.yaml` | Task behaviors: `main` = dynamic PrioCurrency; per-pair tasks fixed |
| `settings.py` | Core settings + environment management |
| `flink_config.py` | Flink cluster config (checkpoint 60s, RocksDB backend) |
| `kafka_config.py` | Kafka connection (per-pair topics → System C input) |
| `database_config.py` | PostgreSQL (output: `set_story_summary`) |

## Rules

- No secrets in configs — env vars only (R4)
- Composite key format in all state config: `{currency}_{task}_{zone}` (R6)
- Any config change → update this doc same session (R10)
