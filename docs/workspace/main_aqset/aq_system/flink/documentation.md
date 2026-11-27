# aq_system/flink — Flink Implementations (System C)

**Source:** `main_aqset/aq_system/flink/`
**Reviewer agent:** `flink-architecture-reviewer`

| Subpackage | Responsibility |
|------------|----------------|
| `sources/` | Kafka, database, hybrid sources |
| `sinks/` | Zone-aware Kafka and database sinks |
| `serialization/` | Composite key, JSON, Avro, state serializers |
| `environment/` | Zone environment factory, checkpointing, cluster management |

## Performance Targets

- Latency < 500ms P95 · Throughput 5,000+ events/s
- 5GB RAM / 5 CPU cores · Recovery 5–15s
- Checkpoint interval 60s · State backend: RocksDB
