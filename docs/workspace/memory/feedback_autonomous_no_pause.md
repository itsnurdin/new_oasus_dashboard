---
name: feedback-autonomous-no-pause
description: "During autonomous master-prompt / dynamic-workflow execution, do not pause to ask — proceed and decide"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 14d512ad-656d-45bd-aaf3-54b8c3fbfde5
---

During autonomous execution of a master prompt / dynamic workflow (e.g. the 100%-parity mission), do NOT stop and use AskUserQuestion for strategic or architecture forks. The user rejected such a pause and said "continue" — they want me to pick the most faithful, regression-safe path myself, execute it, and document the decision.

**Why:** the master prompt says "don't pause until 100% or a hard blocker" — the user interprets "hard blocker" narrowly (genuine inability to proceed), not "a fork with trade-offs." A fork I can resolve with a reasonable default is NOT a hard blocker.

**How to apply:** when an audit surfaces a strategic fork (e.g. F-020 MR-family gated by deferred MRCEnd_data; safe-subset vs pivot-to-R-A), pick the recommended/lowest-risk faithful option, proceed, and record the deferred decision in ECC — surface it as a note, not a blocking question. Relates to [[feedback-fix-rerun-dashboard]].
