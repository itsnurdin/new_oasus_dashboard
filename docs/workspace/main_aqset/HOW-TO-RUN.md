# main_aqset — How To Run

**Last Updated:** 2026-06-10

All commands from `main_aqset/` repo root.

## Runners

```bash
# Full system run (primary entry point, 2,543 lines)
python run_aq_system_full.py
python run_aq_system_full.py --startdate 2025-05-01 --enddate 2025-05-05

# CLI modes
python -m aq_system.main --mode coordinator
python -m aq_system.main --mode zone-job --zone-id zone1
python -m aq_system.main --mode health-check
python -m aq_system.main --mode local-test --zone-id zone1 --task main --limit 50
```

## Test Ladder (R12)

```bash
python -m pytest tests/ -x -q                       # unit + integration
python -m pytest tests/test_end_to_end_pipeline.py -q  # e2e pipeline
python -m aq_system.main --mode local-test --zone-id zone1 --task main --limit 50  # smoke
```

## Docker Topologies

| Compose file | Topology |
|--------------|----------|
| `docker-compose-flink.yml` | Flink cluster |
| `docker-compose-complete.yml` | Full stack |
| `docker-compose-microservice.yml` | Microservice split |
| `docker-compose-monolics.yml` | Monolith mode |
| `docker-compose-simple.yml` | Minimal local |

## Zones & Tasks

- Zones: zone1 (UTC+0), zone2 (+3h), zone3 (−3h) — `aq_system/config/zones.yaml`
- Tasks: `main` (dynamic PrioCurrency) + fixed per-pair tasks — `aq_system/config/tasks.yaml`
- State isolation: composite key `{currency}_{task}_{zone}` (R6)
