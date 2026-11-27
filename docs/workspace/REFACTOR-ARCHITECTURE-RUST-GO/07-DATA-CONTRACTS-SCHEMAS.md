# 07 — Data Contracts & Schemas

**Question this doc answers:** What's on the wire? Field-by-field, with type, constraint, and evolution rules.

**Format:** Protocol Buffers (proto3). Schema registry: Buf BSR (or self-host Buf).

---

## 1. Repo Layout

```
proto/                                  ← single source of truth, versioned
├── buf.yaml
├── buf.gen.yaml
├── oasus/
│   ├── common/v1/
│   │   ├── pair.proto
│   │   ├── cross.proto
│   │   ├── zone.proto
│   │   └── route.proto
│   ├── processed/v1/
│   │   └── processed_row.proto
│   ├── aqsingle/v1/
│   │   ├── aq_single_row.proto
│   │   └── aq_state.proto
│   ├── setstory/v1/
│   │   └── set_story_row.proto
│   ├── dlq/v1/
│   │   └── dead_letter.proto
│   └── orchestrator/v1/
│       └── orchestrator.proto         ← gRPC service
```

Codegen:
- Rust: `prost-build` invoked from `build.rs` of `crates/oasus-proto/`.
- Go (for tooling): `protoc-gen-go`.
- Python (for parity harness): `protoc --python_out=...`.

All consumers depend on `crates/oasus-proto/`; one schema, one set of types.

---

## 2. Common Types

```protobuf
// proto/oasus/common/v1/pair.proto
syntax = "proto3";
package oasus.common.v1;

enum Pair {
  PAIR_UNSPECIFIED = 0;
  PAIR_AETH  = 1;
  PAIR_ABTC  = 2;
  PAIR_FXETH = 3;
  PAIR_FXBTC = 4;
  PAIR_PETH  = 5;
  PAIR_PBTC  = 6;
}
```

```protobuf
// proto/oasus/common/v1/cross.proto
syntax = "proto3";
package oasus.common.v1;

enum CrossKind {
  CROSS_UNSPECIFIED = 0;   // = no cross this candle
  CROSS_POS_FIRST   = 1;   // raw value -0.1, string "+1stC"
  CROSS_NEG_FIRST   = 2;   // raw -1,        "-1stC"
  CROSS_NEG_SECOND  = 3;   // raw  0.1,      "-2ndC"
  CROSS_POS_SECOND  = 4;   // raw  1,        "+2ndC"
}
```

```protobuf
// proto/oasus/common/v1/zone.proto
syntax = "proto3";
package oasus.common.v1;

enum CycleZone {
  CYCLE_ZONE_UNSPECIFIED = 0;   // None
  CYCLE_ZONE_Z0   = 1;
  CYCLE_ZONE_Z1   = 2;
  CYCLE_ZONE_Z1_1 = 3;          // Z1.1
  CYCLE_ZONE_Z3   = 4;
  CYCLE_ZONE_Z6   = 5;
}

enum DomainName {
  DOMAIN_UNSPECIFIED  = 0;
  DOMAIN_FSP          = 1;
  DOMAIN_FHR          = 2;
  DOMAIN_FHR_EZ_REG   = 3;
  DOMAIN_SVA_FRA_ZONE = 4;
  DOMAIN_CMCE_LANDING = 5;
  DOMAIN_SVA_FP_ZONE  = 6;
  DOMAIN_FPFA_HR      = 7;
  DOMAIN_WAIT_FPFA_HR = 8;
  DOMAIN_AQH_SP       = 9;
  DOMAIN_EGVA         = 10;
  DOMAIN_SVA          = 11;
}
```

```protobuf
// proto/oasus/common/v1/route.proto
syntax = "proto3";
package oasus.common.v1;

enum RouteType {
  ROUTE_UNSPECIFIED = 0;
  ROUTE_MAGNETIC = 1;
  ROUTE_CAPACITY = 2;
  ROUTE_F02      = 3;
  ROUTE_F03      = 4;
  ROUTE_MISC_MAGROUTE = 5;
}

message Route {
  RouteType type = 1;
  optional uint32 mr_num = 2;     // present when type == MAGNETIC
  optional string mc_id  = 3;     // 8-char hex, present when MAGNETIC or CAPACITY
}
```

---

## 3. `ProcessedRow` (A → B)

```protobuf
// proto/oasus/processed/v1/processed_row.proto
syntax = "proto3";
package oasus.processed.v1;

import "google/protobuf/timestamp.proto";
import "oasus/common/v1/pair.proto";
import "oasus/common/v1/cross.proto";
import "oasus/common/v1/route.proto";

message ProcessedRow {
  // Identity
  oasus.common.v1.Pair pair = 1;
  uint64 candle_idx = 2;            // monotonic per-pair
  google.protobuf.Timestamp time = 3;    // candle time (NY tz, UTC stored)

  // OHLC
  double open  = 10;
  double high  = 11;
  double low   = 12;
  double close = 13;
  double volume = 14;

  // Tick
  optional double bid = 20;
  optional double ask = 21;

  // Indicators
  optional double macd   = 30;
  optional double signal = 31;
  optional double main_sr = 32;
  optional double next_r  = 33;
  optional double next_s  = 34;

  // Secondary indicators (branch-dependent)
  optional double pdh = 40;
  optional double pdl = 41;
  optional double mdh = 42;
  optional double mdl = 43;

  // Cycle / cross
  oasus.common.v1.CrossKind cross = 50;
  optional string crossnum = 51;     // human-readable e.g. "n1stC", "2xn2ndC"
  optional string mr = 52;           // "1" | "2" | "3" | "END" | empty

  // Track identity (8-char hex)
  optional string mc_id = 60;
  optional string entry_type = 61;   // "C3(sling)", "C4(twin)", etc.
  optional string exit_type  = 62;
  optional string formula    = 63;   // "Sling" | "Twin" | "F02" | "F03"
  optional string action     = 64;   // "BUY" | "SELL" | "TP" | "VOID"

  // Route
  optional oasus.common.v1.Route route = 70;

  // Tp/Pdl
  optional string ms_cbs_tp_pdl = 80;
  optional string tp_pdl_num    = 81;
  optional google.protobuf.Timestamp tp_pdl_time = 82;

  // AQ initial state attached (for downstream consumers)
  optional bytes aq_single_data_bincode = 90;  // bincode-encoded AqState (see §6)

  // Tracing
  optional bytes trace_context = 100; // W3C trace context bytes
}
```

**Wire size**: typical row ~150 bytes encoded; max ~600 bytes when `aq_single_data_bincode` is populated.

**Field number policy:**
- `1-9`: identity
- `10-19`: prices
- `20-29`: tick
- `30-39`: indicators
- `40-49`: secondary indicators
- `50-59`: cross/cycle
- `60-69`: track identity
- `70-79`: route
- `80-89`: TP/PDL
- `90-99`: AQ snapshot
- `100+`: tracing / metadata

Reserved gaps allow forward-compatible additions in each category without renumbering.

---

## 4. `AqSingleRow` (B → C and B → DB)

```protobuf
// proto/oasus/aqsingle/v1/aq_single_row.proto
syntax = "proto3";
package oasus.aqsingle.v1;

import "google/protobuf/timestamp.proto";
import "oasus/common/v1/pair.proto";
import "oasus/common/v1/zone.proto";

message AqSingleRow {
  // Identity
  oasus.common.v1.Pair pair = 1;
  google.protobuf.Timestamp time = 2;

  // VA counters
  uint32 va0_ct = 10;
  uint32 va1_ct = 11;
  uint32 va2_ct = 12;

  // Xpip
  double xpip = 20;

  // Zone & domain
  oasus.common.v1.CycleZone zone = 30;
  oasus.common.v1.DomainName domain_name = 31;
  bool e_gva = 32;
  bool v_gva_flag = 33;
  bool pre_zone = 34;
  bool post_zone = 35;

  // Events
  optional AcEvent ac_event = 40;
  optional AoEvent ao_event = 41;

  // GTA
  optional GtaSingle gta_single = 50;

  // Locked identifiers
  optional string c_mc_id = 60;
  optional string c_mr_id = 61;

  // Full state snapshot for downstream consumers / parity test
  bytes aq_state_bincode = 70;

  // Provenance (carried from the source ProcessedRow)
  optional string route_src   = 80;
  optional string formula_src = 81;
  optional string mc_id_src   = 82;

  // Tracing
  optional bytes trace_context = 100;
}

message AcEvent {
  google.protobuf.Timestamp at = 1;
  string reason = 2;
  bool fra_reach = 3;
  bool fpfa_hit = 4;
}

message AoEvent {
  google.protobuf.Timestamp at = 1;
  bool oa = 2;                     // "OA" flag
  bool ca = 3;                     // "CA" flag (false on AO path per code)
  optional string gta_type = 4;
  bool fra_hit = 5;
  bool fpfa_hit = 6;
  bool egva_hit = 7;
  bool aqh_shadow_hit = 8;
}

message GtaSingle {
  string type = 1;
  string status = 2;   // "active" | "closed" | ...
  optional uint32 mr = 3;
  optional uint32 fp_fa = 4;
}
```

**Why `bytes aq_state_bincode`?** The full state struct is ~5KB and has ~60 fields, many optional. Putting it inline in Protobuf would explode the schema. We bincode-encode it once (Rust ↔ Rust) and treat it as an opaque blob for downstream consumers. System C will decode it; debug tools have a CLI to decode.

**Tradeoff:** Loses cross-language inspection (Python parity harness needs the bincode decoder). Acceptable because parity harness is also Rust-built.

---

## 5. `SetStoryRow` (C → DB)

```protobuf
// proto/oasus/setstory/v1/set_story_row.proto
syntax = "proto3";
package oasus.setstory.v1;

import "google/protobuf/timestamp.proto";
import "oasus/common/v1/pair.proto";

message SetStoryRow {
  google.protobuf.Timestamp time = 1;

  // Active priority
  optional oasus.common.v1.Pair priority_pair = 10;
  optional BtspType btsp_type = 11;
  optional AtspType atsp_type = 12;

  // Interrupts
  optional oasus.common.v1.Pair interrupt_pair = 20;

  // Overlaps
  repeated PairOverlap overlaps = 30;

  // Per-pair zone snapshot
  repeated PairZoneSnapshot zone_snapshots = 40;

  // GTA set (aggregated)
  optional GtaSet gta_set = 50;

  // All 6 snapshots (raw — for forensics)
  repeated PairSingleSnapshot all_singles = 60;
}

enum BtspType {
  BTSP_UNSPECIFIED = 0;
  BTSP_NORM    = 1;
  BTSP_V_GVA   = 2;
  BTSP_AQH     = 3;
  BTSP_E_GVA   = 4;
  BTSP_WNV     = 5;
  BTSP_SAFE    = 6;
  BTSP_GHOST   = 7;
  BTSP_ISO_REG = 8;
}

enum AtspType {
  ATSP_UNSPECIFIED = 0;
  ATSP_NORM    = 1;
  ATSP_V_GVA   = 2;
  ATSP_AQH     = 3;
  ATSP_E_GVA   = 4;
  ATSP_WNV     = 5;
  ATSP_SAFE    = 6;
  ATSP_GHOST   = 7;
  ATSP_ISO_REG = 8;
}

message PairOverlap {
  oasus.common.v1.Pair pair_a = 1;
  oasus.common.v1.Pair pair_b = 2;
  BtspType overlap_type = 3;
}

message PairZoneSnapshot {
  oasus.common.v1.Pair pair = 1;
  string zone = 2;          // Z0/Z1/Z1.1/Z3/Z6 as string for forward-compat
  optional string domain = 3;
  double xpip = 4;
}

message PairSingleSnapshot {
  oasus.common.v1.Pair pair = 1;
  bytes aq_state_bincode = 2;
}

message GtaSet {
  string aggregated_type = 1;
  uint32 active_pair_count = 2;
  // ... extensible
}
```

---

## 6. The `aq_state_bincode` Blob

The internal state struct is **not** in Protobuf because Protobuf is poor at deeply-nested optional types. We use **bincode v2** (Rust-native) inside Kafka payloads when one Rust service hands state to another.

```rust
// crates/oasus-proto/src/aq_state.rs
use bincode::{Encode, Decode};

#[derive(Debug, Clone, Encode, Decode, Default)]
pub struct AqStateV1 {
    pub version: u32,                  // = 1
    pub aq_cnt: AqCntV1,
    pub mr_flag: MrFlagV1,
    pub v_gva_flag: bool,
    pub c_mc_id: Option<String>,
    pub c_mr_id: Option<String>,
    // ... full struct from 04-SYSTEM-B-RUST-DESIGN.md §3
}

impl AqStateV1 {
    pub fn encode(&self) -> Vec<u8> {
        bincode::encode_to_vec(self, bincode::config::standard()).unwrap()
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, bincode::error::DecodeError> {
        let (decoded, _) = bincode::decode_from_slice(bytes, bincode::config::standard())?;
        Ok(decoded)
    }
}
```

**Schema evolution rule for bincode:**
- Append fields with `Option<T>` at the end.
- Never remove or reorder fields.
- Bump `version` on incompatible change and provide migration.

Decode is forward-compatible (extra trailing fields ignored) and backward-compatible via `Option<T>` defaults.

If parity testing in Python is needed, the parity harness binary is itself Rust and can dump the decoded JSON for inspection.

---

## 7. Dead Letter Schema

```protobuf
// proto/oasus/dlq/v1/dead_letter.proto
syntax = "proto3";
package oasus.dlq.v1;

import "google/protobuf/timestamp.proto";

message DeadLetter {
  google.protobuf.Timestamp at = 1;
  string source_topic = 2;
  int32 source_partition = 3;
  int64 source_offset = 4;
  string source_key = 5;
  bytes  source_value = 6;          // raw bytes
  string reason = 7;                // error category
  string detail = 8;                // human-readable
  string producer_id = 9;           // pod name
  bytes  trace_context = 10;
}
```

---

## 8. Postgres DDL (Schema in Lockstep With Protos)

### 8.1 `hloc_processed` (optional, debug)

```sql
CREATE TABLE hloc_processed (
    id           BIGSERIAL PRIMARY KEY,
    pair         VARCHAR(8)  NOT NULL,
    time         TIMESTAMPTZ NOT NULL,
    candle_idx   BIGINT      NOT NULL,
    open         DOUBLE PRECISION NOT NULL,
    high         DOUBLE PRECISION NOT NULL,
    low          DOUBLE PRECISION NOT NULL,
    close        DOUBLE PRECISION NOT NULL,
    bid          DOUBLE PRECISION,
    ask          DOUBLE PRECISION,
    macd         DOUBLE PRECISION,
    signal       DOUBLE PRECISION,
    main_sr      DOUBLE PRECISION,
    next_r       DOUBLE PRECISION,
    next_s       DOUBLE PRECISION,
    pdh          DOUBLE PRECISION,
    pdl          DOUBLE PRECISION,
    mdh          DOUBLE PRECISION,
    mdl          DOUBLE PRECISION,
    cross        VARCHAR(8),
    crossnum     VARCHAR(16),
    mr           VARCHAR(4),
    mc_id        CHAR(8),
    entry_type   VARCHAR(16),
    exit_type    VARCHAR(16),
    formula      VARCHAR(8),
    action       VARCHAR(8),
    route_type   VARCHAR(16),
    aq_data_json JSONB,
    created_at   TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (pair, time)
);

-- Timescale hypertable
SELECT create_hypertable('hloc_processed', 'time', chunk_time_interval => INTERVAL '1 day');

-- Indexes
CREATE INDEX hloc_processed_pair_time ON hloc_processed(pair, time DESC);
```

### 8.2 `aq_single`

```sql
CREATE TABLE aq_single (
    id           BIGSERIAL PRIMARY KEY,
    pair         VARCHAR(8)  NOT NULL,
    time         TIMESTAMPTZ NOT NULL,
    va0_ct       SMALLINT    NOT NULL DEFAULT 0,
    va1_ct       SMALLINT    NOT NULL DEFAULT 0,
    va2_ct       SMALLINT    NOT NULL DEFAULT 0,
    xpip         DOUBLE PRECISION,
    zone         VARCHAR(4),
    domain_name  VARCHAR(24),
    e_gva        BOOLEAN     NOT NULL DEFAULT FALSE,
    v_gva_flag   BOOLEAN     NOT NULL DEFAULT FALSE,
    pre_zone     BOOLEAN     NOT NULL DEFAULT FALSE,
    post_zone    BOOLEAN     NOT NULL DEFAULT FALSE,
    ac_event     JSONB,
    ao_event     JSONB,
    gta_single   JSONB,
    c_mc_id      VARCHAR(64),
    c_mr_id      VARCHAR(64),
    aq_data      JSONB,                     -- decoded snapshot for query
    created_at   TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (pair, time)
);

SELECT create_hypertable('aq_single', 'time', chunk_time_interval => INTERVAL '1 day');

CREATE INDEX aq_single_pair_time   ON aq_single(pair, time DESC);
CREATE INDEX aq_single_zone        ON aq_single(zone, time DESC);
CREATE INDEX aq_single_domain      ON aq_single(domain_name, time DESC);
```

### 8.3 `set_story_summary`

```sql
CREATE TABLE set_story_summary (
    id              BIGSERIAL PRIMARY KEY,
    time            TIMESTAMPTZ NOT NULL UNIQUE,
    priority_pair   VARCHAR(8),
    btsp_type       VARCHAR(16),
    atsp_type       VARCHAR(16),
    interrupt_pair  VARCHAR(8),
    overlap_pairs   VARCHAR(8)[],
    zone_snapshots  JSONB,
    gta_set         JSONB,
    all_singles     JSONB,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

SELECT create_hypertable('set_story_summary', 'time', chunk_time_interval => INTERVAL '1 day');

CREATE INDEX set_story_btsp ON set_story_summary(btsp_type, time DESC);
CREATE INDEX set_story_priority ON set_story_summary(priority_pair, time DESC);
```

### 8.4 Compression Policy (TimescaleDB)

```sql
-- Compress chunks older than 7 days; keep aggregates queryable
ALTER TABLE hloc_processed   SET (timescaledb.compress, timescaledb.compress_segmentby = 'pair');
ALTER TABLE aq_single        SET (timescaledb.compress, timescaledb.compress_segmentby = 'pair');
ALTER TABLE set_story_summary SET (timescaledb.compress);

SELECT add_compression_policy('hloc_processed', INTERVAL '7 days');
SELECT add_compression_policy('aq_single', INTERVAL '7 days');
SELECT add_compression_policy('set_story_summary', INTERVAL '7 days');
```

Expect ~10× size reduction on compressed chunks. Queries on compressed data are ~3× slower but still acceptable for historical analytics.

---

## 9. Schema Evolution Rules

1. **Add field**: always optional; assign a new field number > all existing ones in its category.
2. **Remove field**: do not remove for at least 3 versions. Instead:
   - v1: mark as `[deprecated = true]`.
   - v2: stop reading in code; still serialize.
   - v3: drop from code; tombstone the field number with `reserved 99;`.
3. **Rename field**: not allowed. Create new field; mark old as deprecated.
4. **Change type**: not allowed. Create new field with different name.
5. **Add enum value**: allowed at the **end** with a new number. Consumers must handle unknown via `UNSPECIFIED` fallback.
6. **Remove enum value**: never. Reserve the number.

CI gate: `buf breaking --against '.git#branch=main'` fails the build on incompatible changes.

---

## 10. Wire Format Comparison (for the curious)

For a typical `ProcessedRow` with ~30 populated fields:

| Format | Size | Encode | Decode | Schema evolution | Cross-lang | Comment |
|--------|----:|------:|------:|------------------|------------|---------|
| JSON | ~600 B | 4 µs | 5 µs | Awkward (string keys) | ✓ | Human-readable; verbose |
| Protobuf | ~150 B | 1 µs | 1 µs | Built-in | ✓ | **Pick** |
| Avro | ~140 B | 1 µs | 1 µs | Built-in via SR | ✓ | Better in Avro-native shops |
| MessagePack | ~200 B | 1 µs | 1 µs | Limited (no schema) | ✓ | Skip — no schema |
| rkyv | ~120 B | 0.2 µs | 0.05 µs | Manual | Rust-only | Faster decode but Rust-only |
| Cap'n Proto | ~140 B | 0.3 µs | 0.1 µs | Built-in | ✓ | Mature but smaller community |
| bincode v2 | ~110 B | 0.5 µs | 0.5 µs | Manual | Rust-only | What we use for opaque blobs |

**Choice**: Protobuf for cross-service wire (Kafka, gRPC) — schema-checked, language-portable. bincode for opaque Rust-internal blobs (the `aq_state` snapshot inside messages). 

We do **not** need rkyv or Cap'n Proto — at minute-bar cadence, sub-microsecond encode time is irrelevant.

---

## 11. Schema Registry Workflow

```
Developer change:
  edit proto/oasus/processed/v1/processed_row.proto
  buf format -w
  buf lint
  buf breaking --against '.git#branch=main'    ← fails on incompatible change

CI:
  buf push                                      ← publish to BSR
  cargo build (with prost-build picking up changes)
  cargo test                                    ← all parity tests rerun

Runtime:
  ProcessedRow.descriptor.full_name = "oasus.processed.v1.ProcessedRow"
  Subject in registry: oasus-processed-row-value
  Compatibility mode: FULL (forward + backward)
```

---

## 12. Versioning Strategy

- **Major version in package name** (`v1`, `v2`).
- `v2` is created **only** when we have a breaking change we can't avoid. Otherwise add fields in `v1` forever.
- Consumers can subscribe to multiple versions; producers always write the latest.
- Topic naming: `processed.{pair}` (version-agnostic); we change the *schema* on the topic, not the topic name. Schema version travels in the message header (Confluent SR style).

---

*Next: [08-DEPLOYMENT-TOPOLOGY.md](08-DEPLOYMENT-TOPOLOGY.md) — K8s, Docker, observability.*
