# Cycle State Management Documentation

## 📁 Overview

The `/cycles/state/` module is responsible for managing all state-related operations in the trading cycle system. This module replaces the scattered global variables from the original `cycles/__init__.py` with organized, maintainable state management classes.

## 📋 File Structure

```
src/cycles/state/
├── __init__.py           # Module interface and exports
├── cycle_state.py        # C1-C6 cycle state management
├── global_state.py       # Global variables management
└── status_tracker.py     # Status transitions (0-12) tracking
```

---

## 🔄 CycleState (`cycle_state.py`)

### **Purpose**
Manages the state of trading cycles C1 through C6, replacing the global cycle variables from the original implementation.

### **What it Does**
- Maintains individual cycle data (start, end, mdh, mdl, pdh, pdl)
- Provides methods to update cycle fields safely
- Handles nested field updates (e.g., `mdl.macd`)
- Maintains backward compatibility with dictionary format
- Supports cycle copying for tandem logic

### **Before vs After Comparison**

#### **Before (Original Implementation)**
```python
# Global variables scattered throughout cycles/__init__.py
C1 = {'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}
C2 = {'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}
C3 = {'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}
C4 = {'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}
C5 = {'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}
C6 = {'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}

# Scattered updates throughout the code
def process(...):
    global C1, C2, C3, C4, C5, C6
    
    # Direct access and modification
    C3['mdh'] = point
    C3['start'] = i
    C1['mdl']['macd'] = point['macd']
    
    # Tandem logic - manual copying
    C1 = deepcopy(C5)
    C2 = deepcopy(default)
    # ... more manual state management
```

#### **After (New Implementation)**
```python
# Organized state management
from src.cycles.state import CycleState

# Initialize once
cycle_state = CycleState()

# Clear, organized updates
cycle_state.set_cycle_mdh('C3', point)
cycle_state.set_cycle_start('C3', i)
cycle_state.update_cycle_field('C1', 'mdl.macd', point['macd'])

# Organized tandem logic
cycle_state.copy_cycle('C5', 'C1')
cycle_state.reset_cycle('C2')

# Backward compatibility
cycles_dict = cycle_state.get_all_cycles()  # Returns original dict format
```

### **How to Use**

#### **Basic Usage**
```python
from src.cycles.state import CycleState

# Initialize
cycle_state = CycleState()

# Set cycle boundaries
cycle_state.set_cycle_start('C3', 150)
cycle_state.set_cycle_end('C3', 200)

# Set cycle extremes
cycle_state.set_cycle_mdh('C3', {'macd': 0.0025, 'h': 1.2350})
cycle_state.set_cycle_mdl('C3', {'macd': -0.0015, 'l': 1.2320})
cycle_state.set_cycle_pdh('C3', {'h': 1.2355, 'time': '2024-01-01 10:30:00'})
cycle_state.set_cycle_pdl('C3', {'l': 1.2315, 'time': '2024-01-01 09:45:00'})
```

#### **Advanced Field Updates**
```python
# Update nested fields
cycle_state.update_cycle_field('C3', 'mdl.macd', -0.0020)
cycle_state.update_cycle_field('C3', 'pdl.time', '2024-01-01 09:30:00')

# Get specific values
macd_value = cycle_state.get_cycle_value('C3', 'mdl.macd')
start_time = cycle_state.get_cycle_value('C3', 'start')
```

#### **Cycle Operations**
```python
# Check cycle status
if cycle_state.is_cycle_started('C3'):
    print("C3 has started")

# Get cycle duration
duration = cycle_state.get_cycle_duration('C3')

# Copy cycles (for tandem logic)
cycle_state.copy_cycle('C5', 'C1')

# Reset specific cycle
cycle_state.get_cycle('C2').reset()
```

---

## 🌍 GlobalState (`global_state.py`)

### **Purpose**
Manages all global variables from the original implementation using a thread-safe singleton pattern.

### **What it Does**
- Centralizes all global state variables
- Provides thread-safe access to shared state
- Manages tandem logic state
- Tracks PdH and cross data
- Handles BBB and capacity flags
- Manages AQ global state

### **Before vs After Comparison**

#### **Before (Original Implementation)**
```python
# Scattered global variables throughout cycles/__init__.py
status = 0
last_cross = None
tandem = False
tandem_mdl = {}
tandem_pdl = {}
LatestData = []
Transferdata_tablereal = []
PdH2nd = {'C1':[],'C2':[],'C3':[],'C4':[],'C5':[],'C6':[]}
BBB_Short_P2_flag = False
Start_Caproute = True
C3CapStart = True
AQglobal = {'PostAQ':{"Rangetime":None,"Num":0}, ...}
# ... 50+ more global variables

def process(...):
    global status, last_cross, tandem, Start_Caproute, BBB_Short_P2_flag
    # Direct global variable access throughout 2000+ lines
    status = 5
    last_cross = CROSS
    tandem = True
```

#### **After (New Implementation)**
```python
# Centralized global state management
from src.cycles.state import GlobalState

# Get singleton instance
global_state = GlobalState()

# Organized state access
global_state.set_status(5)
global_state.add_cross(CROSS)
global_state.set_tandem_state(True, mdl_data, pdl_data)
global_state.start_caproute = True
global_state.bbb_short_p2_flag = False
```

### **How to Use**

#### **Basic State Management**
```python
from src.cycles.state import GlobalState

# Get singleton instance (same across entire application)
global_state = GlobalState()

# Status management
current_status = global_state.get_status()
global_state.set_status(5)

# Cross tracking
global_state.add_cross(-1)
global_state.add_cross(0.1)
last_cross = global_state.last_cross
```

#### **Tandem Logic Management**
```python
# Set tandem state
global_state.set_tandem_state(
    active=True,
    mdl={'macd': -0.0015, 'l': 1.2320},
    pdl={'l': 1.2315, 'time': '2024-01-01'}
)

# Check tandem state
if global_state.tandem:
    print("In tandem mode")
    
# Clear tandem state
global_state.clear_tandem_state()
```

#### **PdH and History Tracking**
```python
# Add to PdH tracking
global_state.add_pdh_pn(150, 1, 'C3')
global_state.add_pdh_2nd('C3', 1)

# Add to history
global_state.add_to_history(150, 'C3 1st cross detected')

# Get data
pdh_data = global_state.pdh_pn
history = global_state.d_history
```

#### **AQ and Route State**
```python
# Update AQ global state
global_state.update_aq_global({
    'PostAQ': {"Rangetime": time_range, "Num": 5},
    'VAnum': 2,
    'Xpip': 150
})

# Update magnetic route state
global_state.update_mag_route_global({
    'MCNum': 1,
    'TpPdLNum': '7'
})
```

---

## 📊 StatusTracker (`status_tracker.py`)

### **Purpose**
Tracks status transitions and cycle progression, providing validation and history for the trading state machine.

### **What it Does**
- Manages status transitions (0-12)
- Validates transition rules
- Tracks status history and timing
- Provides status descriptions
- Handles tandem transition logic
- Calculates time spent in each status

### **Before vs After Comparison**

#### **Before (Original Implementation)**
```python
# Simple global status variable
status = 0

def process(...):
    global status
    
    # Manual status changes scattered throughout code
    if status == 0 and CROSS in sC:
        status = 1
    elif status == 1 and CROSS == -1:
        status = 2
    elif status == 2 and CROSS in sC:
        status = 3
    # ... 50+ lines of status transition logic
    
    # No validation, no history, no tracking
    # Tandem transitions handled manually
    if some_condition:
        status = 4  # Could be invalid transition
```

#### **After (New Implementation)**
```python
# Organized status management with validation
from src.cycles.state import StatusTracker

# Initialize
status_tracker = StatusTracker()

# Validated transitions
try:
    status_tracker.transition_to(1)  # Validates 0->1 is allowed
    status_tracker.transition_to(2)  # Validates 1->2 is allowed
    
    # Invalid transition will raise error
    status_tracker.transition_to(5)  # Error: 2->5 not allowed
except ValueError as e:
    print(f"Invalid transition: {e}")

# Get rich information
current = status_tracker.get_current_status()
description = status_tracker.get_status_description()
history = status_tracker.get_status_history()
```

### **How to Use**

#### **Basic Status Management**
```python
from src.cycles.state import StatusTracker

# Initialize
status_tracker = StatusTracker()

# Get current status
current_status = status_tracker.get_current_status()  # Returns: 0
description = status_tracker.get_status_description()  # Returns: "Beginning of cycle (2ndC)"

# Transition to next status
status_tracker.transition_to(1)
print(status_tracker.get_status_description())  # "C1 1st cross"
```

#### **Status Validation**
```python
# Check if transition is valid
if status_tracker.is_valid_transition(2, 3):
    status_tracker.transition_to(3)
else:
    print("Invalid transition")

# Force transition (bypass validation)
status_tracker.transition_to(5, force=True)
```

#### **Status History and Timing**
```python
# Get complete history
history = status_tracker.get_status_history()
for entry in history:
    print(f"{entry['timestamp']}: {entry['from_status']} -> {entry['to_status']}")

# Get time information
start_time = status_tracker.get_time_in_status(3)
duration = status_tracker.get_status_duration(3)  # seconds in status 3

# Get recent transitions
recent = status_tracker.get_last_n_transitions(3)
```

#### **Cycle Phase Information**
```python
# Get current phase
phase = status_tracker.get_cycle_phase()  # Returns: "C3", "C4", etc.

# Check state type
is_cross = status_tracker.is_in_cross_state()    # Odd statuses (1,3,5,7,9,11)
is_range = status_tracker.is_in_range_state()    # Even statuses (0,2,4,6,8,10,12)

# Check if specific status was reached
if status_tracker.has_reached_status(5):
    print("C3 1st cross was reached")
```

#### **Progression Summary**
```python
# Get comprehensive summary
summary = status_tracker.get_progression_summary()
print(f"Current: {summary['current_status']} ({summary['current_description']})")
print(f"Phase: {summary['current_phase']}")
print(f"Total transitions: {summary['total_transitions']}")
print(f"Statuses reached: {summary['statuses_reached']}")
```

---

## 🔗 Integration Example

### **Complete Usage in Cycle Engine**

```python
from src.cycles.state import CycleState, GlobalState, StatusTracker

class CycleEngine:
    def __init__(self):
        self.cycle_state = CycleState()
        self.global_state = GlobalState()
        self.status_tracker = StatusTracker()
    
    def process_cycle(self, point, lastpoint, ...):
        # Get current status
        current_status = self.status_tracker.get_current_status()
        
        # Detect cross
        cross = detect_cross(lastpoint, point)
        if cross:
            self.global_state.add_cross(cross)
        
        # Process based on status
        if current_status == 0 and cross in sC:
            # Transition to C1 1st cross
            self.status_tracker.transition_to(1)
            self.cycle_state.set_cycle_start('C1', point['i'])
            self.cycle_state.set_cycle_mdl('C1', point)
            
        elif current_status == 5 and cross == -1:
            # C3 1st cross
            self.status_tracker.transition_to(6)
            self.cycle_state.set_cycle_mdh('C3', point)
            self.global_state.add_to_history(point['i'], 'C3 1st cross')
        
        # Return cycle states for backward compatibility
        return self.cycle_state.get_all_cycles()
```

---

## 📈 Benefits

### **1. Organization**
- **Before**: 50+ global variables scattered across 2000+ lines
- **After**: Organized into 3 focused classes with clear responsibilities

### **2. Safety**
- **Before**: No validation, easy to corrupt state
- **After**: Validated transitions, thread-safe access, error handling

### **3. Maintainability**
- **Before**: Hard to track state changes, debug issues
- **After**: Complete history, logging, clear state flow

### **4. Testability**
- **Before**: Global state made unit testing impossible
- **After**: Injectable dependencies, isolated state management

### **5. Documentation**
- **Before**: No clear understanding of state flow
- **After**: Self-documenting code with status descriptions and validation

---

## 🚀 Migration Guide

### **Step 1**: Replace Global Variables
```python
# Old
global C3, status, tandem
C3['mdh'] = point
status = 5

# New
cycle_state.set_cycle_mdh('C3', point)
status_tracker.transition_to(5)
```

### **Step 2**: Update State Access
```python
# Old
if status == 5:
    C3['start'] = i

# New
if status_tracker.get_current_status() == 5:
    cycle_state.set_cycle_start('C3', i)
```

### **Step 3**: Add Error Handling
```python
# New
try:
    status_tracker.transition_to(next_status)
except ValueError as e:
    logger.error(f"Invalid status transition: {e}")
    # Handle error appropriately
```

This state management system provides a solid foundation for the entire trading cycle system while maintaining full backward compatibility with the original implementation.




d