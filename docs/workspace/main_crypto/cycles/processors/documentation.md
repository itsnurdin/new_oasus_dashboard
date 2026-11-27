# Cycle Processors Documentation

**Last Updated:** 2026-06-11  
**Code:** `main_crypto/cycles/processors/`  
**Master guide:** [SYSTEM-A-COMPLETE-GUIDE.md](../../SYSTEM-A-COMPLETE-GUIDE.md) · **Tracker mixins:** [tracker/README.md](tracker/README.md)

## Current Implementation (System A)

| Processor | File | Role in pipeline |
|-----------|------|------------------|
| `StatusProcessor` | `status_processor.py` | C1–C6 status machine; exposes `current_mp` (MR) |
| `CrossProcessor` | `cross_processor.py` | Cycle cross bookkeeping |
| `HardcodeProcessor` | `hardcode_processor.py` | HC AO/AC tracks |
| `TandemProcessor` | `tandem_processor.py` | Tandem MDL/PDL pairing |
| `TrackerProcessor` | `tracker/_core.py` + mixins | Magnetic/F02/F03 row emission (**primary**) |
| `RowBuilder` | `row_builder.py` | `tableinfo`, MR close patches |
| `CrossCodeMapper` | `cross_code_mapper.py` | Nx crossnum (`2xn2ndC`, …) |
| `companion_tppdl` | `companion_tppdl.py` | TpPdLtime enrichment |

**Pipeline order:** Status → **Tracker** → CycleEngine (HC/tandem) — see [DATA-FLOW.md](../../DATA-FLOW.md).

---

## 🎯 **Overview** (historical refactor notes)

Cycle Processors adalah sekumpulan kelas yang memecah logika massive 2000+ lines dari `cycles/__init__.py` menjadi komponen-komponen yang terorganisir dan maintainable. Setiap processor memiliki tanggung jawab spesifik dalam pemrosesan siklus trading.

## 📋 **Structure & Integration**

### **Using Existing Models**

Model `cycle_models.py` yang sudah ada **BISA dan HARUS digunakan** dengan beberapa penyesuaian:

```python
# ✅ BEFORE: Manual dictionary management
C1 = {'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}
C2 = {'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}
# ... scattered global variables

# ✅ AFTER: Using your existing models
from ...models.cycle_models import CycleState, CycleData

cycle_state = CycleState()
cycle_state.C1.start = context.i
cycle_state.C1.mdl = context.point
```

### **Enhanced Models Integration**

```python
# src/cycles/models/__init__.py
from .cycle_models import CycleState, CycleData
from .processing_models import ProcessingContext, TrackResult, ProcessorResult

__all__ = [
    'CycleState',
    'CycleData', 
    'ProcessingContext',
    'TrackResult',
    'ProcessorResult'
]

# src/cycles/models/processing_models.py
from dataclasses import dataclass
from typing import Optional, Dict, Any, List
from datetime import datetime

@dataclass
class ProcessingContext:
    """Context for cycle processing - passed between processors"""
    point: Dict[str, Any]
    lastpoint: Dict[str, Any]
    sr: Any  # SRManager
    currency: str
    length_data: int
    awal: bool
    i: int = None
    cross: Optional[float] = None
    timeskip: bool = False
    xlabels: List[datetime] = None
    
    def __post_init__(self):
        self.i = self.point['i']
        # Add other initialization logic

@dataclass
class TrackResult:
    """Result from track processing"""
    should_remove: bool = False
    new_tracks: List[Any] = None
    orders: List[Dict[str, Any]] = None
    actions: List[Dict[str, Any]] = None
    data_updates: Dict[str, Any] = None

@dataclass
class ProcessorResult:
    """Result from processor operations"""
    success: bool = True
    message: str = ""
    data: Dict[str, Any] = None
    side_effects: List[str] = None
```

## 🔧 **Processors Detailed Documentation**

### **1. StatusProcessor**

**Purpose**: Mengelola logika status 0-12 (C1-C6 cycle transitions)

**Before (Original)**:
```python
# Massive if/elif chain in process() function
if status == 0 and not timeskip:
    if CROSS in sC:
        # 50+ lines of logic...
elif status == 1 and not timeskip:
    if CROSS == -1:
        # 50+ lines of logic...
# ... continues for 12 status levels
```

**After (Refactored)**:
```python
from ...models.cycle_models import CycleState
from ...models.processing_models import ProcessingContext

class StatusProcessor:
    def process_cycle_status(self, context: ProcessingContext, cycle_state: CycleState):
        """Clean routing to specific status handlers"""
        if context.timeskip:
            return
            
        handler = self.status_handlers.get(self.status)
        if handler:
            handler(context, cycle_state)
    
    def _process_status_5(self, context: ProcessingContext, cycle_state: CycleState):
        """C3 1st cross - focused and testable"""
        if context.cross == -1:
            cycle_state.C3.mdh = context.point
            cycle_state.C3.pdh = context.point
            self._handle_capacity_route_start(context, cycle_state, status=5)
            self.status = 6
```

**Usage**:
```python
# In CycleEngine
def process_cycle(self, ...):
    context = ProcessingContext(point=point, lastpoint=lastpoint, ...)
    self.status_processor.process_cycle_status(context, self.cycle_state)
```

**Benefits**:
- ✅ Each status has its own focused method
- ✅ Easy to test individual status logic
- ✅ Clear separation of C1-C6 processing
- ✅ Uses type-safe models instead of raw dictionaries

---

### **2. TrackerProcessor**

**Purpose**: Mengelola pemrosesan semua track aktif (menggantikan massive loop)

**Before (Original)**:
```python
# 1500+ lines massive loop in process()
for index, j in enumerate(tracker):
    if j.action == BUY and j.isDone():
        # Complex logic...
    if j._for == BUY_ON_NEXT_1ST_CROSS:
        # More complex logic...
    if j.cycle == MISC_C4_CAP:
        # Even more complex logic...
    # ... hundreds of conditions
```

**After (Refactored)**:
```python
class TrackerProcessor:
    def process_active_tracks(self, context: ProcessingContext):
        """Clean, organized track processing"""
        self.to_remove_tracker.clear()
        
        for index, track in enumerate(tracker):
            result = self._process_individual_track(context, track, index)
            if result.should_remove:
                self.to_remove_tracker.append(track)
        
        self._cleanup_tracks()
    
    def _process_individual_track(self, context, track, index) -> TrackResult:
        """Route to specific track processor"""
        if track.cycle == MISC_C4_CAP:
            return self._process_capacity_track(context, track, index)
        elif track.cycle == MISC_MAGROUTE:
            return self._process_magroute_track(context, track, index)
        # ... clean routing
```

**Usage**:
```python
# Automated processing with clear results
tracker_processor = TrackerProcessor()
tracker_processor.process_active_tracks(context)
```

**Benefits**:
- ✅ Replaces 1500+ line loop with organized methods
- ✅ Each track type has its own processor
- ✅ Standardized TrackResult return values
- ✅ Easy to add new track types

---

### **3. CrossProcessor**

**Purpose**: Mengelola deteksi dan pemrosesan cross

**Before (Original)**:
```python
# Scattered cross logic throughout process()
CROSS = cross(lastpoint, point)
if CROSS != False:
    last_cross = CROSS
if tandem:
    # Cross handling in tandem...
# Cross logic mixed with other concerns
```

**After (Refactored)**:
```python
class CrossProcessor:
    def process_cross(self, context: ProcessingContext) -> Optional[float]:
        """Centralized cross processing"""
        detected_cross = cross(context.lastpoint, context.point)
        
        if detected_cross != False:
            self.last_cross = detected_cross
            self._update_cross_tracking(context, detected_cross)
            
        return detected_cross
```

**Usage**:
```python
context.cross = self.cross_processor.process_cross(context)
```

**Benefits**:
- ✅ Centralized cross detection logic
- ✅ Consistent cross tracking
- ✅ Separated from other concerns

---

### **4. HardcodeProcessor**

**Purpose**: Mengelola aturan hardcode (changeMR, coreAO, coreAC)

**Before (Original)**:
```python
# Hardcode logic mixed in main process()
if hardcode.hc.changeMR(xlabels[i], currency):
    for index, track in enumerate(tracker):
        # Complex hardcode logic mixed with everything...
hcao = hardcode.hc.coreAO(xlabels[i], currency)
if hcao is not None:
    # More mixed logic...
```

**After (Refactored)**:
```python
class HardcodeProcessor:
    def process_hardcoded_rules(self, context: ProcessingContext):
        """Organized hardcode processing"""
        self._process_change_mr_rules(context)
        self._process_core_ao_rules(context)
        self._process_core_ac_rules(context)
    
    def _process_change_mr_rules(self, context: ProcessingContext):
        """Focused changeMR processing"""
        if hardcode.hc.changeMR(context.xlabels[context.i], context.currency):
            self._update_tracker_mr_values()
```

**Usage**:
```python
self.hardcode_processor.process_hardcoded_rules(context)
```

**Benefits**:
- ✅ Separated hardcode logic from main flow
- ✅ Organized by hardcode type
- ✅ Easy to modify hardcode rules

---

### **5. TandemProcessor**

**Purpose**: Mengelola logika tandem cycle (C4→C2, C5→C2, C6→C2)

**Before (Original)**:
```python
# Tandem logic scattered in main process()
if tandem:
    C1 = deepcopy(C5)
    C2 = deepcopy(default)
    # ... tandem logic mixed everywhere
if status == 4:
    # Tandem C2 logic...
```

**After (Refactored)**:
```python
class TandemProcessor:
    def handle_tandem_logic(self, context: ProcessingContext, cycle_state: CycleState):
        """Centralized tandem handling"""
        if self.tandem:
            cycle_state.C1 = deepcopy(cycle_state.C5)
            cycle_state.C2 = CycleData()
            # Clean tandem transition
    
    def setup_tandem_transition(self, from_cycle: str, to_cycle: str, cycle_state: CycleState):
        """Organized tandem transitions"""
        if from_cycle == 'C4' and to_cycle == 'C2':
            self._handle_c4_to_c2_tandem(cycle_state)
```

**Usage**:
```python
self.tandem_processor.handle_tandem_logic(context, self.cycle_state)
```

**Benefits**:
- ✅ Centralized tandem logic
- ✅ Type-safe cycle transitions
- ✅ Clear tandem state management

## 🚀 **Integration Example**

### **Complete Integration in CycleEngine**:

```python
# src/core/engines/cycle_engine.py
from ...cycles.models import CycleState, ProcessingContext
from ...cycles.processors import (
    StatusProcessor, CrossProcessor, TrackerProcessor,
    HardcodeProcessor, TandemProcessor
)

class CycleEngine:
    def __init__(self):
        # Using your existing models!
        self.cycle_state = CycleState()
        
        # Organized processors
        self.status_processor = StatusProcessor()
        self.cross_processor = CrossProcessor()
        self.tracker_processor = TrackerProcessor()
        self.hardcode_processor = HardcodeProcessor()
        self.tandem_processor = TandemProcessor()
    
    def process_cycle(self, point, lastpoint, breach, sr, length_data, awal, currency):
        """Clean, organized processing pipeline"""
        
        # 1. Create context (using new processing models)
        context = ProcessingContext(
            point=point,
            lastpoint=lastpoint,
            sr=sr,
            currency=currency,
            length_data=length_data,
            awal=awal
        )
        
        # 2. Process cross (separated concern)
        context.cross = self.cross_processor.process_cross(context)
        
        # 3. Handle tandem (separated concern)  
        self.tandem_processor.handle_tandem_logic(context, self.cycle_state)
        
        # 4. Process hardcode (separated concern)
        self.hardcode_processor.process_hardcoded_rules(context)
        
        # 5. Process tracks (the big complex part - now organized!)
        self.tracker_processor.process_active_tracks(context)
        
        # 6. Process status (C1-C6 logic - now organized!)
        self.status_processor.process_cycle_status(context, self.cycle_state)
        
        # 7. Return using existing model method
        return self.cycle_state.get_all_cycles()
```

## 📊 **Benefits Summary**

| Aspect | Before (Original) | After (Refactored) |
|--------|-------------------|-------------------|
| **File Size** | 2000+ lines in one file | ~200 lines per processor |
| **Testing** | Hard to test massive function | Easy unit tests per processor |
| **Debugging** | Find bug in 2000 lines | Know exactly which processor |
| **Adding Features** | Modify massive function | Add to specific processor |
| **Code Review** | Review 2000 lines | Review focused changes |
| **Team Development** | Conflicts in one file | Multiple developers, different processors |
| **Understanding** | Understand entire system | Understand one processor at a time |

## 🎯 **Migration Strategy**

### **Phase 1: Models Setup**
```bash
# Use existing cycle_models.py + add processing_models.py
src/cycles/models/
├── cycle_models.py      # ✅ Already exists - use as-is!
└── processing_models.py # ➕ Add this for processor communication
```

### **Phase 2: Extract Processors One by One**
```bash
# Start with simplest processor
1. CrossProcessor (simplest)
2. TandemProcessor (medium)
3. HardcodeProcessor (medium)
4. StatusProcessor (complex)
5. TrackerProcessor (most complex)
```

### **Phase 3: Integration**
```python
# Keep original process() as fallback during migration
def process_original(...):
    # Original 2000+ lines logic
    
def process_new(...):
    # New organized processor logic
    
def process(...):
    # Choose implementation based on feature flag
    if USE_NEW_PROCESSORS:
        return process_new(...)
    else:
        return process_original(...)
```

## 🧪 **Testing Strategy**

```python
# tests/unit/test_status_processor.py
def test_status_5_c3_first_cross():
    """Test C3 first cross processing"""
    processor = StatusProcessor()
    cycle_state = CycleState()
    context = ProcessingContext(
        point={'macd': 0.001, 'h': 1.2345, 'i': 100},
        cross=-1,
        i=100
    )
    
    processor._process_status_5(context, cycle_state)
    
    assert cycle_state.C3.mdh == context.point
    assert cycle_state.C3.pdh == context.point
    assert processor.status == 6

# tests/integration/test_cycle_engine.py
def test_complete_cycle_processing():
    """Test complete cycle processing pipeline"""
    engine = CycleEngine()
    result = engine.process_cycle(...)
    
    assert 'C1' in result
    assert 'C2' in result
    # ... full integration test
```

## 🎯 **Conclusion**

Model `cycle_models.py` yang sudah ada **PERFECT** untuk digunakan dengan processors! Dengan struktur ini, Anda mendapatkan:

- ✅ **Type Safety**: Models yang sudah ada + processing models baru
- ✅ **Maintainability**: Logic terorganisir dalam processors
- ✅ **Testability**: Easy unit testing untuk setiap processor
- ✅ **Scalability**: Easy untuk add features baru
- ✅ **Team Development**: Multiple developers bisa work on different processors

Struktur ini mengubah codebase dari "monster monolith" menjadi "organized, professional architecture" sambil mempertahankan semua business logic yang sudah ada!




example usage:

# In status_processor.py:
def _process_status_1(self, context, cycle_state: CycleState):
    # Clean, type-safe access
    cycle_state.update_cycle_field('C1', 'mdh', context.point)
    
    # Easy data retrieval
    c1 = cycle_state.get_cycle('C1')
    if c1.mdl.get('macd', float('inf')) > context.point['macd']:
        cycle_state.update_cycle_field('C1', 'mdl', context.point)

# In strategies:
def should_buy(self, cycle_state: CycleState, context) -> bool:
    c1 = cycle_state.get_cycle('C1')
    c2 = cycle_state.get_cycle('C2')
    c3 = cycle_state.get_cycle('C3')
    
    # Type-safe access to cycle data
    return self._evaluate_conditions(c1.pdl.get('l'), c2.pdl.get('l'), c3.pdl.get('l'))