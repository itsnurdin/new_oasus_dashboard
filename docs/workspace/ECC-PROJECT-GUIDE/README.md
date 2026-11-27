# ECC Project Guide — Complete Documentation

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> Last verified: 2026-11-12. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`,
> mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Generic ECC guide;
> the 12 numbered docs below are all in this folder. The sample-project paths under "Source" are those of the author's old machine.

> Everything you need to build, run, and maintain projects with Claude Code + ECC.
> Works for new projects and existing repos.
> Covers both ECC-installed machines and machines without ECC.

---

## Who This Guide Is For

- **Developers starting a new project** with Claude Code from scratch
- **Developers integrating ECC** into an existing repository
- **Teams** that want everyone to have the same Claude Code experience
- **Anyone** moving Claude Code work between machines

---

## Quick Path

| You want to... | Read this |
|---|---|
| Understand what ECC is and what it gives you | [01-FOUNDATIONS.md](01-FOUNDATIONS.md) |
| Install ECC on a fresh machine | [02-INSTALL.md](02-INSTALL.md) |
| Build a brand new project from zero | [03-NEW-PROJECT-WALKTHROUGH.md](03-NEW-PROJECT-WALKTHROUGH.md) |
| Add ECC capabilities to an existing repo | [04-EXISTING-REPO-INTEGRATION.md](04-EXISTING-REPO-INTEGRATION.md) |
| Understand the project `.claude/` folder | [05-CLAUDE-FOLDER-DEEP-DIVE.md](05-CLAUDE-FOLDER-DEEP-DIVE.md) |
| Learn the multi-session workflow | [06-SESSION-WORKFLOW.md](06-SESSION-WORKFLOW.md) |
| Add custom agents, skills, hooks | [07-CUSTOM-EXTENSIONS.md](07-CUSTOM-EXTENSIONS.md) |
| Make a project portable across machines/teams | [08-PORTABILITY-AND-TEAM.md](08-PORTABILITY-AND-TEAM.md) |
| Copy-paste templates | [09-TEMPLATES.md](09-TEMPLATES.md) |
| Use checklists for every phase | [10-CHECKLISTS.md](10-CHECKLISTS.md) |
| Solve a problem | [11-TROUBLESHOOTING.md](11-TROUBLESHOOTING.md) |
| Get session start prompts | [12-MASTER-PROMPTS.md](12-MASTER-PROMPTS.md) |

---

## The 5-Minute Quickstart

If you only have 5 minutes, do this:

```bash
# 1. Install ECC globally (one time)
cd /tmp && git clone https://github.com/affaan-m/everything-claude-code.git
cd everything-claude-code && npm install && ./install.sh --profile developer

# 2. Create or open a project
mkdir my-project && cd my-project
claude /init   # generates CLAUDE.md from your codebase

# 3. Add the session workflow files
mkdir docs
echo "# Project Progress Log" > docs/PROGRESS.md

# 4. Start working
claude
# In Claude chat, say:
# "Use the planner agent to plan the first phase of this project"
```

That's it. Read the rest for depth.

---

## Document Map

```
ECC-PROJECT-GUIDE/
├── README.md                        ← YOU ARE HERE (index)
│
├── 01-FOUNDATIONS.md                ← What ECC is, the 5 layers, philosophy
├── 02-INSTALL.md                    ← Install ECC, verify, troubleshoot
│
├── 03-NEW-PROJECT-WALKTHROUGH.md    ← Build a project from zero (full example)
├── 04-EXISTING-REPO-INTEGRATION.md  ← Add ECC to an existing codebase
│
├── 05-CLAUDE-FOLDER-DEEP-DIVE.md    ← Project .claude/ structure explained
├── 06-SESSION-WORKFLOW.md           ← Multi-session, PROGRESS.md, checkpoints
├── 07-CUSTOM-EXTENSIONS.md          ← Build your own agents/skills/hooks
├── 08-PORTABILITY-AND-TEAM.md       ← Cross-machine, team sharing, no-ECC
│
├── 09-TEMPLATES.md                  ← Copy-paste templates for all files
├── 10-CHECKLISTS.md                 ← Pre-flight, per-session, per-phase
├── 11-TROUBLESHOOTING.md            ← Common issues + fixes
└── 12-MASTER-PROMPTS.md             ← Universal session start prompts
```

---

## Reading Order Recommendations

### For someone who has never used Claude Code or ECC
```
01 → 02 → 03 → 06 → 09 → 10
```
Start with foundations, install ECC, build a sample project, learn the session
workflow, then use templates and checklists.

### For someone with an existing repo
```
01 → 02 → 04 → 05 → 06 → 09
```
Foundations, install, integrate into existing repo, understand the .claude/
folder, learn sessions, grab templates.

### For a team lead setting up shared workflows
```
01 → 05 → 07 → 08 → 09 → 10
```
Foundations, .claude/ deep dive, custom extensions, portability + team
practices, templates, checklists.

### For someone debugging or stuck
```
11 → 12 → relevant phase doc
```

---

## What This Guide Promises

After working through all 12 docs, you will be able to:

- ✓ Install ECC on any new machine in under 10 minutes
- ✓ Initialize a new project with Claude Code from zero
- ✓ Add Claude Code support to any existing repository
- ✓ Maintain context across many sessions without losing state
- ✓ Build your own custom agents, skills, and hooks
- ✓ Work on the same project from multiple machines
- ✓ Onboard a teammate with one `git clone`
- ✓ Recover from common failures
- ✓ Use Claude Code productively for projects of any size

---

## What This Guide Does NOT Cover

- Specific language tutorials (Python, Go, TypeScript, etc.) — those live in
  the language-specific rules under `~/.claude/rules/<language>/`
- ECC internals (skill manifest schema, plugin system) — see ECC repo docs
- Claude API or SDK — different product from Claude Code CLI
- Generic Kubernetes, Docker, or DevOps tutorials

---

## Conventions Used in This Guide

- `command` — type this in your shell
- `/command` — type this in Claude Code chat
- `agent-name` — invoke as: "Use the agent-name agent to..."
- `[bracketed]` — replace with your value
- `path/to/file` — relative to project root unless stated otherwise

---

## Source

This guide was distilled from real sessions building the k3s-install
homelab project. Every pattern has been tested in a production-style
workflow. The sample project that proves the patterns:

- `/Users/nurdin/Downloads/everything-claude-code-main/k3s-install/`
- `/Users/nurdin/Downloads/everything-claude-code-main/k3s-install-manual-no-ecc/`

---

*Read the doc you need. Skip what you don't. Come back when stuck.*
