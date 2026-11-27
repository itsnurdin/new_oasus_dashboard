---
name: feedback-skill-discovery-informational-first
description: "When user asks \"is there a skill for X\", answer informationally first — don't jump to picking a target repo or executing"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 16be4d1b-bfe6-4e47-8527-f8e317e97853
  modified: 2026-08-18T17:32:50.955Z
---

When the user asks whether a skill/tool exists for some general capability (e.g. "adakah skill untuk scan repo"), give an informational survey (what exists, where, pros/cons) first. Do not immediately use AskUserQuestion to pick an execution target (which repo, which mode) unless the user has actually asked to run/install something.

**Why:** Corrected 2026-08-19 — asked "which repo do you want scanned" in response to "is there a skill for general repo scanning" and the user pushed back: "no, gw hanya perlu adakah skill atau semacamnya? untuk general dipakai scan, bukan hanya disini" (I just want to know if such a skill exists, for general use, not only here). The question was about tool discovery, not a request to execute.

**How to apply:** Distinguish "does X exist / what is X" questions (answer directly, survey options) from "do X now" requests (only then does picking a target/scope become a real fork worth asking about). In this OASUS workspace specifically, questions about skills/tooling (Claude Skills, Graft, review tools) have come up repeatedly as pure research — treat them as research until the user explicitly says to run/install/target something.
