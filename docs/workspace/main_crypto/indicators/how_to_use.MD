# ==========================================
# Indicators Usage Guide - Complete Examples
# ==========================================

"""
Complete guide for using the refactored indicators module
"""

# ==========================================
# 1. BASIC USAGE (Same as before - Backward Compatible)
# ==========================================

from src.indicators import macd, ema, sma, signal, cross, mdl, mdh, pdl, pdh

# Sample data
data = [
    {'c': 100.0, 'h': 101.0, 'l': 99.0, 'o': 100.5},
    {'c': 101.0, 'h': 102.0, 'l': 100.0, 'o': 100.0},
    {'c': 99.0, 'h': 101.0, 'l': 98.0, 'o': 101.0},
    {'c': 102.0, 'h': 103.0, 'l': 101.0, 'o': 99.0},
    # ... more data points (need at least 26 for full MACD)
]

# Basic indicator calculations (works exactly like before)
macd_value = macd(data)
ema12_value = ema(data, 12)
ema26_value = ema(data, 26)
sma_value = sma(data, 10)

# Secondary indicators
mdl_value = mdl(data)  # Minimum MACD during under-signal periods
mdh_value = mdh(data)  # Maximum MACD during over-signal periods
pdl_value = pdl(data)  # Price low during under-signal periods
pdh_value = pdh(data)  # Price high during over-signal periods

print(f"MACD: {macd_value}")
print(f"EMA12: {ema12_value}")
print(f"MDL: {mdl_value}")

# ==========================================
# 2. CONVENIENCE FUNCTIONS (New & Improved)
# ==========================================

from src.indicators import calculate_all_indicators, quick_macd_signal, quick_support_resistance

# Calculate all indicators at once
all_indicators = calculate_all_indicators(data)
print("All indicators:", all_indicators)
# Output: {'macd': 0.123, 'signal': 0.456, 'mdl': -0.789, ...}

# Quick calculations for common patterns
macd_signal_data = quick_macd_signal(data)
print("MACD & Signal:", macd_signal_data)
# Output: {'macd': 0.123, 'signal': 0.456}

support_resistance = quick_support_resistance(data)
print("Support/Resistance:", support_resistance)
# Output: {'support': 98.5, 'resistance': 103.2}

# ==========================================
# 3. CROSS DETECTION (Enhanced)
# ==========================================

from src.indicators import cross, cross_raw, reset_cross_state

# Method 1: Using previous and current values
prev_values = {'macd': 0.1, 'signal': 0.2}
curr_values = {'macd': 0.3, 'signal': 0.25}
cross_result = cross(prev_values, curr_values)
print(f"Cross detected: {cross_result}")
# Output: 1 (bullish), -1 (bearish), 0.1/-0.1 (minor), False (no cross)

# Method 2: Using raw data (automatic detection)
if len(data) >= 2:
    cross_result = cross_raw(data)
    print(f"Cross from data: {cross_result}")

# Reset cross state when switching instruments
reset_cross_state()

# ==========================================
# 4. ADVANCED CALCULATORS (New OOP Approach)
# ==========================================

from src.indicators.calculators import MACDCalculator, SignalCalculator

# Method 1: MACDCalculator - Object-oriented approach
macd_calc = MACDCalculator(fast_period=12, slow_period=26, signal_period=9)

# Process data point by point
for point in data:
    result = macd_calc.calculate_all(point['c'])
    print(f"Price: {point['c']}, MACD: {result['macd']:.4f}, Signal: {result['signal']:.4f}")

# Process entire series at once
all_results = macd_calc.process_data_series(data)
print("MACD series:", all_results)

# Reset calculator for new instrument
macd_calc.reset()

# Method 2: SignalCalculator - Multiple calculation methods
signal_calc = SignalCalculator(period=9, method='ema')  # or 'sma', 'wma'

# Add values one by one (useful for streaming data)
for point in data:
    if 'macd' in point:  # if MACD already calculated
        signal_value = signal_calc.add_value(point['macd'])
        print(f"Signal: {signal_value}")

# Check divergence
prices = [point['c'] for point in data]
divergence = signal_calc.calculate_divergence(prices)
print("Divergence analysis:", divergence)

# ==========================================
# 5. STATE MANAGEMENT (Important for Streaming Data)
# ==========================================

from src.indicators import reset_all_states, reset_indicator_state, reset_cross_state

# Reset all states when starting fresh or switching instruments
reset_all_states()

# Or reset individual components
reset_indicator_state()  # Reset EMA calculations
reset_cross_state()      # Reset cross detection

# ==========================================
# 6. DATA VALIDATION (New Safety Feature)
# ==========================================

from src.indicators import validate_data

try:
    # Validate data before processing
    validate_data(data, min_length=26)  # Need 26 points for full MACD
    print("Data is valid")
    
    # Now safe to calculate
    result = calculate_all_indicators(data)
    
except ValueError as e:
    print(f"Data validation error: {e}")

# ==========================================
# 7. STREAMING DATA USAGE (Real-time Processing)
# ==========================================

def process_streaming_data():
    """Example for real-time data processing"""
    
    # Initialize calculators once
    macd_calc = MACDCalculator()
    signal_calc = SignalCalculator()
    
    # Reset states for new session
    reset_all_states()
    
    # Process each new data point
    def on_new_tick(price_data):
        # Calculate MACD for new tick
        result = macd_calc.calculate_all(price_data['c'])
        
        # Add to signal calculator
        signal_value = signal_calc.add_value(result['macd'])
        
        # Check for cross
        if hasattr(on_new_tick, 'prev_result'):
            cross_result = cross(
                {'macd': on_new_tick.prev_result['macd'], 'signal': on_new_tick.prev_signal},
                {'macd': result['macd'], 'signal': signal_value}
            )
            
            if cross_result:
                print(f"Cross detected: {cross_result}")
        
        # Store for next iteration
        on_new_tick.prev_result = result
        on_new_tick.prev_signal = signal_value
        
        return {
            'macd': result['macd'],
            'signal': signal_value,
            'cross': cross_result if 'cross_result' in locals() else None
        }
    
    # Simulate streaming data
    for point in data:
        result = on_new_tick(point)
        print(f"Tick result: {result}")

# ==========================================
# 8. INTEGRATION WITH EXISTING CODE (main1.py style)
# ==========================================

def integrate_with_main1():
    """How to integrate with your existing main1.py style code"""
    
    from src.indicators import writeRequiredProperties
    
    # Your existing code pattern
    all_data = [...]  # Your OHLC data
    
    # This function works exactly like before
    all_data = writeRequiredProperties(all_data, stremData=True)
    
    # Now all_data has 'macd' and 'signal' properties
    for point in all_data:
        if point.get('macd') is not None:
            print(f"Point {point['i']}: MACD={point['macd']}, Signal={point['signal']}")

# ==========================================
# 9. INTEGRATION WITH CYCLES MODULE
# ==========================================

def integrate_with_cycles():
    """How to use with your cycles processing"""
    
    from src.indicators import cross, macd, signal
    from src.cycles import process  # Your cycle processing
    
    # In your cycle processing (replaces modules/cross import)
    def process_cycle(point, lastpoint, breach, sr, length_data, awal, currency):
        # Calculate cross using new indicators
        CROSS = cross(lastpoint, point)
        
        # Use in your existing cycle logic
        if CROSS:
            # Your existing cycle processing logic
            pass
        
        return {'C1': {}, 'C2': {}, 'C3': {}, 'C4': {}}

# ==========================================
# 10. PERFORMANCE TIPS
# ==========================================

def performance_tips():
    """Tips for optimal performance"""
    
    # 1. Reuse calculator instances (don't create new ones each time)
    macd_calc = MACDCalculator()  # Create once
    
    # 2. Use batch processing for historical data
    results = macd_calc.process_data_series(historical_data)
    
    # 3. Use convenience functions for quick calculations
    result = quick_macd_signal(data)  # Faster than individual calls
    
    # 4. Reset states only when necessary
    # reset_all_states()  # Only when switching instruments
    
    # 5. Validate data once, then trust it
    validate_data(data, min_length=26)
    # ... then process without validation

# ==========================================
# 11. ERROR HANDLING PATTERNS
# ==========================================

def error_handling_examples():
    """Common error handling patterns"""
    
    try:
        # Validate first
        validate_data(data, min_length=26)
        
        # Calculate indicators
        result = calculate_all_indicators(data)
        
        # Check for None values
        if result['macd'] is None:
            print("Insufficient data for MACD calculation")
            return
        
        # Process cross detection
        if len(data) >= 2:
            cross_result = cross_raw(data)
            if cross_result:
                print(f"Cross detected: {cross_result}")
        
    except ValueError as e:
        print(f"Data error: {e}")
    except Exception as e:
        print(f"Calculation error: {e}")

# ==========================================
# 12. EXAMPLE: COMPLETE TRADING SIGNAL DETECTION
# ==========================================

def complete_trading_example():
    """Complete example: Detect trading signals"""
    
    from src.indicators import (
        MACDCalculator, SignalCalculator, cross,
        calculate_all_indicators, reset_all_states
    )
    
    # Initialize
    reset_all_states()
    macd_calc = MACDCalculator()
    
    signals = []
    
    for i, point in enumerate(data):
        if i < 26:  # Need minimum data for MACD
            continue
            
        # Calculate all indicators
        current_data = data[:i+1]
        indicators = calculate_all_indicators(current_data)
        
        # Detect cross
        if i > 26:  # Need previous point for cross
            prev_data = data[:i]
            prev_indicators = calculate_all_indicators(prev_data)
            
            cross_result = cross(
                {'macd': prev_indicators['macd'], 'signal': prev_indicators['signal']},
                {'macd': indicators['macd'], 'signal': indicators['signal']}
            )
            
            if cross_result == 1:
                signals.append({'type': 'BUY', 'price': point['c'], 'index': i})
            elif cross_result == -1:
                signals.append({'type': 'SELL', 'price': point['c'], 'index': i})
    
    print("Trading signals detected:")
    for signal in signals:
        print(f"{signal['type']} at price {signal['price']} (index {signal['index']})")

# Run examples
if __name__ == "__main__":
    # Run the complete example
    complete_trading_example()










💡 Migration Path:
Step 1: Update imports
# Old
from modules.base_indicator import macd
# New  
from src.indicators import macd

Step 2: Use convenience functions (optional)
# Instead of individual calls
result = calculate_all_indicators(data)

Step 3: Add state management (recommended)
reset_all_states()  # When switching instruments










#######
🎯 Key Improvements:
1. Better Organization

__init__.py → Clean imports dan public API
base_indicator.py → Core indicators (MACD, EMA, SMA) dengan state management
secondary_indicators.py → MDL, MDH, PDL, PDH calculations
cross.py → Cross detection logic dengan state tracking

2. Advanced Calculators

MACDCalculator → OOP approach untuk MACD dengan state management
SignalCalculator → Multiple methods untuk signal calculation (EMA, SMA, WMA)

3. State Management

Global state tracking untuk EMA values dan cross detection
Reset functions untuk clearing state
Better error handling dan validation

4. Enhanced Features
MACDCalculator benefits:
# Object-oriented approach
calc = MACDCalculator(fast_period=12, slow_period=26)
result = calc.calculate_all(price)  # Returns all values at once

SignalCalculator benefits:
# Multiple calculation methods
signal_calc = SignalCalculator(period=9, method='ema')
signal_value = signal_calc.add_value(macd_value)


5. Backward Compatibility
Original functions masih tersedia dengan interface yang sama:
from indicators import macd, ema, cross, mdl, mdh
# Existing code tetap berfungsi

6. Usage Examples
Basic usage (sama seperti sebelumnya):
from indicators import macd, signal, cross
macd_val = macd(data)
cross_result = cross(prev_values, current_values)


Advanced usage (new features):
from indicators.calculators import MACDCalculator
calc = MACDCalculator()
for point in data:
    result = calc.calculate_all(point['c'])
    print(f"MACD: {result['macd']}, Signal: {result['signal']}")