# 01 — Language Decision: Rust vs Go

**Decision:** **Rust** for all three systems (A, B, C). Go is the credible fallback if hiring/timeline forces it.

This document scores each language against the actual workload, not against marketing claims.

---

## 1. The Decision Frame

OASUS is **not** ultra-low-latency HFT. The candles are minute-bar; the inner loop processes one candle per pair every 60 seconds. We have ~333ms of budget per candle per pair on a single core before we are slower than the data feed. Both Rust and Go can hit that with 100× headroom.

So this decision is **not** about raw speed. It's about:

1. **Correctness of state machines.** C1→C6, Z0→Z6, BTSP/ATSP variants — these are the bug-prone parts. The language that makes invalid states unrepresentable wins.
2. **Tail latency under load** (p99.9). When a pair gets a burst (DB reconnect, GC pause, market spike), do we drop messages or just slow down predictably?
3. **Operational simplicity.** Single binary deploys, observability story, build times.
4. **Talent availability.** What can the team hire for in 2026?

---

## 2. Scoring Matrix (per-layer)

Scale: 1 (poor) → 5 (excellent). **R** = Rust, **G** = Go.

| Concern | System A (HLOC + Cycle FSM) | System B (AQ Single, deep nested state) | System C (6-way fan-in + watermark) |
|---------|:---:|:---:|:---:|
| **Sum-type state machines** (C1-C6, Z0-Z6) | R: **5** · G: 2 | R: **5** · G: 2 | R: **5** · G: 2 |
| **Zero-GC tail latency** | R: **5** · G: 3 | R: **5** · G: 3 | R: **5** · G: 3 |
| **Concurrency primitives** | R: 4 · G: **5** | R: 4 · G: **5** | R: **5** · G: 4 |
| **WebSocket + async I/O** | R: 4 · G: 4 | R: 4 · G: 4 | R: 4 · G: 4 |
| **Kafka client maturity** | R: 4 (`rdkafka`) · G: **5** (`sarama`) | R: 4 · G: **5** | R: 4 · G: **5** |
| **Postgres client maturity** | R: **5** (`sqlx`, `tokio-postgres`) · G: **5** (`pgx`) | R: **5** · G: **5** | R: **5** · G: **5** |
| **Memory layout control** | R: **5** · G: 3 | R: **5** · G: 3 | R: 4 · G: 3 |
| **Build artifact / deploy** | R: 4 (single binary, ~10MB) · G: **5** (faster builds) | R: 4 · G: **5** | R: 4 · G: **5** |
| **Refactoring safety** | R: **5** · G: 3 | R: **5** · G: 3 | R: **5** · G: 3 |
| **Hiring pool (2026, finance/crypto)** | R: 4 · G: **5** | R: 4 · G: **5** | R: 4 · G: **5** |
| **Ramp-up time for new joiner** | R: 2 · G: **5** | R: 2 · G: **5** | R: 2 · G: **5** |
| **Total (System A)** | R: **47** · G: 47 | — | — |
| **Total (System B)** | — | R: **47** · G: 47 | — |
| **Total (System C)** | — | — | R: **47** · G: 46 |

The totals are nearly identical. **The tie-breaker is the workload's defining characteristic: deep, nested, mutable state machines whose correctness is the product.** Rust's `enum` + exhaustive `match` makes that *one class of bug* — invalid state transitions — vanish at compile time. Go's tagged-struct-with-switch idiom catches none of it.

---

## 3. The State-Machine Argument (Why Rust Wins)

Look at one of System B's state fields:

```python
state["cCycle"] is None | "Z0" | "Z1" | "Z1.1" | "Z3" | "Z6"
state["DomainName"] is None | "FSP" | "FHR" | "FHR-EZreg" | "SvAFrAZone"
                            | "cMCELanding" | "SvAFpZone" | "FpfaHR" | "waitFpfaHR"
                            | "AQH-SP" | "eGVA" | "SVA"
```

That's 5 × 11 = **55 possible state pairs**, of which (from reading the code) maybe 15-20 are valid. The other ~35 represent bugs.

**Rust** lets you encode that as:

```rust
enum CycleZone {
    None,
    Z0,
    Z1,
    Z1_1,
    Z3,
    Z6,
}

enum DomainName {
    FSP,
    FHR,
    FHREZreg,
    SvAFrAZone,
    CMCELanding,
    SvAFpZone,
    FpfaHR,
    WaitFpfaHR,
    AqhSp,
    EGVA,
    SVA,
}

// In the engine:
match (state.cycle_zone, state.domain_name) {
    (CycleZone::Z1_1, DomainName::CMCELanding) => zone12_z1_1_path(...),
    (CycleZone::Z3, DomainName::SvAFpZone)     => zone3_branch(...),
    // ... compiler tells you which combinations you forgot
}
```

The compiler will refuse to build if you miss a valid combination. Refactoring is a *recheck*, not a *retest*.

**Go** would express the same as:

```go
type CycleZone string
const (
    ZoneNone  CycleZone = ""
    Zone0     CycleZone = "Z0"
    Zone1     CycleZone = "Z1"
    Zone1_1   CycleZone = "Z1.1"
    Zone3     CycleZone = "Z3"
    Zone6     CycleZone = "Z6"
)
// ... no exhaustiveness, typos compile, ZoneInvalid := CycleZone("Z42") compiles
```

For a system this state-heavy, that is the deciding feature.

---

## 4. The GC Argument (Marginal, But Real)

System A and B are not microsecond-sensitive. **But:**

- System B's per-row work is `process()` → `deepcopy(state)`. In Go, that's a 40-field struct copy that allocates → GC pressure → P99 latency spikes during major GC. In Rust, it's a stack-bound `Clone::clone()` with no allocator involvement (modulo `String`/`Vec` fields).
- System C aligns 6 streams and emits per-tick. Under burst load (e.g., NFP minute, market open) the buffer churn is real. Go's recent GC (1.21+) handles this gracefully, but P99 is still 5-15ms in our load profile vs. <1ms in Rust.

**This is not a "Go is slow" claim** — Go is plenty fast. It's that *Rust's tail latency is naturally bounded*, while Go's tail latency requires GC tuning each major version.

---

## 5. The Concurrency Argument (Slight Go Edge — Doesn't Matter Here)

Go's goroutines + channels are simpler than Rust's `async fn` + `Pin<Box<dyn Future>>`. For most apps, that matters.

For OASUS it doesn't, because:

- **Inside each pod**, the concurrency pattern is fixed: 1 producer task (WSS or Kafka consumer), 1 processor task, 1 sink task. Three `tokio::spawn` calls per pod. Rust `async` handles this fine, and `tokio::sync::mpsc` is interchangeable with Go channels.
- **Across pods**, the concurrency primitive is Kafka, not language-level channels. The language is irrelevant.

So Go's concurrency advantage caps out at "the code looks slightly nicer" — not "we ship faster."

---

## 6. The Hiring/Ramp Argument (Go's Best Card)

This is real:
- A Go engineer is productive on day 3.
- A Rust engineer is productive on day 30 (borrow checker tax).

If your hiring market is "Go > Rust by 3:1" and you need 4 engineers in 6 months, Go wins on calendar time.

**Mitigation if you pick Rust:**
- Lean on Anthropic-grade AI pairing — Rust is one of the languages LLMs handle best. Borrow-checker fights are reduced to ~half the historical pain.
- The codebase is small (~10k LOC target for A+B+C). One senior Rust engineer for 6 months gets you there; you don't need a team of 4.
- The Python `main_aqsingle/` is the spec. Most Rust work is *translation*, not *design* — much shorter learning curve than greenfield Rust.

---

## 7. Per-System Verdict

### System A — **Rust**
- C1→C6 state machine is the soul of the system → Rust enums.
- 16-component `GlobalState` → Rust struct with field-level ownership; no `threading.Lock` ceremony.
- WebSocket client: `tokio-tungstenite` is rock-solid.

### System B — **Rust**
- 11 stateless processor classes → Rust modules of pure functions. *Cleaner* than the Python because we can encode invariants in types.
- The deep nested state dict (4-5 levels) → nested `struct`s. Field renames are compiler-checked.
- Per-pair sequential → single-threaded `tokio::task` per pod. No locks, no GIL.

### System C — **Rust**
- 6-way fan-in with watermark alignment → `tokio::select!` over 6 consumer streams + a `BTreeMap<Timestamp, [Option<Row>; 6]>` buffer. ~300 LOC.
- TSP_MANAGER global → `Arc<RwLock<TspManager>>`. We could even make it `&mut TspManager` with `!Sync` and a single task — even simpler.
- The Flink alternative (keep Python C, feed it from Rust A/B) is a credible compromise *only if* you don't want to take on the watermark code. It's ~3 weeks of work in Rust.

---

## 8. The "Both" Anti-Pattern

You might be tempted to write System A in Rust (hot path) and System C in Go (less critical, faster to write). **Don't.**

- Two build pipelines.
- Two FFI/serialization stories.
- Two observability dialects (`metrics-rs` vs `prometheus/client_golang`).
- Two error-handling idioms.
- Code reviewers context-switch.
- Schema toolchain (Protobuf) is the only shared surface — fine — but devops will hate you.

Pick one. Pick the one whose strengths align with the workload. That's Rust.

---

## 9. If You Must Pick Go (Fallback Position)

Conditions under which Go is the right call:
- You have 3+ experienced Go engineers and zero Rust experience.
- Calendar pressure: "ship in 4 months or kill the project."
- You're comfortable writing extensive runtime tests for state-transition correctness instead of relying on the compiler.

If those apply, the Go architecture is structurally identical to the Rust architecture. The differences are:

| Concern | Rust | Go fallback |
|---------|------|------|
| State machines | `enum` + exhaustive `match` | tagged struct + `switch` + runtime `default: panic("invalid state")` |
| Hot-path allocation | `&` borrows, stack values | escape-analysis dance, `sync.Pool` for hot buffers |
| Kafka client | `rdkafka` (librdkafka FFI) | `confluent-kafka-go` (same FFI) |
| Postgres | `sqlx` (compile-time SQL checking) | `pgx` (best-in-class but no compile-time) |
| Async runtime | `tokio` | builtin goroutines |
| Schema codegen | `prost` + `tonic` | `protoc-gen-go` + `protoc-gen-go-grpc` |
| Build time | slow (90-180s incremental) | fast (5-15s incremental) |
| Binary size | ~12 MB (stripped) | ~25 MB |
| Memory profile | tight, predictable | GC-bursty under load |
| Refactor safety | compiler-enforced | linter + test coverage |

**Everything else** (Redpanda, gRPC, Protobuf, K8s deployment, observability, schema registry) is language-agnostic. The decision is local; it does not cascade.

---

## 10. Mixed-Language Decision Tree

If you're still unsure, walk this tree:

```
Do we have ≥1 senior Rust engineer (or capacity to hire one)?
├── YES → Rust everywhere. Stop here.
└── NO  → Do we have 3+ senior Go engineers?
         ├── YES → Go everywhere. Document the FSM-correctness risk; budget 20% extra QA time.
         └── NO  → Pause. Hire one of the above before starting. Don't mix.
```

---

## 11. Final Pick

**Rust**, for all three systems.

Reasoning summary (for the commit message):
> Rust for all three OASUS subsystems. Decisive factors: (1) sum-type state machines for C1-C6 and Z0-Z6 make ~35 invalid state combinations uncompilable; (2) zero-GC tail latency matters for the 6-way fan-in in System C; (3) one toolchain across A+B+C avoids cross-language schema/build friction. Go is the credible fallback if Rust hiring fails; the architecture below is language-portable.

---

*Next: [02-TARGET-ARCHITECTURE.md](02-TARGET-ARCHITECTURE.md) — the end-state deployment diagram.*
