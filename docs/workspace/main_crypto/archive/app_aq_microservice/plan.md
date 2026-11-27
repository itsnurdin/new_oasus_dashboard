##use to test run
conda to (aq-api-ss)
#clear && python run_tests.py --zones -v -x


# AQ Microservice - Complete Architecture Documentation

## **Executive Summary**

Refactoring of `misc.aqsingle.AQlogic()` into a high-performance FastAPI microservice with DASK parallel processing. The original function call:

```python
# BEFORE: Direct function call
resultAQ, tmpAQTpaction, flgAQSS = misc.aqsingle.AQlogic(
    i, TPAction, orders, xlabels, point, app_config, currency, xlabels[i]
)

# AFTER: HTTP API call
resultAQ, tmpAQTpaction, flgAQSS, data_single = await client.process_aq_logic(
    i, TPAction, orders, xlabels, point, app_config, currency, current_time
)
```

**Performance Target:** 45ms → 22ms per request (~2x speedup)

## **1. Architecture Overview**

### **1.1 High-Level Architecture**

```
┌─────────────────────────────────────────────────────────────────┐
│                     CLIENT WORKERS                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐           │
│  │  Worker 1   │  │  Worker 2   │  │  Worker 3   │           │
│  │ (Trading)   │  │ (Trading)   │  │ (Trading)   │           │
│  └─────┬───────┘  └─────┬───────┘  └─────┬───────┘           │
└────────┼─────────────────┼─────────────────┼───────────────────┘
         │                 │                 │
         │        HTTP API (Every Minute)    │
         ▼                 ▼                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                  AQ MICROSERVICE                               │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                 FastAPI Layer                           │   │
│  │  • /api/v1/aq-logic/process (Main endpoint)            │   │
│  │  • Client trigger handling (Reset/Continue)            │   │
│  │  • Request/Response validation                         │   │
│  └─────────────────┬───────────────────────────────────────┘   │
│                    │                                           │
│  ┌─────────────────▼───────────────────────────────────────┐   │
│  │              Global State Service                       │   │
│  │  • Server-side state management (Redis)                │   │
│  │  • Reset/Continue decision logic                       │   │
│  │  • State persistence & corruption detection            │   │
│  └─────────────────┬───────────────────────────────────────┘   │
│                    │                                           │
│  ┌─────────────────▼───────────────────────────────────────┐   │
│  │              DASK Process Engine                        │   │
│  │                                                         │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌─────────────────┐   │   │
│  │  │ MainSS      │ │ShadowSS-VA0 │ │ ShadowSS-AQH    │   │   │
│  │  │ Process     │ │ Process     │ │ Process         │   │   │
│  │  │ (All Zones) │ │(Z0,Z1 only) │ │(Z1.1,Z3,Z6)     │   │   │
│  │  └─────┬───────┘ └─────┬───────┘ └─────┬───────────┘   │   │
│  │        │               │               │               │   │
│  │        └───────────────┼───────────────┘               │   │
│  │                        │                               │   │
│  │  ┌─────────────────────▼───────────────────────────┐   │   │
│  │  │            Shared AQ Logic Engine               │   │   │
│  │  │                                                 │   │   │
│  │  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐   │   │
│  │  │  │ Zone 0  │ │ Zone 1  │ │ Zone 3  │ │ Zone 6  │   │   │
│  │  │  │Logic    │ │Logic    │ │Logic    │ │Logic    │   │   │
│  │  │  │(PreZone)│ │(PostZone│ │(Fpfa)   │ │(eGVA)   │   │   │
│  │  │  └─────────┘ └─────────┘ └─────────┘ └─────────┘   │   │
│  │  └─────────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### **1.2 Core Insights**

1. **Shared Business Logic**: All three tasks (MainSS, ShadowSS-VA0, ShadowSS-AQH) use the same AQ processing logic
2. **Zone-Based Processing**: Different tasks have different zone permissions, not different logic
3. **Server-Side Global State**: Centralized state management for multiple workers
4. **DASK Process Parallelism**: True parallelism for Python code using separate processes

## **2. Project Structure**

```
aq_microservice/
├── 📁 app/
│   ├── __init__.py
│   ├── main.py                        # FastAPI application entry point
│   ├── config.py                      # Configuration management
│   ├── dependencies.py                # FastAPI dependency injection
│   │
│   ├── 📁 api/                        # ★ API LAYER ★
│   │   ├── __init__.py
│   │   ├── 📁 v1/
│   │   │   ├── __init__.py
│   │   │   ├── router.py              # Main API router aggregator
│   │   │   └── 📁 endpoints/
│   │   │       ├── __init__.py
│   │   │       ├── aq_logic.py        # Main AQ endpoint
│   │   │       ├── aq_process.py      # AC/AO/Tracker processing
│   │   │       ├── global_state.py    # State management endpoints
│   │   │       └── health.py          # Health check
│   │   │
│   │   └── middleware.py              # Request/response middleware
│   │
│   ├── 📁 core/                       # ★ ORCHESTRATION LAYER ★
│   │   ├── __init__.py
│   │   ├── 📁 engines/
│   │   │   ├── __init__.py
│   │   │   ├── aq_logic_engine.py     # DASK coordination & cluster mgmt
│   │   │   └── dask_coordinator.py    # DASK process coordination
│   │   │
│   │   └── 📁 services/
│   │       ├── __init__.py
│   │       ├── aq_service.py          # Main orchestration service
│   │       ├── global_state_service.py # Global state management
│   │       └── validation_service.py  # Input validation service
│   │
│   ├── 📁 aq_logic/                   # ★ CORE AQ BUSINESS LOGIC ★
│   │   ├── __init__.py
│   │   ├── 📁 zones/                  # Zone-specific logic modules
│   │   │   ├── __init__.py
│   │   │   ├── zone_base.py           # Base zone logic
│   │   │   ├── zone_0.py              # Zone0 logic (Z0, Z0-A, Z0-B)
│   │   │   ├── zone_1.py              # Zone1 logic (Z1, Z1.1)
│   │   │   ├── zone_3.py              # Zone3 logic (Fpfa, cMCE)
│   │   │   ├── zone_6.py              # Zone6 logic (eGVA)
│   │   │   └── zone_coordinator.py    # Zone routing & validation
│   │   │
│   │   ├── 📁 processors/             # Core processing functions
│   │   │   ├── __init__.py
│   │   │   ├── aq_single_processor.py # Main AQ processor (shared)
│   │   │   ├── data_processor.py      # Data processing utilities
│   │   │   ├── validation_processor.py # Validation logic
│   │   │   └── calculation_processor.py # AQ calculations
│   │   │
│   │   ├── 📁 utils/                  # AQ-specific utilities
│   │   │   ├── __init__.py
│   │   │   ├── aq_functions.py        # AQfn, AQNumCheck, MRNumCheck
│   │   │   ├── time_utils.py          # Time zone logic, SingleStory
│   │   │   ├── cycle_utils.py         # Cycle management
│   │   │   └── state_utils.py         # State manipulation
│   │   │
│   │   └── 📁 models/                 # AQ domain models
│   │       ├── __init__.py
│   │       ├── aq_global_state.py     # AQglobal state model (dataclass)
│   │       ├── order_models.py        # Order-related models
│   │       └── result_models.py       # Result models
│   │
│   ├── 📁 tasks/                      # ★ DASK TASK LAYER ★
│   │   ├── __init__.py
│   │   ├── 📁 dask_tasks/             # DASK task definitions
│   │   │   ├── __init__.py
│   │   │   ├── main_ss_task.py        # MainSS DASK task
│   │   │   ├── shadow_va0_task.py     # ShadowSS-VA0 DASK task  
│   │   │   ├── shadow_aqh_task.py     # ShadowSS-AQH DASK task
│   │   │   └── task_base.py           # Base DASK task
│   │   │
│   │   ├── 📁 task_configs/           # Task-specific configurations
│   │   │   ├── __init__.py
│   │   │   ├── base_config.py         # Base task configuration
│   │   │   ├── main_ss_config.py      # MainSS zone permissions
│   │   │   ├── shadow_va0_config.py   # ShadowSS-VA0 zone permissions
│   │   │   └── shadow_aqh_config.py   # ShadowSS-AQH zone permissions
│   │   │
│   │   └── 📁 serialization/          # Task serialization
│   │       ├── __init__.py
│   │       ├── state_serializer.py    # State serialization
│   │       └── data_serializer.py     # Data serialization
│   │
│   ├── 📁 state/                      # ★ GLOBAL STATE MANAGEMENT ★
│   │   ├── __init__.py
│   │   ├── 📁 managers/
│   │   │   ├── __init__.py
│   │   │   ├── global_state_manager.py # Central state coordinator
│   │   │   └── task_state_manager.py  # Individual task state mgmt
│   │   │
│   │   ├── 📁 models/
│   │   │   ├── __init__.py
│   │   │   └── state_models.py        # State data models
│   │   │
│   │   └── 📁 triggers/               # Client trigger mechanisms
│   │       ├── __init__.py
│   │       ├── reset_triggers.py      # State reset trigger logic
│   │       └── update_triggers.py     # State update trigger logic
│   │
│   ├── 📁 models/                     # ★ API MODELS ★
│   │   ├── __init__.py
│   │   ├── requests.py                # API request models (from client)
│   │   ├── responses.py               # API response models
│   │   └── common.py                  # Common/shared models
│   │
│   └── 📁 utils/                      # ★ CROSS-CUTTING UTILITIES ★
│       ├── __init__.py
│       ├── exceptions.py              # Custom exceptions
│       ├── logging.py                 # Logging configuration
│       ├── redis_client.py            # Redis client for state persistence
│       └── serialization.py           # Serialization utilities
│
├── 📁 tests/
│   ├── __init__.py
│   ├── conftest.py                    # Pytest configuration
│   ├── 📁 unit/
│   │   ├── 📁 zones/                  # Zone logic tests
│   │   ├── 📁 processors/             # Processor tests
│   │   ├── 📁 tasks/                  # DASK task tests
│   │   └── 📁 api/                    # API endpoint tests
│   │
│   ├── 📁 integration/
│   │   ├── 📁 end_to_end/             # Full flow tests
│   │   └── 📁 dask_cluster/           # DASK cluster tests
│   │
│   └── 📁 fixtures/
│       ├── sample_data.py             # Test data fixtures
│       └── mock_states.py             # Mock global states
│
├── 📁 docker/
│   ├── Dockerfile                     # Main application
│   ├── Dockerfile.redis               # Redis container
│   └── docker-compose.yml             # Full stack
│
├── requirements.txt                   # Production dependencies
├── requirements-dev.txt               # Development dependencies
├── pyproject.toml                     # Project configuration
├── .env.example                       # Environment variables example
└── README.md                          # Project documentation
```

## **3. Core Components Deep Dive**

### **3.1 Global State Management**

#### **Server-Side State Strategy**
```python
# Multiple client workers → Single server state
Client Worker 1  ─┐
Client Worker 2  ─┼─→ AQ Microservice → Centralized Global State (Redis)
Client Worker 3  ─┘                      ├─ MainSS State
                                          ├─ ShadowSS-VA0 State  
                                          └─ ShadowSS-AQH State
```

#### **Client Trigger Mechanism**
```python
# Request headers control state behavior
headers = {
    "X-AQ-State-Action": "reset|continue|auto",
    "X-AQ-Reset-Reason": "new_day|manual|timeout|cycle_transition",  
    "X-AQ-Client-ID": "worker-001",
    "X-AQ-Timestamp": "2024-01-01T00:00:00Z"
}
```

#### **State Reset/Continue Logic**
```python
def should_reset_state(trigger, request_data) -> bool:
    # 1. Explicit client trigger
    if trigger.action == "reset": return True
    
    # 2. Time-based reset (new trading day)  
    if is_new_trading_day(): return True
    
    # 3. Business logic reset (cycle transitions)
    if detect_cycle_reset_condition(): return True
    
    # 4. Error recovery reset
    if detect_state_corruption(): return True
    
    return False
```

### **3.2 DASK Process Architecture**

#### **Why DASK Processes (Not Threads)**
```python
# Python GIL Problem with Threads
Pure Python Code + GIL = Sequential Execution
Total Time = MainSS + ShadowSS-VA0 + ShadowSS-AQH = 45ms (no speedup)

# DASK Processes Solution  
True Parallelism + Serialization Overhead
Total Time = max(MainSS, ShadowSS-VA0, ShadowSS-AQH) + 5ms = 22ms (2x speedup)
```

#### **Task Configuration System**
```python
# Shared business logic, different zone permissions
class MainSSConfig(TaskConfig):
    allowed_zones = ["Z0", "Z0-A", "Z0-B", "Z1", "Z1.1", "Z3", "Z6"]  # All zones

class ShadowVA0Config(TaskConfig):
    allowed_zones = ["Z0", "Z1"]  # Limited zones
    
    def self, cycle: str) -> bool:
        # Special VA0 logic: Skip Z0 in PostZone
        if cycle == "Z0" and self.is_post_zone():
            return False
        return cycle in self.allowed_zones

class ShadowAQHConfig(TaskConfig):
    allowed_zones = ["Z1.1", "Z3", "Z6"]  # AQH-specific zones
```

### **3.3 Zone-Based Logic Architecture**

#### **Original Script Mapping**
```python
# Your original script structure mapped to zones:

# Zone 0: PreZone Processing
Zone02Check() → app/aq_logic/zones/zone_0.py
├─ AQSingleCycleCheck()
├─ vGVA_Flag() 
├─ Zone0A2Check()
└─ FrAlogic() (PreZone)

# Zone 1: PostZone Processing  
Zone12Check() → app/aq_logic/zones/zone_1.py
├─ Pink route processing
├─ Blue route processing
├─ VA2Validation()
├─ FrAlogic() (PostZone)
└─ AQH logic (Z1.1)

# Zone 3: Fpfa Processing
Zone3Check() → app/aq_logic/zones/zone_3.py
├─ Fpfa processing
├─ SVA logic
├─ NV validation
└─ cMCE handling

# Zone 6: eGVA Processing
Zone6Check() → app/aq_logic/zones/zone_6.py  
├─ eGVA status management
├─ MCE counting (Pre/Post)
├─ AQH hunt validation
└─ State transitions
```

#### **Zone Coordinator Flow**
```python
def process_zone(current_cycle, request_data, global_state):
    # 1. Determine processing zone
    zone = determine_processing_zone(current_cycle, global_state)
    
    # 2. Check task permissions
    if not task_config.can_process_zone(zone):
        return skip_result()
    
    # 3. Route to zone processor
    processor = zone_processors[zone]  # Z0, Z1, Z3, or Z6
    return processor.process(request_data, global_state)
```

### **3.4 Data Flow Architecture**

#### **Serialization Strategy**
```python
# API Layer: Dataclass for type safety
@dataclass
class AQGlobalState:
    AQcnt: Dict[str, Any]
    cCycle: Optional[str]
    # ... typed fields
    
    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)  # For DASK serialization
    
    @classmethod
    def from_dict(cls, data: Dict) -> 'AQGlobalState':
        return cls(**data)  # From DASK deserialization

# DASK Layer: Dict for performance
@dask.delayed
def process_task(request_data: Dict, state_dict: Dict[str, Any]):
    # Convert dict → dataclass → process → dict
    state = AQGlobalState.from_dict(state_dict)
    result = process_logic(request_data, state)
    return {'updated_state': state.to_dict()}
```

## **4. API Specification**

### **4.1 Main Processing Endpoint**

#### **POST /api/v1/aq-logic/process**
```json
{
  "i": 100,
  "tp_action": [
    {
      "id": "123-456",
      "orders": "TP_1x+",
      "CloseTime": "2024-01-01 12:00:00",
      "cMP": 1,
      "lMP": 0,
      "id_mag": "abc-123"
    }
  ],
  "orders": [
    {
      "id": "456",
      "route": "BA(o)-1",
      "i": 99,
      "tp": 1.2345,
      "cycle": "MISC_MAG_TP",
      "c": 1.2340,
      "orderdata": {
        "AQ": {"BA": {"Bid": 1.2339, "Ask": 1.2341}},
        "id_mag": "abc-123",
        "MRnum": 0
      }
    }
  ],
  "xlabels": ["2024-01-01 11:59:00", "2024-01-01 12:00:00"],
  "point": {
    "o": 1.2340, "c": 1.2345, "h": 1.2350, "l": 1.2335,
    "v": 1000, "t": 1704110400000,
    "bidaskdata": [[1.2339, 1.2341, 1.2345, 100, 1704110400000, 0, 100]]
  },
  "app_config": {
    "PostAQrange": ["2024-01-01 01:00:00", "2024-01-01 17:00:00"],
    "PreAQrange": ["2024-01-01 17:00:00", "2024-01-02 01:00:00"]
  },
  "currency": "eurusd",
  "current_time": "2024-01-01 12:00:00"
}
```

#### **Response**
```json
{
  "result_aq": {
    "MainSS": {"OA": true, "CA": false},
    "ShadowSS-VA0": {"OA": false, "CA": true},
    "ShadowSS-AQH": {"OA": false, "CA": true}
  },
  "tmp_aq_tp_action": [
    {
      "id": "123-456",
      "orders": "TP_1x+",
      "CloseTime": "2024-01-01 12:01:00"
    }
  ],
  "flg_aq_ss": true,
  "data_single": {
    "MainSS": {"GTAtype": "Xpip-VA0", "DomainName": "FSP"},
    "ShadowSS-VA0": {"GTAtype": "Invalid VA0", "DomainName": "Xpip-VA0SP"},
    "ShadowSS-AQH": {"GTAtype": "AQH-SP", "DomainName": "AQH-SP"}
  },
  "success": true,
  "processing_time_ms": 22.5
}
```

### **4.2 Additional Endpoints**

#### **State Management**
- `GET /api/v1/global-state/{task_name}` - Get current state
- `POST /api/v1/global-state/reset` - Force state reset
- `GET /api/v1/global-state/status` - State health check

#### **Processing Variants**
- `POST /api/v1/aq-logic/process-ac` - AQlogicAC processing
- `POST /api/v1/aq-logic/process-ao` - AQlogicAO processing  
- `POST /api/v1/aq-logic/tracker-process` - Tracker processing

#### **Monitoring**
- `GET /health` - Service health check
- `GET /metrics` - Performance metrics
- `GET /api/v1/dask/status` - DASK cluster status

## **5. Performance Specifications**

### **5.1 Performance Targets**

| Metric | Current | Target | Improvement |
|--------|---------|--------|-------------|
| **Processing Time** | 45ms | 22ms | 2x faster |
| **Throughput** | 80 req/min | 180 req/min | 2.25x higher |
| **Concurrent Workers** | 3 | 3+ | Scalable |
| **DASK Overhead** | N/A | <5ms | Minimal |

### **5.2 Performance Breakdown**

```python
# Sequential Processing (Current)
MainSS:       15ms
ShadowSS-VA0: 15ms  
ShadowSS-AQH: 15ms
Total:        45ms

# DASK Parallel Processing (Target)
All tasks parallel: max(15ms, 15ms, 15ms) = 15ms
DASK overhead:      ~5ms (serialization + coordination)
Network overhead:   ~2ms
Total:              22ms

# Performance Factors
- Python GIL bypass: +100% (true parallelism)
- Serialization cost: -5ms (dict → process → dict)
- Network efficiency: -2ms (HTTP vs function call)
```

### **5.3 Scalability Characteristics**

#### **Vertical Scaling**
- Single machine: 3 DASK processes (current target)
- Can scale to N CPU cores available
- Memory usage: ~3x current (isolated processes)

#### **Horizontal Scaling** 
- DASK distributed cluster support
- Multiple machine deployment
- Redis-based state synchronization
- Load balancer compatible

## **6. Implementation Phases**

### **Phase 1: Core Infrastructure (Week 1-2)**
- [ ] FastAPI application setup
- [ ] Basic API endpoints (/health, /process)
- [ ] Request/Response models (compatible with client)
- [ ] Configuration management
- [ ] Basic logging and monitoring

### **Phase 2: AQ Logic Extraction (Week 3-4)**
- [ ] Extract zone logic from original script
  - [ ] Zone 0 (Zone02Check) → `zone_0.py`
  - [ ] Zone 1 (Zone12Check) → `zone_1.py`  
  - [ ] Zone 3 (Zone3Check) → `zone_3.py`
  - [ ] Zone 6 (Zone6Check) → `zone_6.py`
- [ ] AQ utility functions (`aq_functions.py`)
- [ ] Global state models (`aq_global_state.py`)
- [ ] Task configuration system

### **Phase 3: DASK Integration (Week 5-6)**
- [ ] DASK process setup
- [ ] Task serialization/deserialization
- [ ] DASK task wrappers
- [ ] Process coordination engine
- [ ] Performance testing and optimization

### **Phase 4: Global State Management (Week 7-8)**
- [ ] Redis integration for state persistence
- [ ] Client trigger mechanism
- [ ] Reset/continue decision logic
- [ ] State corruption detection
- [ ] Atomic state operations

### **Phase 5: Testing & Optimization (Week 9-10)**
- [ ] Unit tests for all zones
- [ ] Integration tests for full flow
- [ ] Performance benchmarking
- [ ] Load testing with multiple clients
- [ ] Production deployment preparation

### **Phase 6: Production Deployment (Week 11-12)**
- [ ] Docker containerization
- [ ] CI/CD pipeline setup
- [ ] Monitoring and alerting
- [ ] Documentation completion
- [ ] Client migration and validation

## **7. Risk Assessment & Mitigation**

### **7.1 High-Risk Items**

#### **State Synchronization Complexity**
- **Risk**: Complex global state management across processes
- **Mitigation**: Redis atomic operations, comprehensive testing
- **Fallback**: In-memory state with file backup

#### **DASK Serialization Overhead**
- **Risk**: Serialization cost exceeding performance gains  
- **Mitigation**: Custom serializers, performance profiling
- **Fallback**: Thread-based parallelism for specific components

#### **Client Migration Complexity**
- **Risk**: Breaking existing client code
- **Mitigation**: Maintain exact API compatibility
- **Fallback**: Gradual migration with feature flags

### **7.2 Medium-Risk Items**

#### **Performance Regression**
- **Risk**: New architecture slower than original
- **Mitigation**: Continuous benchmarking, optimization
- **Fallback**: Hybrid approach (critical paths sequential)

#### **Redis Dependency**
- **Risk**: Additional infrastructure complexity
- **Mitigation**: Redis clustering, backup strategies
- **Fallback**: In-memory state with data loss acceptance

### **7.3 Low-Risk Items**

#### **Zone Logic Extraction**
- **Risk**: Missing edge cases in zone logic
- **Mitigation**: Extensive testing with historical data
- **Fallback**: Gradual zone migration

## **8. Success Metrics**

### **8.1 Performance Metrics**
- [ ] **Latency**: 45ms → 22ms (2x improvement)
- [ ] **Throughput**: 80 → 180 requests/minute
- [ ] **Error Rate**: <0.1% (same as current)
- [ ] **Availability**: >99.9% (improved from current)

### **8.2 Quality Metrics**
- [ ] **Test Coverage**: >90% for all zone logic
- [ ] **Code Quality**: No critical Sonar issues
- [ ] **Documentation**: Complete API and architecture docs
- [ ] **Monitoring**: Full observability stack

### **8.3 Business Metrics**
- [ ] **Client Compatibility**: 100% backward compatibility
- [ ] **Migration Success**: Zero downtime deployment
- [ ] **Developer Experience**: Improved debugging and monitoring
- [ ] **Operational Cost**: Reduced infrastructure complexity

## **9. Conclusion**

The AQ Microservice refactoring provides:

1. **2x Performance Improvement** through DASK process parallelism
2. **Scalable Architecture** supporting multiple concurrent workers
3. **Maintainable Code Structure** with clear separation of concerns
4. **Backward Compatibility** with existing client implementations
5. **Production-Ready Infrastructure** with monitoring and state management

The architecture successfully transforms a complex monolithic function into a high-performance, scalable microservice while preserving the original business logic and maintaining full compatibility with existing clients.

**Next Steps**: Begin Phase 1 implementation with FastAPI core infrastructure and basic endpoint setup.