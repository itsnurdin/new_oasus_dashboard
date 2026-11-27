---
name: feedback-heavy-tasks-sonnet-subagent
description: Heavy/long-running tasks should be delegated to dedicated sub-agents using the Sonnet model
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 14d512ad-656d-45bd-aaf3-54b8c3fbfde5
---

For heavy or long-running tasks (e.g. the OOM-prone monolith `process_message` full-run traces, big regens, broad analyses), delegate to a **dedicated sub-agent using model `sonnet`** (Agent tool `model: "sonnet"`, or Workflow agents with `model: 'sonnet'`) rather than running them inline.

**Why:** (1) user preference (2026-06-18, "untuk task berat dedicated sub-agent pakai sonnet"); (2) a fresh sub-agent runs in its own process with clean memory — this dodges the silent OOM that kills monolith full-run traces under the main session's accumulated memory pressure (see [[feedback_fix_rerun_dashboard]] env notes).

**How to apply:** reserve the main loop (Opus) for orchestration/synthesis; spawn Sonnet sub-agents for the heavy compute. Under ultracode, prefer Workflow with `model: 'sonnet'` on the heavy phases. Keep the conclusion in the parent; relay only what matters.
