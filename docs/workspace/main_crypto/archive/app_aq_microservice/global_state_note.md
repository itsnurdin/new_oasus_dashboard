# Global State Architecture - Proper Layer Separation

"""
┌─────────────────────────────────────────────────────────────┐
│                    CLIENT REQUESTS                         │
│              (HTTP JSON from Python clients)               │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────────────┐
│               API LAYER                                     │
│     app/api/v1/endpoints/global_state.py                   │
│                                                             │
│  • HTTP request validation                                  │
│  • Authentication & authorization                           │
│  • Request/response transformation                          │
│  • API documentation                                        │
│                                                             │
│  GET /global-state/{task_name}                             │
│  POST /global-state/reset                                  │
│  PUT /global-state/{task_name}                             │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────────────┐
│              SERVICE LAYER                                  │
│        app/core/services/global_state_service.py           │
│                                                             │
│  • Business logic validation                                │
│  • State transition rules                                   │
│  • Multi-task coordination                                  │
│  • Reset/continue decision logic                            │
│  • State corruption detection                               │
│                                                             │
│  async def reset_states(task_names, reason)                │
│  async def should_reset_state(trigger, data)               │
│  async def validate_state_update(task, updates)            │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────────────┐
│             PERSISTENCE LAYER                               │
│      app/state/managers/global_state_manager.py            │
│                                                             │
│  • Direct Redis operations                                  │
│  • Serialization/deserialization                           │
│  • Atomic operations & transactions                         │
│  • Connection management                                    │
│  • Low-level state storage                                  │
│                                                             │
│  async def set_state(key, value)                           │
│  async def get_state(key)                                  │
│  async def atomic_update(key, update_func)                 │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────────────┐
│                 REDIS STORAGE                               │
│                                                             │
│  MainSS:state → {AQcnt: {...}, cCycle: "Z1", ...}         │
│  ShadowSS-VA0:state → {AQcnt: {...}, cCycle: "Z0", ...}   │
│  ShadowSS-AQH:state → {AQcnt: {...}, cCycle: "Z3", ...}   │
└─────────────────────────────────────────────────────────────┘
"""

# Example implementation showing proper separation:

# 1. API LAYER - app/api/v1/endpoints/global_state.py
from fastapi import APIRouter, Depends, HTTPException
from ....core.services.global_state_service import GlobalStateService

@router.get("/{task_name}")
async def get_task_state(
    task_name: str,
    state_service: GlobalStateService = Depends()
):
    """HTTP endpoint - handles request/response only"""
    try:
        # Validate HTTP parameters
        if task_name not in ["MainSS", "ShadowSS-VA0", "ShadowSS-AQH"]:
            raise HTTPException(status_code=400, detail="Invalid task name")
        
        # Delegate to service layer
        state = await state_service.get_task_state(task_name)
        
        # Return HTTP response
        return {"task_name": task_name, "state": state}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# 2. SERVICE LAYER - app/core/services/global_state_service.py
from ..state.managers.global_state_manager import GlobalStateManager

class GlobalStateService:
    """Business logic layer - handles validation and coordination"""
    
    def __init__(self):
        self.state_manager = GlobalStateManager()
    
    async def get_task_state(self, task_name: str) -> Dict[str, Any]:
        """Get task state with business logic validation"""
        
        # Business validation
        if not await self.is_task_active(task_name):
            raise ValueError(f"Task {task_name} is not active")
        
        # Delegate to persistence layer
        state = await self.state_manager.get_state(f"{task_name}:state")
        
        # Business logic processing
        if state is None:
            # Initialize default state if missing
            state = self.create_default_state(task_name)
            await self.state_manager.set_state(f"{task_name}:state", state)
        
        return state
    
    async def reset_states(self, task_names: List[str], reason: str):
        """Reset states with business rules"""
        
        # Business validation
        if reason not in ["manual", "new_day", "timeout", "cycle_transition"]:
            raise ValueError(f"Invalid reset reason: {reason}")
        
        # Coordinate multi-task reset
        for task_name in task_names:
            default_state = self.create_default_state(task_name)
            await self.state_manager.atomic_update(
                f"{task_name}:state", 
                lambda _: default_state
            )
        
        # Log business event
        await self.state_manager.log_reset_event(task_names, reason)

# 3. PERSISTENCE LAYER - app/state/managers/global_state_manager.py
import redis.asyncio as redis
import json
import logging

class GlobalStateManager:
    """Low-level persistence - handles Redis operations only"""
    
    def __init__(self, redis_client: redis.Redis):
        self.redis = redis_client
        self.logger = logging.getLogger(__name__)
    
    async def get_state(self, key: str) -> Optional[Dict[str, Any]]:
        """Get state from Redis with deserialization"""
        try:
            raw_data = await self.redis.get(key)
            if raw_data is None:
                return None
            
            # Deserialize
            return json.loads(raw_data)
            
        except Exception as e:
            self.logger.error(f"Failed to get state {key}: {e}")
            raise
    
    async def set_state(self, key: str, value: Dict[str, Any]) -> bool:
        """Set state in Redis with serialization"""
        try:
            # Serialize
            serialized_data = json.dumps(value, default=str)
            
            # Store with TTL
            await self.redis.setex(key, 3600, serialized_data)  # 1 hour TTL
            return True
            
        except Exception as e:
            self.logger.error(f"Failed to set state {key}: {e}")
            raise
    
    async def atomic_update(self, key: str, update_func: Callable) -> Dict[str, Any]:
        """Atomic state update using Redis transactions"""
        async with self.redis.pipeline(transaction=True) as pipe:
            try:
                # Watch key for changes
                await pipe.watch(key)
                
                # Get current value
                current_value = await self.get_state(key)
                
                # Apply update function
                new_value = update_func(current_value)
                
                # Start transaction
                pipe.multi()
                
                # Set new value
                serialized = json.dumps(new_value, default=str)
                await pipe.setex(key, 3600, serialized)
                
                # Execute transaction
                await pipe.execute()
                
                return new_value
                
            except redis.WatchError:
                # Retry logic could be implemented here
                raise ValueError("State was modified during update")





The three layers serve different purposes:
1. API Layer (app/api/v1/endpoints/global_state.py)

Responsibility: HTTP interface only
Handles: Request validation, authentication, response formatting
Calls: Service layer

2. Service Layer (app/core/services/global_state_service.py)

Responsibility: Business logic and coordination
Handles: State validation, reset rules, multi-task coordination
Calls: Persistence layer

3. Persistence Layer (app/state/managers/global_state_manager.py)

Responsibility: Data storage and retrieval
Handles: Redis operations, serialization, atomic updates
Calls: Redis directly





############


1. app/api/v1/endpoints/global_state.py

Role: REST API endpoints
Function: HTTP interface for external clients
Examples: GET /global-state/MainSS, POST /global-state/reset

2. app/core/services/global_state_service.py

Role: Business logic service
Function: Core state management operations, validation, persistence
Examples: reset_states(), update_task_state(), validate_state_update()

3. app/state/managers/global_state_manager.py

Role: Low-level state persistence
Function: Direct Redis operations, serialization, atomic operations
Examples: redis.set(), redis.get(), serialize_state()