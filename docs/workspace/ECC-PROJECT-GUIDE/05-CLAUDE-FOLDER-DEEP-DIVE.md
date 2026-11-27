# 05 — The .claude/ Folder Deep Dive

Everything that shapes Claude Code's behavior lives under a folder called `.claude/`. There are two of these folders, and understanding how they interact is the single most important mental model for anyone who wants to go past "just chat with Claude" and start engineering a reliable, reproducible coding environment.

This chapter walks through every file and folder you will see in a real ECC-enabled project, shows exactly what each one does, and ends with a decision tree for "where do I put this new thing?"

---

## The Two-Layer Model

Claude Code reads configuration from two locations and merges them on every session start:

```
Layer 1 (global, per-machine)
    ~/.claude/
        |
        |--- applies to EVERY project you open on this machine
        |--- your personal preferences, installed agents/skills/commands
        |--- sessions, memory, MCP credentials
        |
Layer 2 (local, per-project)
    <project>/.claude/
        |
        |--- applies ONLY when Claude is launched inside this project
        |--- team-shared rules, project-specific agents, hooks
        |--- checked into git, travels with the repo
```

### Merge Behavior

When both layers define the same kind of thing, the merge rules are:

| Item           | Merge rule                                                      |
| -------------- | --------------------------------------------------------------- |
| `settings.json` permissions | Union — project allows are added to global allows  |
| `settings.json` hooks       | Project hooks run in addition to global hooks       |
| Agents (`agents/`)          | Project overrides global if names collide           |
| Commands (`commands/`)      | Project overrides global if names collide           |
| Skills (`skills/`)          | Both are available; project loads first             |
| `CLAUDE.md`                 | Project file is appended after global file          |

The rule of thumb: **project wins on conflicts, global provides the baseline**. This means a teammate who has a bare ECC install still gets the project's custom behavior by just `cd`-ing into the repo.

---

## Global `~/.claude/` Structure (with ECC Installed)

Here is what a fully installed ECC setup looks like in your home directory:

```
~/.claude/
├── agents/                       # 30 subagent definitions
│   ├── planner.md
│   ├── code-reviewer.md
│   ├── tdd-guide.md
│   ├── security-reviewer.md
│   ├── architect.md
│   └── ... 25 more
│
├── skills/                       # 53 skills (subdirectory format)
│   ├── python-patterns/
│   │   └── SKILL.md
│   ├── database-migrations/
│   │   └── SKILL.md
│   ├── e2e-testing/
│   │   └── SKILL.md
│   └── ... 50 more subdirectories
│
├── commands/                     # 62 slash commands
│   ├── tdd.md
│   ├── plan.md
│   ├── e2e.md
│   ├── code-review.md
│   └── ... 58 more
│
├── rules/                        # 65 rule files
│   ├── common/                   # 9 universal rules
│   │   ├── coding-style.md
│   │   ├── testing.md
│   │   ├── security.md
│   │   └── ...
│   ├── typescript/               # language-specific
│   ├── python/
│   ├── golang/
│   ├── swift/
│   ├── php/
│   └── rust/
│
├── scripts/
│   └── hooks/                    # 30 hook scripts
│       ├── session-start.sh
│       ├── pre-bash-safety.sh
│       ├── post-write-format.sh
│       └── ...
│
├── mcp-configs/                  # MCP server templates
│   ├── filesystem.json
│   ├── github.json
│   └── postgres.json
│
├── settings.json                 # global permissions & hooks
├── CLAUDE.md                     # global personal instructions
│
└── projects/                     # session history per project
    └── -Users-nurdin-Downloads-everything-claude-code-main/
        ├── memory/
        │   └── MEMORY.md
        └── sessions/
            └── 2026-04-07-*.jsonl
```

The `projects/` subdirectory is the one piece you should never touch by hand. It is Claude Code's own bookkeeping: session transcripts, auto-memory, and token accounting. Everything else in `~/.claude/` is fair game for you to edit.

---

## Project `.claude/` Structure

This is the folder that lives **inside your repository** and gets committed to git. Here is a real example from the `k3s-install` project bundled with ECC:

```
k3s-install/
├── .claude/
│   ├── README.md                 # explains the folder to teammates
│   ├── settings.json             # team-shared (committed)
│   ├── settings.local.json       # personal overrides (gitignored)
│   │
│   ├── agents/
│   │   ├── planner.md            # k3s-aware planning agent
│   │   ├── k3s-reviewer.md       # reviews manifests, Helm charts
│   │   └── sre-agent.md          # on-call runbook agent
│   │
│   ├── commands/
│   │   ├── checkpoint.md         # save progress mid-session
│   │   ├── end-session.md        # write PROGRESS.md, summarize
│   │   ├── check-nodes.md        # run kubectl get nodes + triage
│   │   ├── backup-etcd.md        # safe etcd snapshot workflow
│   │   ├── restart-pods.md
│   │   ├── drain-node.md
│   │   └── apply-manifest.md
│   │
│   ├── hooks/
│   │   ├── pre-bash-safety.sh    # block destructive kubectl calls
│   │   └── post-write-validate.sh # run kubeval on YAML edits
│   │
│   └── skills/
│       ├── k3s-cluster-ops/
│       │   └── SKILL.md
│       ├── helm-chart-patterns/
│       │   └── SKILL.md
│       ├── etcd-recovery/
│       │   └── SKILL.md
│       └── node-troubleshooting/
│           └── SKILL.md
│
├── CLAUDE.md                     # project instructions (committed)
├── CLAUDE.local.md               # private notes (gitignored)
├── PROGRESS.md                   # session bridge
├── .mcp.json                     # MCP servers for this project
└── .gitignore
```

Note that `CLAUDE.md`, `PROGRESS.md`, and `.mcp.json` live at the **repo root**, not inside `.claude/`. Everything else related to Claude lives inside `.claude/`.

---

## `settings.json` Anatomy

This is the single most powerful file in the project `.claude/` folder. It controls permissions, wires hooks, and sets environment variables for every session in the project.

Here is a complete, realistic example from the k3s project:

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff:*)",
      "Bash(git log:*)",
      "Bash(git add:*)",
      "Bash(git commit:*)",
      "Bash(kubectl get:*)",
      "Bash(kubectl describe:*)",
      "Bash(kubectl logs:*)",
      "Bash(helm list:*)",
      "Bash(helm status:*)",
      "Read(//**)",
      "Write(.claude/**)",
      "Write(docs/**)",
      "Write(manifests/**)"
    ],
    "deny": [
      "Bash(rm -rf:*)",
      "Bash(kubectl delete namespace:*)",
      "Bash(kubectl delete pv:*)",
      "Bash(helm uninstall:*)",
      "Bash(etcdctl del:*)",
      "Bash(sudo:*)",
      "Write(/etc/**)",
      "Write(~/.ssh/**)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "bash .claude/hooks/pre-bash-safety.sh"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write",
        "hooks": [
          {
            "type": "command",
            "command": "bash .claude/hooks/post-write-validate.sh"
          }
        ]
      }
    ]
  },
  "env": {
    "KUBECONFIG": "${PROJECT_ROOT}/kubeconfig.yaml",
    "HELM_EXPERIMENTAL_OCI": "1",
    "ECC_PROJECT_NAME": "k3s-install"
  }
}
```

Breaking this down section by section:

### `permissions.allow`

An allowlist of tool invocations Claude is permitted to run **without prompting**. Each entry is a matcher: `Tool(pattern)`. The `:*` suffix means "any arguments". Without a match, Claude still asks for permission interactively (unless it matches `deny`).

### `permissions.deny`

A blocklist. Entries here are **refused** even if the user clicks "allow". This is how you enforce guardrails like "never `sudo`" or "never delete the production namespace".

### `hooks.PreToolUse`

A list of matcher-to-command pairs. When Claude is about to call a tool whose name matches (here: `Bash`), the listed commands run first. If any of them exits with code `2`, the tool call is blocked.

### `hooks.PostToolUse`

Same idea but runs **after** the tool succeeds. Used for auto-formatting, validation, linting, and logging.

### `env`

Environment variables injected into every Bash call Claude runs. Supports `${VAR}` expansion from the parent shell and the special `${PROJECT_ROOT}`.

---

## `settings.local.json` vs `settings.json`

The two files use identical schemas but serve different purposes:

| File                   | Committed? | Purpose                                         |
| ---------------------- | ---------- | ----------------------------------------------- |
| `settings.json`        | Yes        | Team rules, hooks that everyone needs           |
| `settings.local.json`  | No         | Your personal overrides and extra allows        |

Example `settings.local.json`:

```json
{
  "permissions": {
    "allow": [
      "Bash(kubectl exec:*)",
      "Bash(k9s:*)",
      "Read(~/personal-notes/**)"
    ]
  },
  "env": {
    "ECC_DEBUG": "1"
  }
}
```

When Claude starts, both files are loaded and merged. Local **wins** on conflicts for `env` (your personal preference), while permissions are always a **union** (you cannot use `settings.local.json` to override a `deny` in the shared file).

### Why Local Must Be Gitignored

1. It contains personal paths (`~/personal-notes`).
2. It may loosen restrictions that the team agreed on.
3. Committing it creates noisy merge conflicts.

Add this to your `.gitignore`:

```
.claude/settings.local.json
CLAUDE.local.md
```

---

## Skills: Two Formats

Skills are bundles of domain knowledge that Claude loads on demand. There are two valid formats:

### Format 1 — Flat File (used by ECC global install)

```
~/.claude/skills/
├── python-patterns.md
├── database-migrations.md
└── e2e-testing.md
```

Each file begins with YAML frontmatter:

```markdown
---
name: python-patterns
description: Pythonic idioms, PEP 8 standards, type hints, and best practices for building robust, efficient, and maintainable Python applications.
---

# Python Patterns
... body ...
```

### Format 2 — Subdirectory (used by project-local skills)

```
<project>/.claude/skills/
├── k3s-cluster-ops/
│   ├── SKILL.md
│   ├── scripts/
│   │   └── cluster-health.sh
│   └── references/
│       └── k3s-upgrade-matrix.md
├── helm-chart-patterns/
│   └── SKILL.md
└── etcd-recovery/
    ├── SKILL.md
    └── assets/
        └── restore-flow.png
```

The subdirectory format supports **attachments**: scripts Claude can run, reference docs it can read, images it can display. The flat format is lighter for simple text-only skills.

### When to Use Which

| Situation                                           | Format         |
| --------------------------------------------------- | -------------- |
| Pure text knowledge, no attachments                 | Flat file      |
| Includes executable scripts                         | Subdirectory   |
| Includes reference PDFs or images                   | Subdirectory   |
| Skill is self-contained and portable                | Subdirectory   |
| Quick personal note you do not want to share        | Flat file      |

### Frontmatter Format (Both)

```yaml
---
name: <unique-kebab-case-name>
description: <one sentence that tells Claude when to load this>
---
```

The `description` field is **load-bearing**. Claude uses it to decide when to activate the skill, so write it as a trigger phrase: "Use when the user asks about X" or "Patterns for doing Y".

---

## Agents: Format and Invocation

Agents are pre-configured personas Claude delegates to. Each agent is a single markdown file:

```markdown
---
name: k3s-reviewer
description: Reviews Kubernetes manifests and Helm charts for k3s-specific concerns. Use PROACTIVELY after any YAML edit.
tools: Read, Grep, Glob, Bash
model: sonnet
---

You are a k3s expert reviewer. When invoked, you:

1. Load the changed YAML files.
2. Check for deprecated API versions.
3. Verify resource requests and limits.
4. Flag any use of `hostNetwork: true` without justification.
5. Check for imagePullPolicy: Always in production.

Return a structured review with severity labels (CRITICAL / HIGH / MEDIUM / LOW).
```

### Frontmatter Fields

| Field         | Purpose                                                       |
| ------------- | ------------------------------------------------------------- |
| `name`        | Slug used to invoke the agent                                 |
| `description` | When Claude should auto-delegate to this agent                |
| `tools`       | Comma-separated list of tools the agent is allowed to use     |
| `model`       | `haiku` / `sonnet` / `opus` — controls cost and capability    |

### Auto-Select vs Explicit Invocation

- **Auto-select**: If the `description` says "Use PROACTIVELY when X", Claude will delegate on its own when X happens.
- **Explicit**: The user can type `@k3s-reviewer review these manifests` to force invocation.

### Model Choice and Cost

| Model  | Cost  | When to use                                     |
| ------ | ----- | ----------------------------------------------- |
| haiku  | 1x    | High-frequency, simple agents (linter, tagger)  |
| sonnet | ~5x   | Default — code review, planning, most work      |
| opus   | ~20x  | Architecture decisions, deep reasoning          |

Rule of thumb: start with `sonnet`, downgrade to `haiku` if the agent runs dozens of times per session, upgrade to `opus` only for one-shot deep analysis.

---

## Commands: Format and Discovery

Slash commands are shortcuts for user-triggered workflows. They look like this:

```markdown
---
description: Run a safe backup of etcd from the current k3s control plane
---

# /backup-etcd

## Purpose
Capture an etcd snapshot without disrupting the running cluster.

## Usage
```
/backup-etcd [snapshot-name]
```

## What Claude Will Do
1. Verify the cluster is healthy (`kubectl get nodes`).
2. SSH to the control plane node.
3. Run `k3s etcd-snapshot save --name <snapshot-name>`.
4. Copy the snapshot file to `./backups/`.
5. Update `backups/INDEX.md` with timestamp and size.

## Output
- Snapshot file at `./backups/<snapshot-name>-<timestamp>.db`
- Index entry in `./backups/INDEX.md`

## When to Use
- Before any upgrade
- Before risky manifest changes
- As part of the nightly cron
```

### How `/help` Finds Them

When you type `/` in Claude Code, the CLI scans:

1. `<project>/.claude/commands/*.md` (local)
2. `~/.claude/commands/*.md` (global)

It reads the `description` frontmatter from each and presents a picker. Local commands appear first. Names that collide: project wins.

---

## Hooks: Two-Part Setup

Hooks are how you force deterministic behavior into Claude's loop. They are the difference between "Claude usually formats code" and "Claude cannot save unformatted code, ever."

### Part 1 — The Script

Create an executable script under `.claude/hooks/`:

```bash
#!/usr/bin/env bash
# .claude/hooks/pre-bash-safety.sh
#
# Runs before every Bash tool call.
# Blocks destructive commands the deny list might have missed.

set -euo pipefail

# Claude passes the tool invocation as JSON on stdin
INPUT=$(cat)
CMD=$(echo "$INPUT" | jq -r '.tool_input.command // ""')

if echo "$CMD" | grep -qE '(rm -rf /|mkfs|dd if=|:\(\)\{)'; then
  echo "BLOCKED: forkbomb or filesystem-destroying pattern detected" >&2
  exit 2
fi

if echo "$CMD" | grep -qE 'kubectl delete (ns|namespace) prod'; then
  echo "BLOCKED: attempt to delete production namespace" >&2
  exit 2
fi

exit 0
```

Make it executable:

```bash
chmod +x .claude/hooks/pre-bash-safety.sh
```

### Part 2 — The Wiring

Reference the script from `.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          { "type": "command", "command": "bash .claude/hooks/pre-bash-safety.sh" }
        ]
      }
    ]
  }
}
```

Without both parts, the hook does nothing.

### Hook Lifecycle Types

| Type            | Fires when                                           |
| --------------- | ---------------------------------------------------- |
| `PreToolUse`    | Before a tool call (Bash, Write, Edit, etc.)         |
| `PostToolUse`   | After a tool call succeeds                           |
| `SessionStart`  | When a new Claude session begins                     |
| `SessionEnd`    | When a session is closed                             |
| `UserPromptSubmit` | Each time the user submits a prompt              |
| `Stop`          | When Claude's response turn ends                     |

### Exit Codes

| Code | Meaning                                                       |
| ---- | ------------------------------------------------------------- |
| 0    | Allow — tool call proceeds                                    |
| 2    | Block — tool call is cancelled, stderr shown to Claude        |
| any other | Warn — logged but does not block                         |

### Reading Claude's JSON Input

Every hook receives a JSON payload on stdin. Example for a PreToolUse Bash hook:

```json
{
  "session_id": "abc-123",
  "tool_name": "Bash",
  "tool_input": {
    "command": "kubectl get pods",
    "description": "List running pods"
  }
}
```

Use `jq` to extract fields safely:

```bash
CMD=$(jq -r '.tool_input.command' <<< "$INPUT")
DESC=$(jq -r '.tool_input.description // "no description"' <<< "$INPUT")
```

---

## MCP Configuration (`.mcp.json` at Root, Not in `.claude/`)

Model Context Protocol servers live in a file at the **repository root**, not inside `.claude/`:

```
<project>/
├── .claude/
└── .mcp.json          # here, at root
```

### Why at Root?

MCP servers are treated as project dependencies, similar to `package.json` or `pyproject.toml`. Putting them at the root makes them visible to tooling that is not Claude-aware.

### Server Format

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "./"]
    },
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "${GITHUB_TOKEN}"
      }
    }
  }
}
```

### Common MCPs

| MCP          | Purpose                                              |
| ------------ | ---------------------------------------------------- |
| `filesystem` | Give Claude scoped filesystem access                 |
| `github`     | PRs, issues, repo search                             |
| `postgres`   | Query a database safely                              |
| `context7`   | Pull up-to-date library documentation                |
| `exa`        | Web search                                           |

### Enabling Per-Project

`.mcp.json` is auto-loaded when Claude starts in the project. To disable an MCP temporarily, comment it out or use `settings.local.json` to override credentials.

---

## Decision Tree: What Goes Where?

```
                  I want Claude to do / know / enforce X
                               |
                               v
                      Is X a hard guardrail
                      (must always block)?
                               |
                 +-------------+-------------+
                 |                           |
                YES                          NO
                 |                           |
                 v                           v
        settings.json hook            Is X a reusable
                                      workflow I will
                                      run repeatedly?
                                             |
                               +-------------+-------------+
                               |                           |
                              YES                          NO
                               |                           |
                               v                           v
                      Should the user                 Is X deep
                      trigger it explicitly?          knowledge Claude
                               |                      should reference?
                 +-------------+-------------+                |
                 |                           |       +--------+--------+
                YES                          NO      |                 |
                 |                           |       YES               NO
                 v                           v        |                |
             commands/                   agents/      v                v
                                                 skills/          CLAUDE.md
```

### Quick Reference Table

| You want to...                                  | Put it in          |
| ----------------------------------------------- | ------------------ |
| Block dangerous commands automatically          | `settings.json` hook |
| Run a lint/format check after every save        | `settings.json` hook |
| Give Claude a persona for code review           | `agents/`          |
| Let users trigger a workflow with `/xyz`        | `commands/`        |
| Provide reference knowledge Claude loads on demand | `skills/`       |
| State project-wide preferences and conventions  | `CLAUDE.md`        |
| Personal, machine-specific notes                | `CLAUDE.local.md`  |
| Tool permissions the whole team agrees on       | `settings.json`    |
| Tool permissions just for you                   | `settings.local.json` |

---

## Summary

The `.claude/` folder is not magic. It is a stack of plain files that Claude Code reads at session start. Once you understand the two-layer model (global baseline, project override), the roles of `settings.json`, agents, commands, skills, and hooks become obvious:

- **`settings.json`** is the guardrail and wiring file.
- **`agents/`** are personas Claude delegates to.
- **`commands/`** are user-triggered workflows.
- **`skills/`** are on-demand knowledge packs.
- **`hooks/`** are deterministic scripts that fire on tool events.
- **`CLAUDE.md`** is the always-loaded instruction file.

The next chapter takes everything you learned here and turns it into hands-on exercises for building your first custom agent, skill, command, and hook from scratch.
