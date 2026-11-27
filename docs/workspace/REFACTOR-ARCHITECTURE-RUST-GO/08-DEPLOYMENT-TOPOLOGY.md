# 08 — Deployment Topology

**Question this doc answers:** Where does the code run, how is it packaged, deployed, and observed?

---

## 1. Runtime Targets

| Target | Use case |
|--------|----------|
| **Kubernetes** (primary) | Production, staging, dev |
| **Docker Compose** | Local development of single services |
| **Bare metal / VM** | Allowed for cost-sensitive single-region deployments — Helm chart values switch between K8s and binary-on-systemd |

Day 1 target: a single-region K8s cluster (any cloud or on-prem) with 4 nodes.

---

## 2. Container Images

### 2.1 Per-service Dockerfiles

```dockerfile
# crates/hloc-worker/Dockerfile

# ----- builder
FROM rust:1.84-bookworm AS builder
WORKDIR /build
COPY Cargo.toml Cargo.lock ./
COPY crates ./crates
COPY proto ./proto
RUN cargo build --release -p hloc-worker --locked

# ----- runtime
FROM gcr.io/distroless/cc-debian12:nonroot
COPY --from=builder /build/target/release/hloc-worker /usr/local/bin/
USER nonroot:nonroot
EXPOSE 8080 9090
ENTRYPOINT ["/usr/local/bin/hloc-worker"]
```

Identical pattern for `aq-single` and `set-aggregator`. Differences:
- `aq-single` mounts `/var/lib/redis-snapshot` (unused; Redis is remote).
- `set-aggregator` mounts `/var/lib/rocksdb` (PV-backed for state).
- All three expose `:8080` for health/metrics and `:9090` for OTLP traces (gRPC).

### 2.2 Image Size

| Image | Compressed | Uncompressed |
|-------|-----------:|-------------:|
| `oasus/hloc-worker` | ~6 MB | ~18 MB |
| `oasus/aq-single` | ~7 MB | ~20 MB |
| `oasus/set-aggregator` | ~9 MB | ~28 MB (RocksDB) |
| `oasus/orchestrator` | ~5 MB | ~15 MB |

Distroless base ⇒ no shell, no apt, no package manager. Smaller attack surface, faster pulls.

### 2.3 Multi-Arch

```yaml
# .github/workflows/build.yaml (sketch)
- uses: docker/setup-buildx-action@v3
- uses: docker/build-push-action@v5
  with:
    platforms: linux/amd64,linux/arm64
    push: true
    tags: |
      ghcr.io/<org>/oasus-hloc-worker:${{ github.sha }}
      ghcr.io/<org>/oasus-hloc-worker:latest
    cache-from: type=registry,ref=ghcr.io/<org>/oasus-hloc-worker:buildcache
    cache-to: type=registry,ref=ghcr.io/<org>/oasus-hloc-worker:buildcache,mode=max
```

Arm64 build via `cargo zigbuild`. Useful on AWS Graviton / Raspberry Pi (dev).

### 2.4 Image Signing

```bash
# Sign on push
cosign sign --yes ghcr.io/<org>/oasus-hloc-worker@sha256:...

# Verify at admission (Kyverno policy)
verifyImages:
  - imageReferences:
      - "ghcr.io/<org>/oasus-*"
    attestors:
      - entries:
          - keyless:
              issuer: "https://token.actions.githubusercontent.com"
              subject: "https://github.com/<org>/<repo>/.github/workflows/build.yaml@refs/heads/main"
```

Unsigned images are rejected.

---

## 3. Kubernetes Manifests

### 3.1 Namespace + Common Labels

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: oasus
  labels:
    app.kubernetes.io/name: oasus
    pod-security.kubernetes.io/enforce: restricted
```

Pod security: `restricted` profile (non-root, read-only root FS, drop all caps).

### 3.2 hloc-worker Deployment (template)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: hloc-aeth
  namespace: oasus
spec:
  replicas: 1                       # Hard-coded; HPA disabled
  strategy:
    type: Recreate                  # No rolling; cycle FSM resets on restart
  selector:
    matchLabels:
      app: hloc-aeth
  template:
    metadata:
      labels:
        app: hloc-aeth
        oasus.system: a
        oasus.pair: aeth
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/port: "8080"
        prometheus.io/path: "/metrics"
    spec:
      serviceAccountName: hloc-worker
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
        seccompProfile:
          type: RuntimeDefault
      affinity:
        nodeAffinity: {}     # any worker node
        podAntiAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
            - weight: 100
              podAffinityTerm:
                topologyKey: kubernetes.io/hostname
                labelSelector:
                  matchLabels:
                    oasus.system: a
      containers:
      - name: hloc-worker
        image: ghcr.io/<org>/oasus-hloc-worker:v1.0.0
        imagePullPolicy: IfNotPresent
        args: ["--config", "/etc/oasus/hloc.yaml"]
        env:
        - name: PAIR
          value: "aeth"
        - name: RUST_LOG
          value: "hloc_worker=info,rdkafka=warn"
        - name: WSS_URL
          valueFrom:
            secretKeyRef: { name: hloc-aeth-secrets, key: wss_url }
        - name: WSS_API_KEY
          valueFrom:
            secretKeyRef: { name: hloc-aeth-secrets, key: wss_api_key }
        - name: KAFKA_BROKERS
          valueFrom:
            configMapKeyRef: { name: kafka-config, key: bootstrap }
        - name: OTEL_EXPORTER_OTLP_ENDPOINT
          value: "http://tempo:4317"
        ports:
        - { name: health,  containerPort: 8080 }
        - { name: metrics, containerPort: 8080 }
        resources:
          requests:
            memory: "256Mi"
            cpu:    "500m"
          limits:
            memory: "512Mi"
            cpu:    "1000m"
        readinessProbe:
          httpGet:
            path: /readyz
            port: health
          initialDelaySeconds: 5
          periodSeconds: 5
          failureThreshold: 3
        livenessProbe:
          httpGet:
            path: /healthz
            port: health
          initialDelaySeconds: 15
          periodSeconds: 30
          failureThreshold: 3
        volumeMounts:
        - { name: config, mountPath: /etc/oasus, readOnly: true }
        - { name: sr-levels, mountPath: /etc/oasus/sr, readOnly: true }
      volumes:
      - name: config
        configMap:
          name: hloc-aeth-config
      - name: sr-levels
        configMap:
          name: sr-levels-eth
      terminationGracePeriodSeconds: 30
```

**Why `strategy.Recreate` not `RollingUpdate`?** During rolling, two pods would briefly produce to the same Kafka topic — fine for Kafka, but the FSM transitions would interleave. Recreate keeps one producer at a time.

**Why no HPA?** Cycle state is in-pod. Adding a replica would require state replication; we don't pay that cost.

### 3.3 aq-single Deployment

Same as hloc-worker, plus:

```yaml
      env:
        # ... (above)
        - name: REDIS_URL
          valueFrom:
            secretKeyRef: { name: redis-creds, key: url }
        - name: POSTGRES_URL
          valueFrom:
            secretKeyRef: { name: postgres-creds, key: url }
```

### 3.4 set-aggregator Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: set-aggregator
  namespace: oasus
spec:
  replicas: 1
  strategy:
    type: Recreate
  selector:
    matchLabels: { app: set-aggregator }
  template:
    metadata:
      labels: { app: set-aggregator, oasus.system: c }
    spec:
      # ... security context as above
      containers:
      - name: set-aggregator
        image: ghcr.io/<org>/oasus-set-aggregator:v1.0.0
        env:
          - name: ROCKSDB_PATH
            value: /var/lib/rocksdb
          - name: KAFKA_BROKERS
            valueFrom:
              configMapKeyRef: { name: kafka-config, key: bootstrap }
          - name: POSTGRES_URL
            valueFrom:
              secretKeyRef: { name: postgres-creds, key: url }
        resources:
          requests: { memory: "1Gi",  cpu: "1000m" }
          limits:   { memory: "2Gi",  cpu: "2000m" }
        volumeMounts:
        - { name: rocksdb, mountPath: /var/lib/rocksdb }
      volumes:
      - name: rocksdb
        persistentVolumeClaim:
          claimName: set-aggregator-rocksdb
```

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: set-aggregator-rocksdb
  namespace: oasus
spec:
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 5Gi
  storageClassName: local-ssd      # use SSD-backed PV, NOT network storage
```

**Why local PV?** RocksDB latency is dominated by IO. Network-attached storage adds ~5 ms median latency to every operation — would destroy our 60s snapshot SLA. Use Topolvm, Longhorn local mode, or hostPath.

### 3.5 Redpanda (StatefulSet, helm chart in practice)

```yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: redpanda
  namespace: oasus
spec:
  serviceName: redpanda
  replicas: 3
  selector: { matchLabels: { app: redpanda } }
  podManagementPolicy: Parallel
  template:
    metadata: { labels: { app: redpanda } }
    spec:
      affinity:
        podAntiAffinity:
          requiredDuringSchedulingIgnoredDuringExecution:
            - topologyKey: kubernetes.io/hostname
              labelSelector: { matchLabels: { app: redpanda } }
      containers:
      - name: redpanda
        image: docker.redpanda.com/redpandadata/redpanda:v24.2.0
        args:
        - redpanda
        - start
        - --smp=2
        - --memory=4G
        - --reserve-memory=0M
        - --node-id=$(NODE_ID)
        - --seeds=redpanda-0.redpanda:33145,redpanda-1.redpanda:33145
        - --kafka-addr=PLAINTEXT://0.0.0.0:9092
        - --advertise-kafka-addr=PLAINTEXT://$(POD_NAME).redpanda:9092
        env:
        - name: POD_NAME
          valueFrom: { fieldRef: { fieldPath: metadata.name } }
        - name: NODE_ID
          valueFrom: { fieldRef: { fieldPath: metadata.labels['apps.kubernetes.io/pod-index'] } }
        resources:
          requests: { memory: "8Gi", cpu: "2000m" }
          limits:   { memory: "12Gi", cpu: "4000m" }
        volumeMounts:
        - { name: data, mountPath: /var/lib/redpanda/data }
  volumeClaimTemplates:
  - metadata: { name: data }
    spec:
      accessModes: ["ReadWriteOnce"]
      resources: { requests: { storage: 100Gi } }
      storageClassName: local-ssd
```

Use the official Redpanda Helm chart in practice; the above is illustrative.

### 3.6 PostgreSQL (CloudNativePG operator recommended)

```yaml
apiVersion: postgresql.cnpg.io/v1
kind: Cluster
metadata:
  name: oasus-pg
  namespace: oasus
spec:
  instances: 2                  # 1 primary + 1 hot standby
  storage:
    size: 100Gi
    storageClass: local-ssd
  postgresql:
    parameters:
      shared_buffers: "2GB"
      effective_cache_size: "6GB"
      maintenance_work_mem: "512MB"
      work_mem: "16MB"
      max_connections: "200"
      timescaledb.telemetry_level: "off"
  bootstrap:
    initdb:
      database: oasus
      owner: oasus
      postInitTemplateSQL:
        - "CREATE EXTENSION IF NOT EXISTS timescaledb;"
  backup:
    barmanObjectStore:
      destinationPath: s3://oasus-backups/postgres
      s3Credentials:
        accessKeyId:     { name: backup-s3, key: access }
        secretAccessKey: { name: backup-s3, key: secret }
    retentionPolicy: "30d"
```

CloudNativePG gives us streaming replication, automatic failover, backup, and PITR.

---

## 4. ConfigMaps & Secrets

| Resource | Type | Contents |
|----------|------|----------|
| `hloc-{pair}-config` | ConfigMap | YAML config per pair |
| `aq-{pair}-config` | ConfigMap | YAML config per pair |
| `set-aggregator-config` | ConfigMap | YAML config |
| `sr-levels-eth` | ConfigMap | 96 ETH SR levels |
| `sr-levels-btc` | ConfigMap | 30 BTC SR levels |
| `kafka-config` | ConfigMap | bootstrap, client.id template |
| `hloc-{pair}-secrets` | Secret | WSS URL + API key per pair |
| `postgres-creds` | Secret | DSN with credentials |
| `redis-creds` | Secret | URL + AUTH token |
| `backup-s3` | Secret | S3 access keys for PG backups |

**Secret management progression:**
- Day 1: K8s Secrets + Sealed Secrets (Bitnami).
- Month 3: HashiCorp Vault + External Secrets Operator (auto-rotate WSS keys).

---

## 5. Observability Stack

### 5.1 Metrics (Prometheus + Grafana)

```
Pods → Prometheus (scrape /metrics every 15s) → Grafana
```

**Per-pod metrics endpoint** (Rust `prometheus` crate, exposed at `:8080/metrics`):
- See per-system metric tables in [03](03-SYSTEM-A-RUST-DESIGN.md) §11, [04](04-SYSTEM-B-RUST-DESIGN.md) §11, [05](05-SYSTEM-C-RUST-DESIGN.md) §12.

**Prometheus retention:** 30 days local, 1 year via Thanos sidecar → S3.

**Grafana dashboards (one per system):**
- `dashboards/system-a.json` — per-pair throughput, cycle stage, WSS lag.
- `dashboards/system-b.json` — VA counters per pair, kafka consumer lag.
- `dashboards/system-c.json` — alignment gap, BTSP type distribution, RocksDB checkpoint duration.
- `dashboards/oasus-summary.json` — top-level health.

### 5.2 Traces (OpenTelemetry + Tempo)

```
Pods → OTLP/gRPC → Tempo (S3 backend) → Grafana
```

Rust code uses `opentelemetry-otlp` + `tracing-opentelemetry`. W3C trace context propagated through Kafka headers (custom serializer).

A single trace across A → B → C:

```
trace: e2e-set-story
├── span: hloc-aeth.wss_recv (5ms)
├── span: hloc-aeth.process (1ms)
├── span: hloc-aeth.kafka_send (2ms)
├── span: aq-aeth.consume (15ms)
├── span: aq-aeth.engine_process (1ms)
├── span: aq-aeth.kafka_send (2ms)
├── span: set-aggregator.consume (15ms)
├── span: set-aggregator.align (varies)
├── span: set-aggregator.tsp_update (1ms)
└── span: set-aggregator.pg_write (8ms)
```

Sampling: tail-based, 1% on success / 100% on error.

### 5.3 Logs (Loki)

Structured JSON logging via `tracing-subscriber` + `tracing-loki` (or Promtail).

```rust
tracing::info!(pair = %self.pair, candle_idx = candle.idx, "processed candle");
// →
// {"timestamp":"2026-05-23T14:30:01Z","level":"INFO","pair":"aeth",
//  "candle_idx":1423,"message":"processed candle",
//  "trace_id":"...","span_id":"..."}
```

Loki retention: 14 days, then S3 archive.

### 5.4 Alerts

Prometheus AlertManager rules:

```yaml
groups:
- name: oasus.system-a
  rules:
  - alert: HlocFeedStale
    expr: time() - hloc_last_candle_timestamp_seconds > 300
    for: 1m
    labels: { severity: critical }
    annotations: { summary: "WSS feed for {{ $labels.pair }} is stale > 5m" }

  - alert: HlocPodRestartLoop
    expr: rate(kube_pod_container_status_restarts_total{namespace="oasus",pod=~"hloc-.*"}[10m]) > 0.3
    labels: { severity: critical }

- name: oasus.system-b
  rules:
  - alert: AqKafkaLag
    expr: aq_kafka_consumer_lag > 1000
    for: 5m
    labels: { severity: warning }

- name: oasus.system-c
  rules:
  - alert: SetStoryBufferDeep
    expr: set_story_buffer_depth > 1000
    for: 1m
    labels: { severity: critical }
    annotations: { summary: "Alignment buffer growing — pair likely silent" }

  - alert: SetStoryNoOutput
    expr: rate(set_story_rows_total[5m]) == 0
    for: 10m
    labels: { severity: critical }
```

Routing: PagerDuty for `critical`, Slack for `warning`.

---

## 6. CI / CD

### 6.1 CI Pipeline (GitHub Actions)

```yaml
# .github/workflows/ci.yaml
name: ci
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v4
    - uses: dtolnay/rust-toolchain@stable
      with: { components: rustfmt,clippy }
    - uses: Swatinem/rust-cache@v2
    - run: cargo fmt --all -- --check
    - run: cargo clippy --workspace --all-targets -- -D warnings
    - run: cargo test --workspace --release
    - run: cargo deny check

  proto:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v4
    - uses: bufbuild/buf-setup-action@v1
    - run: buf lint
    - run: buf format --diff --exit-code
    - run: buf breaking --against '.git#branch=main'

  parity:
    runs-on: ubuntu-latest
    needs: [test]
    steps:
    - uses: actions/checkout@v4
    - uses: dtolnay/rust-toolchain@stable
    - run: cargo test --release --test parity -- --test-threads=1
      # Compares Rust output vs reference CSVs for each pair

  build-image:
    runs-on: ubuntu-latest
    needs: [test, proto]
    if: github.ref == 'refs/heads/main'
    steps:
    - uses: actions/checkout@v4
    - uses: docker/setup-buildx-action@v3
    - uses: docker/login-action@v3
      with: { registry: ghcr.io, username: ${{ github.actor }}, password: ${{ secrets.GITHUB_TOKEN }} }
    - run: |
        for crate in hloc-worker aq-single set-aggregator orchestrator; do
          docker buildx build \
            -f crates/$crate/Dockerfile \
            -t ghcr.io/${{ github.repository_owner }}/oasus-$crate:${{ github.sha }} \
            -t ghcr.io/${{ github.repository_owner }}/oasus-$crate:latest \
            --platform linux/amd64,linux/arm64 \
            --push .
        done
    - name: Sign images
      run: |
        for crate in hloc-worker aq-single set-aggregator orchestrator; do
          cosign sign --yes ghcr.io/${{ github.repository_owner }}/oasus-$crate@$(docker inspect --format='{{index .RepoDigests 0}}' ghcr.io/${{ github.repository_owner }}/oasus-$crate:${{ github.sha }} | cut -d@ -f2)
        done
```

### 6.2 CD (Argo CD)

```
GitOps repo:
  oasus-config/
    base/
      hloc/, aq/, set/, orchestrator/, redpanda/, postgres/, observability/
    overlays/
      dev/, staging/, prod/

Argo CD watches main branch:
  → applies base + overlay to target cluster
  → image tags pinned per environment
  → promotion = PR that bumps image tag
```

Promotion flow: `dev → staging → prod`, each gated on parity tests + canary metrics.

### 6.3 Canary Deploy

Day 1: no canary (single-replica deployments make canary moot). At v2, when we have an active-passive orchestrator pair, we'll add Argo Rollouts.

---

## 7. Local Development

### 7.1 docker-compose for dev

```yaml
# docker-compose.dev.yml
services:
  redpanda:
    image: docker.redpanda.com/redpandadata/redpanda:v24.2.0
    command:
      - redpanda
      - start
      - --smp=1
      - --memory=1G
      - --reserve-memory=0M
      - --node-id=0
      - --kafka-addr=PLAINTEXT://0.0.0.0:9092
      - --advertise-kafka-addr=PLAINTEXT://localhost:9092
    ports: [ "9092:9092", "9644:9644" ]

  postgres:
    image: timescale/timescaledb:latest-pg15
    environment:
      POSTGRES_DB: oasus
      POSTGRES_USER: oasus
      POSTGRES_PASSWORD: oasus
    ports: [ "5432:5432" ]
    volumes:
      - ./docker/init-db.sql:/docker-entrypoint-initdb.d/init.sql

  redis:
    image: redis:7-alpine
    ports: [ "6379:6379" ]

  prometheus:
    image: prom/prometheus:v2.50.0
    volumes: [ "./docker/prometheus.yml:/etc/prometheus/prometheus.yml" ]
    ports: [ "9090:9090" ]

  grafana:
    image: grafana/grafana:10.4.0
    ports: [ "3000:3000" ]
    environment: { GF_SECURITY_ADMIN_PASSWORD: admin }
```

Run a single service against this stack:

```bash
docker compose -f docker-compose.dev.yml up -d
cargo run -p hloc-worker -- --config crates/hloc-worker/config/local-aeth.yaml
```

### 7.2 Skaffold for K8s-on-laptop

For developers who prefer K3d / kind: a `skaffold.yaml` builds and deploys to a local cluster on save.

---

## 8. Disaster Recovery

| Failure | RPO | RTO | Procedure |
|---------|-----|-----|-----------|
| Single pod crash | 0 | < 30s | K8s restart |
| Single node failure | 0 | < 2 min | K8s reschedules |
| Postgres primary lost | < 10s (sync replica) | < 1 min (failover) | CloudNativePG promotes replica |
| Redpanda broker lost | 0 | < 30s | RF=3 absorbs |
| Entire cluster lost | < 30 min | < 1 hr | Restore from S3 backups (PG WAL + Kafka snapshot) |
| Region lost | < 1 hr | < 4 hr | Standby cluster in second region (manual promotion v1) |

WAL archive cadence: continuous to S3. Base backup: daily 02:00 UTC. Test restore: monthly.

---

## 9. Cost Optimization (Once Live)

| Lever | Savings |
|-------|--------|
| Distroless images | -50% image size, faster pulls |
| LZ4 compression on Kafka | -60% storage |
| TimescaleDB compression | -90% on chunks >7d old |
| Arm64 nodes (Graviton) | ~20% cheaper VMs |
| Reserved instances for cluster | -40% on 1-year commit |
| Topic retention review quarterly | Reclaim ~10% storage |

---

## 10. Compliance & Auditability

- All container images signed (Cosign).
- All deploys via GitOps (Argo CD) — audit trail in git.
- All gRPC calls logged via `orchestrator.events` Kafka topic.
- Kafka ACLs scoped to least-privilege service accounts.
- Secrets encrypted at rest (KMS-backed).
- Audit log retention: 1 year on Loki + S3.

---

## 11. Capacity Planning Path

| Phase | Pairs | Pods | RAM | CPU | Disk |
|-------|-----:|----:|---:|----:|----:|
| Day 1 (6 pairs) | 6 | 14 | 4 GB | 7 vCPU | 600 GB |
| Phase 2 (12 pairs) | 12 | 26 | 8 GB | 13 vCPU | 1 TB |
| Phase 3 (24 pairs) | 24 | 50 | 16 GB | 25 vCPU | 2 TB |
| Phase 4 (48 pairs, sharded C) | 48 | 100 | 32 GB | 50 vCPU | 4 TB |

Adding pairs is linear in resources up to ~48 pairs. Past that, System C must shard (sharding strategy TBD — likely by currency family).

---

*Next: [09-MIGRATION-ROADMAP.md](09-MIGRATION-ROADMAP.md) — how we get from current Python to this end state.*
