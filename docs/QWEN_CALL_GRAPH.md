# Qwen Call Graph

This document maps all execution paths in the codebase that call Qwen, showing the entry points, routing logic, and execution targets.

```mermaid
graph TD
    %% Entry Points / Features
    subgraph Feature Layer
        Resume[Resume Analysis Service]
        Assessment[Assessment Engine]
        Interview[Interview / Other Features]
    end

    %% Routing / Orchestration
    subgraph AI Gateway Integration Layer
        Gateway[AI Gateway]
        GatewaySync[AI Gateway - Sync]
    end

    %% Providers
    subgraph Provider Layer
        Qwen[Qwen Provider]
        Gemini[Gemini Provider]
    end

    %% Old Path (Direct Link from service)
    Resume -->|Old Direct Call| Qwen
    
    %% New Standardized Flow
    Resume -->|generate_learning_plan_batch| GatewaySync
    Assessment --> Gateway
    Interview --> Gateway

    %% Gateway Routing
    Gateway -->|AI_PROVIDER=qwen| Qwen
    Gateway -->|AI_PROVIDER=gemini / Fallback| Gemini
    GatewaySync -->|AI_PROVIDER=qwen| Qwen
    GatewaySync -->|AI_PROVIDER=gemini / Fallback| Gemini
```

### 1. Existing Call Locations
Before optimization, Qwen was accessed via two distinct pathways:

1. **Direct Service Call (Duplicate Path):**
   * **Location:** `backend/app/services/resume/gemini_service.py` -> `generate_learning_plan_batch(skills)`
   * **Mechanism:** Imports `qwen_provider` directly, checks `_qwen.is_available()`, and executes `_qwen.generate_learning_plan(skills)`.
   * **Risk/Issue:** Bypasses the central `AIGateway`. If Qwen times out or fails here, the code falls back to `ai_gateway.generate_content_sync(...)`. If `AI_PROVIDER` is set to `qwen`, `AIGateway` will call Qwen **a second time**, leading to a double-timeout (up to 240 seconds of waiting).

2. **Standard Gateway Calls:**
   * **Async path:** `backend/app/services/ai_gateway.py` -> `generate_content(...)`
   * **Sync path:** `backend/app/services/ai_gateway.py` -> `generate_content_sync(...)`
   * **Mechanism:** Routes requests to `qwen_provider.generate_text(...)` when `AI_PROVIDER=qwen`.

### 2. Desired Flow (Target Architecture)
All features must invoke the central `AI Gateway` which coordinates provider routing:

```
Feature File (e.g. gemini_service.py)
      │
      ▼
  AI Gateway
      │
      ├──────► Qwen (Attempt 1, if AI_PROVIDER=qwen)
      │          │
      │          ▼ (If Qwen fails/timeout)
      └──────► Gemini Fallback (Attempt 2, maximum)
```

No service file may import or directly invoke `qwen_provider`.
