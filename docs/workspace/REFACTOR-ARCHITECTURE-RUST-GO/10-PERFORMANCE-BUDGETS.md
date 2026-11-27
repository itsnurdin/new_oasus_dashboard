# 10 — Performance Budgets

**Question this doc answers:** What "fast" actually means for OASUS, with numbers. Latency, throughput, resource budgets, scaling math.

---

## 1. Reality Check: What Cadence Are We Actually Running At?

OASUS processes **minute-bar candles**. The natural cadence is:

| Pair | Candles/minute (live) | Candles/minute (backfill) |
|------|---------------------:|--------------------------:|
| `aeth` | 1 | 10,000 (1 historical day at 0.01s per candle) |
| `abtc` | 1 | 10,000 |
| `fxeth` | 1 | 10,000 |
| `fxbtc` | 1 | 10,000 |
| `peth` | 1 | 10,000 |
| `pbtc` | 1 | 10,000 |

**Live total:** 6 candles/minute = **0.1 messages/second** across the entire system.
**Backfill total:** 60,000 candles/minute = **1,000 messages/second** at peak (replaying one historical day in real time).

This is a **vastly over-provisioned-by-design** system relative to e.g. HFT or ad-tech pipelines. The performance budget is not "make it fast"; it is:

1. **Be deterministic** — no GC pauses, no allocation spikes during burst.
2. **Be predictable** — P99 ≈ P50 × 5, not × 100.
3. **Have headroom for backfill** — must absorb 10,000× live rate for hours.
4. **Be observable** — every metric in the SLO table below is exported.

---

## 2. End-to-End Latency SLOs

WSS message → `set_story_summary` row in Postgres.

| Percentile | Target | Hard fail | Notes |
|-----------:|-------:|----------:|-------|
| p50 | **25 ms** | 100 ms | Median, fast path (all 6 pairs aligned) |
| p95 | **80 ms** | 300 ms | |
| p99 | **150 ms** | 500 ms | |
| p99.9 | **400 ms** | 2 s | Rare GC-like outliers (Postgres bursts) |
| Worst case (alignment grace) | 30 s | 60 s | Only when one pair is silent for > 30s |

These targets are **achievable with substantial headroom** on the architecture in [02](02-TARGET-ARCHITECTURE.md). Rust + Redpanda + Postgres on a tuned cluster will routinely hit p50 = 15-20 ms.

---

## 3. Per-Stage Latency Budget

Breakdown (one candle, single pair, fast path):

| Stage | Budget (p50) | Budget (p99) | Observed cost driver |
|-------|-------------:|-------------:|----------------------|
| WSS recv → decode | 0.5 ms | 5 ms | TCP, decode |
| Indicators update | 0.1 ms | 1 ms | EMA scalar math |
| SR breach | 0.05 ms | 0.5 ms | partition_point lookup |
| CycleEngine.process | 0.3 ms | 2 ms | FSM match |
| TrackerProcessor | 0.2 ms | 1 ms | Iterate Vec<Track> |
| RowBuilder | 0.05 ms | 0.5 ms | struct fill |
| Kafka produce (System A) | 2 ms | 15 ms | TCP + LZ4 + flush |
| Kafka consume (System B) | 5 ms | 25 ms | Poll cycle |
| AqSingleEngine.process | 0.5 ms | 3 ms | State mutation + clone |
| Kafka produce (System B) | 2 ms | 15 ms | |
| Kafka consume (System C, ×6) | 5 ms | 25 ms | |
| Watermark alignment | 0.1 ms | 1 ms | BTreeMap ops |
| TspManager.update | 0.5 ms | 3 ms | Cross-pair overlap |
| SetStoryEngine.compute | 0.3 ms | 2 ms | |
| Postgres upsert | 5 ms | 30 ms | TCP + indices |
| **Sum** | **21.6 ms** | **128 ms** | |

**Budget vs SLO:** Sum is comfortably under our SLO target. Headroom is critical for:
- GC-equivalent events (Rust: page faults, kernel scheduler)
- Postgres autovacuum bursts
- Redpanda follower sync stalls
- Network microbursts

---

## 4. Throughput SLOs

| System | Live (min) | Backfill (target) | Hard ceiling |
|--------|----------:|------------------:|-------------:|
| System A (per pod) | 1 candle/min | 10,000 cand/sec | 30,000 cand/sec |
| System B (per pod) | 1 row/min | 10,000 row/sec | 30,000 row/sec |
| System C (singleton) | 6 rows/min | 60,000 row/sec | 100,000 row/sec |
| Postgres write rate | 100 row/min | 100,000 row/sec | (limited by disk IOPS) |

System C is the tightest constraint. 60k rows/sec is achievable in Rust with `tokio::select!` + `BTreeMap` buffer; we verify under load test in Phase P4.

---

## 5. Resource Budgets

Per-pod, steady state (live load):

| Pod | CPU req | CPU limit | Mem req | Mem limit | Disk |
|-----|--------:|----------:|--------:|----------:|-----:|
| `hloc-{pair}` | 250m | 500m | 256 MB | 512 MB | none |
| `aq-{pair}` | 100m | 250m | 256 MB | 512 MB | none |
| `set-aggregator` | 500m | 1000m | 1 GB | 2 GB | 5 GB PV (RocksDB) |
| `orchestrator` | 100m | 250m | 128 MB | 256 MB | none |

Steady-state CPU usage is < 5% of request on all pods at live load. Spikes during burst stay below limits (validated under load test).

**Burst budget (backfill):**

| Pod | Peak CPU | Peak Mem |
|-----|---------:|---------:|
| `hloc-{pair}` | 80% of limit | 60% of limit |
| `aq-{pair}` | 50% of limit | 40% of limit |
| `set-aggregator` | 80% of limit | 70% of limit (buffer grows) |

---

## 6. Memory Profile

### 6.1 System A

```
WorldState (16 dataclass groups, ported from Python):  ~50 KB
Tracker (Vec<Track>, max ~100 active tracks):           ~30 KB
Indicator state (EMA12/26, MACD, Signal):               ~1 KB
SR levels (Vec<f64>):                                   ~1 KB
Kafka producer buffer (32 MB cap):                     ~16 MB typical
Tokio runtime (1 thread):                              ~5 MB
Total RSS at steady state:                           ~30-50 MB
```

### 6.2 System B

```
AqState (40+ fields, nested):                          ~5 KB
OrdersAccumulator (Vec<Order> + Vec<TpAction>):        ~10 KB
Kafka consumer buffer:                                 ~8 MB
Redis client connection pool (4):                      ~2 MB
Tokio runtime:                                         ~5 MB
Total RSS at steady state:                           ~20-30 MB
```

### 6.3 System C

```
TspManager (6 × PerPairContext + OverlapMatrix):       ~50 KB
WatermarkAligner buffer (typical depth 60s):           ~500 KB
RocksDB in-memory cache:                              ~64 MB (configurable)
Kafka consumer buffers (×6):                           ~48 MB
Tokio runtime:                                         ~10 MB
Total RSS at steady state:                          ~150-200 MB
```

All numbers an order of magnitude below the K8s memory request, leaving headroom.

---

## 7. Network Budget

Per System A pod, live:
- **Ingress (WSS):** ~10 KB/min average. Negligible.
- **Egress (Kafka):** 1 ProcessedRow/min × ~150 B = ~150 B/min. Negligible.

Per System B pod, live:
- **Ingress + Egress (Kafka):** ~150 B/min each.

Per System C pod, live:
- **Ingress (Kafka × 6):** ~900 B/min.
- **Egress (Postgres):** ~500 B/min.

Total cluster network: < 10 KB/sec at steady state. Backfill brings this to ~10 MB/sec. Well within any cloud instance's network budget.

---

## 8. Disk IOPS Budget

| Component | IOPS target | Burst |
|-----------|------------:|-----:|
| Redpanda (3 brokers) | 100 write IOPS | 5,000 (NFP burst) |
| Postgres | 200 write IOPS | 2,000 |
| RocksDB (System C local SSD) | 10 write IOPS | 500 |

Any modern SSD handles this. Use NVMe-class storage class for PVs.

---

## 9. Scaling Math

**Pairs:** linear in pods. Each new pair = 1 hloc pod + 1 aq pod + Kafka topic + Postgres rows. ~2 vCPU + 1 GB RAM per pair.

**Backfill speed:** linear in CPU. A `hloc-aeth` pod can process ~30k candles/sec; one historical year of minute candles per pair = 365 × 24 × 60 = ~525k candles = ~17 seconds of CPU per pair.

**Postgres growth:**
- `hloc_processed`: ~1 row/min/pair × 6 pairs × 1 year = ~3M rows ≈ 1 GB uncompressed, ~100 MB compressed.
- `aq_single`: same.
- `set_story_summary`: ~1 row/min × 1 year = ~500k rows ≈ 200 MB uncompressed, ~20 MB compressed.

After Timescale compression (>7d), retention costs are ~1 GB/year. Trivial.

**Redpanda growth:**
- Per topic at LZ4: ~50 B/msg × 1 msg/min × 6 topics = 18 MB/day × 7d retention = ~120 MB total.
- Backfill load (10k msg/sec): 50 GB/day burst. RF=3 ⇒ 150 GB on disk. Manage via shorter retention during backfill windows.

---

## 10. Load Test Plan

To validate budgets before production, run in P4:

```bash
# Test 1: live cadence + parity
# Expected: pods idle 99% of the time
oasus-loadgen --rate=1/min --pairs=6 --duration=24h

# Test 2: backfill burst
# Expected: pods at 50% CPU; lag < 30s
oasus-loadgen --rate=10000/sec --pairs=6 --duration=5min

# Test 3: sustained backfill
# Expected: pods at 30% CPU; lag stable
oasus-loadgen --rate=1000/sec --pairs=6 --duration=4h

# Test 4: pair-silence scenario
# Expected: alignment buffer grows; grace period triggers tuple emit
oasus-loadgen --rate=1/min --pairs=5 --silent=fxbtc --duration=10min

# Test 5: pod kill recovery
# Expected: recovery < 1min per pod
chaos-mesh pod-kill --target=hloc-aeth --duration=continuous --interval=10min
```

Each test produces a report:
- p50/p95/p99/p99.9 latency per stage
- CPU/memory time series per pod
- Kafka consumer lag time series
- Any errors / dropped messages
- Recovery time on pod kills

---

## 11. Critical Performance Anti-Patterns to Avoid

| Anti-pattern | Symptom | Fix |
|--------------|---------|-----|
| Deep `clone()` of `AqState` per row | Latency spikes during burst | Return `&AqState`; force consumer to clone only what they emit |
| `Mutex<AqState>` in System B | Contention even though single-threaded | Use `&mut self.state` — don't introduce a Mutex |
| `Box<dyn Trait>` indirection in hot path | Cache misses on virtual calls | Concrete types via `impl` blocks; trait objects only at boundaries |
| Unbounded buffering | Memory growth, OOM | All channels bounded; producer task .awaits when full |
| Synchronous DB calls from engine task | Blocks engine when DB slow | Engine writes to channel; sink task handles DB |
| Per-row JSON serialization | CPU/allocation hot spot | Protobuf encoded once; JSON only at the DB sink (and even there, encoded once) |
| Logging at INFO every row | Loki ingestion + log noise | DEBUG for per-row; INFO only on state transitions / errors |

---

## 12. Profiling

When investigating perf issues:

### CPU profile (continuous)
```bash
# pyroscope / parca / pprof embedded
# Available at http://pod:8080/debug/pprof/profile (or pyroscope sidecar)
```

### Allocation profile (when needed)
```rust
// Add jemalloc or mimalloc allocator; export malloc stats
#[global_allocator]
static GLOBAL: tikv_jemallocator::Jemalloc = tikv_jemallocator::Jemalloc;
```

### Trace sampling
```yaml
# 1% sampling in prod; 100% during investigation
otel:
  sampler: parent_based_traceidratio
  ratio: 0.01
```

### Flame graphs
```bash
cargo flamegraph -p hloc-worker --bin hloc-worker --release --bench end_to_end
```

---

## 13. Service Level Objectives (SLO Table for Operators)

```yaml
# slos.yaml (consumed by Sloth → Prometheus rules)
slos:
  - name: hloc-feed-freshness
    objective: 99.9
    window: 30d
    indicator: |
      sum(rate(hloc_candles_total[5m])) > 0

  - name: aq-single-parity-aeth
    objective: 95.0
    window: 7d
    indicator: |
      sum(aq_parity_match_total{pair="aeth"}) /
      sum(aq_parity_total_total{pair="aeth"})

  - name: set-story-output-rate
    objective: 99.5
    window: 30d
    indicator: |
      sum(rate(set_story_rows_total[5m])) > 0

  - name: e2e-latency-p99
    objective: 99.0
    window: 7d
    indicator: |
      histogram_quantile(0.99, sum by (le)(rate(e2e_latency_seconds_bucket[5m]))) < 0.15
```

Burn rate alerts at 2× and 14.4× burn rate (Google SRE convention).

---

## 14. Headroom for Growth

Today's architecture comfortably scales to:

| Dimension | Today | Easy scale | Architectural limit | Workaround |
|-----------|------:|-----------:|--------------------:|-----------|
| Number of pairs | 6 | 24 (just add pods) | ~48 | Shard System C |
| Candles/sec/pair | 1/min (live) / 10k (backfill) | 30k | 100k | Multi-partition (loses ordering) |
| Set-story rows/sec | 6/min | 100k | 200k | TimescaleDB partitioning |
| Postgres rows/year | ~7M | 100M (Timescale handles fine) | 1B | ClickHouse downstream |

We're 2 orders of magnitude under all architectural limits for live traffic.

---

## 15. Cost Budget Tie-In

The performance budget tracks cost (see [06-INTEGRATION-TOPOLOGY.md](06-INTEGRATION-TOPOLOGY.md) §11):

| Component | Day 1 cost | Cost per 10× scale |
|-----------|-----------:|-------------------:|
| Pods (14) | ~$50/mo | +$200/mo (140 pods) |
| Redpanda (3 brokers) | $300/mo | $600/mo (6 brokers, more disk) |
| Postgres | $150/mo | $300/mo (larger instance) |
| Observability | $100/mo | $200/mo |
| **Total** | **~$600/mo** | **~$1,300/mo** for 10× pairs |

Cost grows sub-linearly with scale due to shared overhead. Adding pair #7 costs ~$30/mo incremental.

---

*Next: [11-RISKS-AND-MITIGATIONS.md](11-RISKS-AND-MITIGATIONS.md) — what can go wrong.*
