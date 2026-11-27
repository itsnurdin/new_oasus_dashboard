# 📚 Trading Routes Module Documentation

## 📋 Table of Contents
1. [Overview](#overview)
2. [Module Structure](#module-structure)
3. [How to Use](#how-to-use)
4. [Before vs After Comparison](#before-vs-after-comparison)
5. [API Reference](#api-reference)
6. [Migration Guide](#migration-guide)
7. [Examples](#examples)
8. [Testing](#testing)

## 🎯 Overview

The Trading Routes module extracts and reorganizes the complex routing logic from the original 2000+ line `cycles/__init__.py` file. This module handles all magnetic routing, capacity routing, F02/F03 processing, and route validation in a clean, maintainable structure.

### **Key Features:**
- ✅ **Modular Design**: Each route type has its own processor
- ✅ **Type Safety**: Full type hints with dataclasses
- ✅ **Testable**: Each component can be tested independently
- ✅ **Maintainable**: Clear separation of concerns
- ✅ **Extensible**: Easy to add new route types

## 🏗️ Module Structure

```
src/trading/routes/
├── __init__.py                 # Module exports and default instances
├── magnetic_routes.py          # Magnetic route processing (Magroute logic)
├── capacity_routes.py          # Capacity route processing (PrepCap logic)
├── f02_routes.py              # F02 route processing (F02RRTrack logic)
├── f03_routes.py              # F03 route processing (F03HITTrack, F03STPTrack)
└── route_validator.py         # Route validation utilities
```

## 🚀 How to Use

### **Basic Usage**

```python
from src.trading.routes import (
    MagneticRouteProcessor,
    CapacityRouteProcessor,
    F02RouteProcessor,
    F03RouteProcessor
)

# Initialize processors
magnetic_processor = MagneticRouteProcessor()
capacity_processor = CapacityRouteProcessor()
f02_processor = F02RouteProcessor()
f03_processor = F03RouteProcessor()

# Use in your cycle processing
def process_track(track, context):
    if track.cycle == MISC_MAGROUTE_MAIN:
        result = magnetic_processor.process_magnetic_route(context)
    elif track.cycle == MISC_C4_CAP:
        result = capacity_processor.process_capacity_route(context)
    elif track.cycle == MISC_RR_F02:
        result = f02_processor.process_f02_route(context)
    # ... handle result
```

### **Using Default Instances**

```python
from src.trading.routes import (
    default_magnetic_processor,
    default_capacity_processor,
    default_f02_processor
)

# Ready-to-use instances
result = default_magnetic_processor.process_magnetic_route(context)
```

### **Context Creation**

```python
from src.trading.routes.magnetic_routes import MagneticRouteContext

# Create context for magnetic route processing
context = MagneticRouteContext(
    i=current_index,
    track_obj=track,
    point=current_point,
    cross=detected_cross,
    data=track_data,
    sr=sr_manager,
    status=current_status
)

result = magnetic_processor.process_magnetic_route(context)
```

## 🔄 Before vs After Comparison

### **🔴 Before: Original Code (cycles/__init__.py)**

```python
# Original: 2000+ lines in single file with nested logic
def process(point, lastpoint, breach, sr, length_data, awal, currency):
    # ... 200 lines of setup ...
    
    # Magnetic route processing buried in massive if/elif chain
    for index, j in enumerate(tracker):
        if j.cycle == MISC_MAGROUTE_MAIN and j._for == TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS:
            # 300+ lines of complex magnetic routing logic
            MagCrossType = MagCrossDef(CROSS, '1stC' if point['signal'] > point['macd'] else '2ndC', j.data)
            j.data['Cross'][MagCrossType.split('-')[0]] = CROSS if MagCrossType.split('-')[-1] != 'r' else None
            magroute = misc.C4Buy.magnetic_route(MagCrossType, point, list(j.data['TpPdL'].keys())[0], j.data)
            
            # ... 200+ more lines of complex logic ...
            
        elif j._for == BUY_CAPACITY_ROUTE:
            # 150+ lines of capacity route logic mixed with other concerns
            Datatmpcap = PrepCap(i, j, status, CROSS, j.data, point, True if j.isDone() else False)
            
            # ... more complex nested logic ...
            
        elif j.cycle == MISC_RR_F02:
            # 200+ lines of F02 processing mixed with everything else
            Datatmp = F02RRTrack(i, j, j.fcrosses, j.scrosses, j.data, point, CROSS, True if j.isDone() else False)
            
            # ... more complex logic ...
    
    # ... 500+ more lines of mixed concerns ...
```

**❌ Problems with Original:**
- **Monolithic**: All logic in one massive function
- **Hard to Test**: Cannot test individual route types
- **Hard to Debug**: Need to navigate 2000+ lines to find issues
- **Hard to Maintain**: Changes affect unrelated code
- **No Type Safety**: No clear contracts or interfaces
- **Mixed Concerns**: Route logic mixed with state management

### **🟢 After: New Modular Structure**

```python
# New: Clean, modular, testable structure

# 1. Clear context definition
@dataclass
class MagneticRouteContext:
    i: int
    track_obj: Any
    point: dict
    cross: float
    data: dict
    sr: SRManager
    status: int

# 2. Focused processor class
class MagneticRouteProcessor:
    def process_magnetic_route(self, context: MagneticRouteContext) -> MagneticRouteResult:
        """Clean, focused magnetic route processing"""
        cross_num = self._determine_cross_type(context.cross, context.data)
        
        if cross_num == 'n1stC-r':
            return self._process_n1stc_range(context)
        elif cross_num == 'n1stC':
            return self._process_n1stc(context)
        # ... clear, organized logic
    
    def _process_n1stc(self, context: MagneticRouteContext) -> MagneticRouteResult:
        """Focused n1stC processing - easy to understand and test"""
        # Clear, single-purpose logic
        context.data.setdefault('Cross', {}).setdefault('fC', 1)
        magroute = magnetic_route("n1stC", context.point, list(context.data['TpPdL'].keys())[0], context.data)
        
        if self._should_create_rr_route(context, magroute):
            return self._create_rr_route(context, magroute)
        
        return MagneticRouteResult(delete_track=False, data=context.data)

# 3. Usage in main cycle processor
class CycleEngine:
    def __init__(self):
        self.magnetic_processor = MagneticRouteProcessor()
        self.capacity_processor = CapacityRouteProcessor()
        self.f02_processor = F02RouteProcessor()
    
    def process_tracks(self, context):
        """Clean delegation to specialized processors"""
        for track in self.tracker_manager.get_tracks():
            if track.cycle == MISC_MAGROUTE_MAIN:
                mag_context = MagneticRouteContext(...)
                result = self.magnetic_processor.process_magnetic_route(mag_context)
            elif track.cycle == MISC_C4_CAP:
                cap_context = CapacityRouteContext(...)
                result = self.capacity_processor.process_capacity_route(cap_context)
            # Handle result...
```

**✅ Benefits of New Structure:**
- **Modular**: Each route type in its own focused class
- **Testable**: Can test each processor independently
- **Type Safe**: Clear contracts with dataclasses
- **Maintainable**: Easy to find and modify specific logic
- **Debuggable**: Know exactly where each route type is processed
- **Extensible**: Easy to add new route types

## 📖 API Reference

### **MagneticRouteProcessor**

```python
class MagneticRouteProcessor:
    def process_magnetic_route(self, context: MagneticRouteContext) -> MagneticRouteResult:
        """Process magnetic route logic"""
    
    def _determine_cross_type(self, cross: float, data: dict) -> str:
        """Determine type of cross (n1stC, 2xn2ndC, etc.)"""
    
    def _process_n1stc(self, context: MagneticRouteContext) -> MagneticRouteResult:
        """Process n1stC cross logic"""
    
    def _should_create_rr_route(self, context: MagneticRouteContext, magroute: dict) -> bool:
        """Check if RR route should be created"""
```

### **CapacityRouteProcessor**

```python
class CapacityRouteProcessor:
    def process_capacity_route(self, context: CapacityRouteContext) -> CapacityRouteResult:
        """Process capacity route logic"""
    
    def _check_capacity_init(self, status: int, cross: float) -> Optional[str]:
        """Check capacity initialization conditions"""
    
    def _should_renew_capacity(self, cap_init_check: str, context: CapacityRouteContext) -> bool:
        """Check if capacity should be renewed"""
```

### **F02RouteProcessor**

```python
class F02RouteProcessor:
    def process_f02_route(self, context: F02RouteContext) -> F02RouteResult:
        """Process F02 route logic"""
    
    def _process_n1stc_f02(self, context: F02RouteContext) -> F02RouteResult:
        """Process n1stC for F02"""
    
    def _handle_rr_valid_final_true(self, context: F02RouteContext) -> F02RouteResult:
        """Handle valid RR with Final_TPFake = True"""
```

### **Context Classes**

```python
@dataclass
class MagneticRouteContext:
    i: int              # Current index
    track_obj: Any      # Track object
    point: dict         # Current data point
    cross: float        # Detected cross
    data: dict          # Track data
    sr: SRManager       # Support/Resistance manager
    status: int         # Current status

@dataclass
class MagneticRouteResult:
    delete_track: bool = False          # Should track be deleted
    data: dict = None                   # Updated data
    mag_insert: Optional[Dict] = None   # Magnetic insert data
    mag_exit: bool = False              # Should exit
    mag_entry: Optional[str] = None     # Entry type
    action: str = ""                    # Action description
    d_history_mag: str = ""            # History message
```

## 🔄 Migration Guide

### **Step 1: Replace Inline Route Processing**

**Before:**
```python
# In cycles/__init__.py process() function
if j.cycle == MISC_MAGROUTE_MAIN:
    # 300+ lines of inline logic
    MagCrossType = MagCrossDef(CROSS, '1stC' if point['signal'] > point['macd'] else '2ndC', j.data)
    # ... complex logic ...
```

**After:**
```python
# In cycle engine
if track.cycle == MISC_MAGROUTE_MAIN:
    context = MagneticRouteContext(
        i=i, track_obj=track, point=point, cross=cross,
        data=track.data, sr=sr, status=status
    )
    result = self.magnetic_processor.process_magnetic_route(context)
    self._handle_route_result(track, result)
```

### **Step 2: Extract Route-Specific Logic**

**Before:**
```python
# Mixed in main function
def PrepCap(cData, TrackObj, status, CROSS, data, point, tFinal):
    # 150+ lines of capacity logic mixed with everything
```

**After:**
```python
# Dedicated processor
class CapacityRouteProcessor:
    def process_capacity_route(self, context: CapacityRouteContext) -> CapacityRouteResult:
        # Clean, focused logic
```

### **Step 3: Update Imports**

```python
# Old imports
from cycles import process  # Everything in one place

# New imports  
from src.trading.routes import (
    MagneticRouteProcessor,
    CapacityRouteProcessor,
    F02RouteProcessor,
    F03RouteProcessor
)
```

## 💡 Examples

### **Example 1: Basic Magnetic Route Processing**

```python
from src.trading.routes.magnetic_routes import MagneticRouteProcessor, MagneticRouteContext

processor = MagneticRouteProcessor()

# Create context
context = MagneticRouteContext(
    i=100,
    track_obj=current_track,
    point={'macd': 0.001, 'signal': 0.0005, 'h': 1.2345, 'l': 1.2300},
    cross=-1,  # n1stC
    data={'TpPdL': {'R1': {'fn': 1.2320}}, 'MP': 1},
    sr=sr_manager,
    status=7
)

# Process route
result = processor.process_magnetic_route(context)

# Handle result
if result.delete_track:
    tracker.remove(current_track)
if result.mag_insert:
    tracker.append(create_track_from_insert(result.mag_insert))
```

### **Example 2: Capacity Route Processing**

```python
from src.trading.routes.capacity_routes import CapacityRouteProcessor, CapacityRouteContext

processor = CapacityRouteProcessor()

context = CapacityRouteContext(
    i=150,
    track_obj=cap_track,
    status=5,
    cross=-1,
    data={'1xCap': 1, 'RestartCap': True, 'MSPdL': 1.2300},
    point={'h': 1.2350, 'l': 1.2310, 'c': 1.2340},
    sr=sr_manager,
    t_final=True
)

result = processor.process_capacity_route(context)
print(f"Action: {result.type_insert}")  # "2XcapV" or "reinsert"
```

### **Example 3: Integration with Cycle Engine**

```python
class CycleEngine:
    def __init__(self):
        self.magnetic_processor = MagneticRouteProcessor()
        self.capacity_processor = CapacityRouteProcessor()
        self.f02_processor = F02RouteProcessor()
    
    def process_track(self, track, cycle_context):
        """Process individual track with appropriate route processor"""
        
        if track.cycle == MISC_MAGROUTE_MAIN:
            context = MagneticRouteContext(
                i=cycle_context.i,
                track_obj=track,
                point=cycle_context.point,
                cross=cycle_context.cross,
                data=track.data,
                sr=cycle_context.sr,
                status=cycle_context.status
            )
            return self.magnetic_processor.process_magnetic_route(context)
            
        elif track.cycle == MISC_C4_CAP:
            context = CapacityRouteContext(
                i=cycle_context.i,
                track_obj=track,
                status=cycle_context.status,
                cross=cycle_context.cross,
                data=track.data,
                point=cycle_context.point,
                sr=cycle_context.sr,
                t_final=track.isDone()
            )
            return self.capacity_processor.process_capacity_route(context)
        
        # ... other route types
```

## 🧪 Testing

### **Unit Testing Individual Processors**

```python
import pytest
from src.trading.routes.magnetic_routes import MagneticRouteProcessor, MagneticRouteContext

class TestMagneticRouteProcessor:
    def setup_method(self):
        self.processor = MagneticRouteProcessor()
    
    def test_n1stc_processing(self):
        """Test n1stC cross processing"""
        context = MagneticRouteContext(
            i=100,
            track_obj=mock_track,
            point={'macd': 0.001, 'signal': 0.0005},
            cross=-1,
            data={'TpPdL': {'R1': {'fn': 1.2320}}, 'Cross': {}},
            sr=mock_sr_manager,
            status=7
        )
        
        result = self.processor.process_magnetic_route(context)
        
        assert result.data['Cross']['fC'] == 1
        assert 'n1stC_route' in result.data['TpPdL']['R1']
    
    def test_rr_route_creation(self):
        """Test RR route creation logic"""
        # Test specific RR route scenarios
        pass
    
    def test_cross_type_detection(self):
        """Test cross type detection logic"""
        cross_type = self.processor._determine_cross_type(-1, {'Cross': {'fC': 0}})
        assert cross_type == 'n1stC'
```

### **Integration Testing**

```python
class TestRouteIntegration:
    def test_full_magnetic_route_flow(self):
        """Test complete magnetic route processing flow"""
        # Setup complete context
        # Process through multiple cross types
        # Verify end-to-end behavior
        pass
    
    def test_route_processor_interactions(self):
        """Test interactions between different route processors"""
        # Test magnetic -> capacity route transitions
        # Test F02 -> F03 route transitions
        pass
```

### **Performance Testing**

```python
class TestRoutePerformance:
    def test_magnetic_route_performance(self):
        """Test magnetic route processing performance"""
        # Benchmark against original inline code
        # Ensure no significant performance degradation
        pass
```

## 🎯 Best Practices

### **1. Context Creation**
- Always create appropriate context objects
- Validate context data before processing
- Use type hints for better IDE support

### **2. Error Handling**
```python
try:
    result = processor.process_magnetic_route(context)
except RouteProcessingError as e:
    logger.error(f"Route processing failed: {e}")
    # Handle gracefully
```

### **3. Result Handling**
```python
def handle_route_result(track, result):
    """Standard way to handle route results"""
    if result.delete_track:
        tracker.remove(track)
    
    if result.mag_insert:
        new_track = create_track_from_insert(result.mag_insert)
        tracker.append(new_track)
    
    if result.d_history_mag:
        d_history.append((context.i, result.d_history_mag))
```

### **4. Extension Points**
```python
class CustomMagneticProcessor(MagneticRouteProcessor):
    """Extend base processor for custom logic"""
    
    def _process_custom_cross_type(self, context):
        """Add custom cross type processing"""
        # Custom logic here
        pass
```

## 🚀 Benefits Summary

| Aspect | Before | After |
|--------|--------|-------|
| **Lines of Code** | 2000+ in one file | ~200-300 per processor |
| **Testability** | Hard to test | Easy unit testing |
| **Debugging** | Navigate massive file | Know exact location |
| **Maintainability** | Change affects everything | Isolated changes |
| **Type Safety** | No type hints | Full type safety |
| **Documentation** | Minimal comments | Comprehensive docs |
| **Performance** | Same | Same with better structure |
| **Team Development** | Merge conflicts | Parallel development |

This modular structure transforms your complex routing logic into maintainable, testable, and extensible components while preserving all the original functionality.