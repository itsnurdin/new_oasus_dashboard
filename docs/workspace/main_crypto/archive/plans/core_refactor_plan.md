# 📁 Core Cycles Structure Refactoring Plan

## 🎯 **Current Analysis**

Your current structure shows:
- **`cycles/__init__.py`**: Massive 2000+ line core processing logic
- **`dummy.py`**: Order/position management, tracker operations
- **Complex interdependencies** between modules, indicators, and cycles
- **Heavy use of global state** and complex tracking systems

## 🏗️ **Proposed New Structure**

```
src/
├── 📁 core/
│   ├── __init__.py
│   ├── config.py                    # Core configurations
│   ├── exceptions.py                # Core exceptions
│   └── 📁 engine/
│       ├── __init__.py
│       ├── cycle_engine.py          # Main cycle processing engine
│       ├── status_manager.py        # Status state management (C1-C6)
│       ├── cross_detector.py        # Cross detection logic
│       └── cycle_validator.py       # Cycle validation logic
│
├── 📁 indicators/
│   ├── __init__.py
│   ├── base_indicator.py           # MACD, EMA, Signal (existing)
│   ├── secondary_indicators.py     # MDH, MDL, PDH, PDL (existing)
│   ├── cross.py                    # Cross detection (existing)
│   └── 📁 calculators/
│       ├── __init__.py
│       ├── macd_calculator.py      # Refactored MACD class
│       └── signal_calculator.py    # Signal calculation logic
│
├── 📁 cycles/
│   ├── __init__.py                 # Main interface (simplified)
│   ├── 📁 processors/
│   │   ├── __init__.py
│   │   ├── cycle_processor.py      # Main cycle processing logic
│   │   ├── status_processor.py     # Status-specific processing (C1-C12)
│   │   ├── cross_processor.py      # Cross-specific processing
│   │   └── tandem_processor.py     # Tandem cycle logic
│   │
│   ├── 📁 strategies/
│   │   ├── __init__.py
│   │   ├── c3_strategies.py        # C3-specific strategies
│   │   ├── c4_strategies.py        # C4-specific strategies
│   │   ├── c5_strategies.py        # C5-specific strategies
│   │   ├── capacity_strategies.py  # Capacity-related strategies
│   │   └── magnetic_strategies.py  # Magnetic route strategies
│   │
│   ├── 📁 validators/
│   │   ├── __init__.py
│   │   ├── sling_validator.py      # Sling qualification logic
│   │   ├── cycle_validator.py      # Cycle validation
│   │   └── bbb_validator.py        # BBB detection logic
│   │
│   ├── 📁 state/
│   │   ├── __init__.py
│   │   ├── cycle_state.py          # C1-C6 state management
│   │   ├── global_state.py         # Global variables management
│   │   └── status_tracker.py       # Status tracking
│   │
│   └── news.py                     # News logic (existing)
│
├── 📁 trading/
│   ├── __init__.py
│   ├── 📁 orders/
│   │   ├── __init__.py
│   │   ├── order_manager.py        # Order creation/management (from dummy.py)
│   │   ├── position_manager.py     # Position tracking
│   │   ├── order_factory.py        # Order creation factory
│   │   └── execution_engine.py     # Order execution logic
│   │
│   ├── 📁 tracking/
│   │   ├── __init__.py
│   │   ├── tracker_manager.py      # Tracker operations (from dummy.py)
│   │   ├── track_processor.py      # Track processing logic
│   │   ├── track_validator.py      # Track validation
│   │   └── track_factory.py        # Track creation
│   │
│   ├── 📁 routes/
│   │   ├── __init__.py
│   │   ├── magnetic_routes.py      # Magnetic routing logic
│   │   ├── capacity_routes.py      # Capacity routing
│   │   ├── f02_routes.py           # F02 routing
│   │   ├── f03_routes.py           # F03 routing (HIT/STP)
│   │   └── route_validator.py      # Route validation
│   │
│   └── 📁 risk/
│       ├── __init__.py
│       ├── risk_manager.py         # Risk management
│       ├── stop_loss.py            # Stop loss logic
│       └── take_profit.py          # Take profit logic
│
├── 📁 types/
│   ├── __init__.py
│   ├── 📁 models/
│   │   ├── __init__.py
│   │   ├── cycle_models.py         # Cycle data models
│   │   ├── order_models.py         # Order data models
│   │   ├── track_models.py         # Track data models
│   │   └── state_models.py         # State data models
│   │
│   ├── 📁 enums/
│   │   ├── __init__.py
│   │   ├── track_enums.py          # TrackEnum, Track, Tracker (from types.py)
│   │   ├── action_enums.py         # BUY, SELL, TP, VOID
│   │   ├── status_enums.py         # Status constants
│   │   └── cycle_enums.py          # Cycle constants
│   │
│   ├── 📁 managers/
│   │   ├── __init__.py
│   │   ├── sr_manager.py           # SRManager (from types.py)
│   │   ├── time_config.py          # TimeAQConfig classes
│   │   └── global_manager.py       # Global data management
│   │
│   └── constants.py                # All constants
│
└── 📁 utils/
    ├── __init__.py
    ├── calculations.py             # Helper calculations
    ├── validators.py               # Data validation
    ├── formatters.py               # Data formatting
    └── helpers.py                  # General helpers
```

## 🔄 **Migration Strategy**

### **Phase 1: Extract Core Components** (Low Risk)
```python
# 1. Extract cycle state management
src/cycles/state/cycle_state.py
├── C1, C2, C3, C4, C5, C6 management
├── Status tracking (0-12)
├── Default cycle structure
└── State validation

# 2. Extract order management  
src/trading/orders/order_manager.py
├── open() function from dummy.py
├── close() function from dummy.py
├── Order lifecycle management
└── Order validation
```

### **Phase 2: Extract Processors** (Medium Risk)
```python
# 3. Extract status processors
src/cycles/processors/status_processor.py
├── Status 0-12 processing logic
├── Cross handling per status
├── Cycle transitions
└── Validation rules

# 4. Extract tracking system
src/trading/tracking/tracker_manager.py
├── Tracker class operations
├── Track lifecycle management
├── Track processing logic
└── Track validation
```

### **Phase 3: Extract Complex Logic** (Higher Risk)
```python
# 5. Extract magnetic routes
src/trading/routes/magnetic_routes.py
├── F02RRTrack logic
├── F03HITTrack logic  
├── F03STPTrack logic
├── Magroute logic
└── Route validation

# 6. Extract strategy logic
src/cycles/strategies/
├── C3/C4/C5 specific strategies
├── Capacity strategies
├── BBB strategies
└── Tandem strategies
```

## 📋 **Key Files Breakdown**

### **🎯 src/core/engine/cycle_engine.py**
```python
class CycleEngine:
    """Main cycle processing engine"""
    
    def __init__(self, sr_manager, data_processor):
        self.sr_manager = sr_manager
        self.data_processor = data_processor
        self.status_manager = StatusManager()
        self.cross_detector = CrossDetector()
        
    def process_cycle(self, point, lastpoint, breach, sr, length_data, awal, currency):
        """Main cycle processing method (from process() function)"""
        # Extract main logic from cycles/__init__.py
        pass
        
    def handle_cross_detection(self, cross):
        """Handle cross detection logic"""
        pass
        
    def update_cycle_state(self, status, cross, point):
        """Update cycle state based on status and cross"""
        pass
```

### **🎯 src/cycles/processors/status_processor.py**
```python
class StatusProcessor:
    """Handles status-specific processing logic"""
    
    def process_status_0(self, cross, point, i):
        """Beginning of cycle (2ndC)"""
        pass
        
    def process_status_1_to_12(self, status, cross, point, i):
        """Handle each status processing"""
        pass
        
    def handle_tandem_logic(self, status):
        """Handle tandem cycle logic"""
        pass
```

### **🎯 src/trading/orders/order_manager.py**
```python
class OrderManager:
    """Manages order operations (from dummy.py)"""
    
    def __init__(self):
        self.orders = []
        self.history = []
        self.idn = 0
        
    def open_order(self, i, tp, price, cycle, route=None, data=None):
        """Open new order (from open() function)"""
        pass
        
    def close_order(self, index, id, price, aq, void=False, mc=False):
        """Close order (from close() function)"""
        pass
        
    def get_orders(self):
        """Get all active orders"""
        return self.orders
```

### **🎯 src/trading/tracking/tracker_manager.py**
```python
class TrackerManager:
    """Manages tracker operations"""
    
    def __init__(self):
        self.tracker = Tracker()
        self.to_remove_tracker = []
        
    def add_track(self, track):
        """Add new track"""
        pass
        
    def remove_tracks(self):
        """Remove tracks marked for removal"""
        pass
        
    def process_tracks(self, point, cross, sr, status):
        """Process all active tracks"""
        pass
```

### **🎯 src/cycles/state/cycle_state.py**
```python
class CycleState:
    """Manages C1-C6 cycle state"""
    
    def __init__(self):
        self.reset_cycles()
        
    def reset_cycles(self):
        """Reset all cycles to default"""
        self.C1 = deepcopy(self.default)
        self.C2 = deepcopy(self.default)
        # ... etc
        
    def update_cycle(self, cycle_name, field, value):
        """Update specific cycle field"""
        pass
        
    def get_cycle(self, cycle_name):
        """Get specific cycle"""
        pass
```

## 🎯 **Benefits of New Structure**

### **✅ Maintainability**
- **Smaller, focused files** instead of 2000+ line file
- **Clear separation** of concerns
- **Easier debugging** - know exactly where to look
- **Better testing** - test individual components

### **✅ Scalability**
- **Easy to add** new strategies/processors
- **Modular design** allows independent development
- **Clear interfaces** between components
- **Plugin architecture** for new features

### **✅ Performance**
- **Lazy loading** of components
- **Better memory management**
- **Optimized processing** paths
- **Reduced coupling**

### **✅ Team Development**
- **Multiple developers** can work on different components
- **Clear ownership** of modules
- **Reduced merge conflicts**
- **Better code reviews**

## ⚠️ **Migration Considerations**

### **Challenges:**
1. **Complex State Dependencies**: Many global variables interdependent
2. **Circular References**: Modules reference each other
3. **Order of Operations**: Critical timing in track processing
4. **Data Flow**: Complex data passing between functions

### **Risk Mitigation:**
1. **Comprehensive Testing**: Test each phase thoroughly
2. **Gradual Migration**: One component at a time
3. **Backward Compatibility**: Keep old interfaces during transition
4. **State Management**: Careful handling of global state
5. **Documentation**: Document data flow and dependencies

## 🚀 **Implementation Steps**

### **Step 1-3: Foundation** (Week 1-2)
1. Create new folder structure
2. Extract simple utilities and constants
3. Create base classes and interfaces

### **Step 4-6: Core Components** (Week 3-4)
4. Extract order management (dummy.py)
5. Extract cycle state management
6. Extract basic processors

### **Step 7-9: Complex Logic** (Week 5-6)
7. Extract tracking system
8. Extract magnetic routes
9. Extract strategy logic

### **Step 10-12: Integration** (Week 7-8)
10. Integrate all components
11. Performance optimization
12. Comprehensive testing

## 📍 **Answer to Your Question**

> **Should scripts in modules (indicators or cycles) be in core folder?**

**My Recommendation:**

- **indicators/** → Keep separate (they're tools used by core)
- **cycles/** → Move to **core/cycles/** (they ARE the core business logic)
- **types/** → Keep separate but organized (shared across all modules)

**Reasoning:**
- **Cycles ARE your core business logic** - they should be in core
- **Indicators are utilities** that core uses - keep them separate
- **Types are shared contracts** - keep them accessible to all modules

This structure will make your codebase much more maintainable and scalable!