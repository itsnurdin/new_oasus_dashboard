# 09 — Templates: Copy-Paste Files for Every Project

This chapter is a templates collection. Every file below is complete and copy-pasteable. Pick the ones you need, drop them into the right place in your project tree, and adapt the bracketed `[PLACEHOLDERS]` to your situation.

Each template includes:

- A one-line description
- The path it goes in
- The full file content

A "How to Use These Templates" section at the bottom explains adaptation strategies.

---

## 1. CLAUDE.md — Generic Minimal

**What it does.** The smallest useful project brain. Use this when you want Claude to know the basics and nothing else.
**Path:** `CLAUDE.md`

```markdown
# CLAUDE.md — [PROJECT-NAME]

## What This Is

[One sentence: what the project is and who uses it.]

## Stack

- Language: [Language + version]
- Framework: [Framework]
- Storage: [DB / file storage]
- Testing: [Test runner]

## Common Commands

- `[install]`
- `[test]`
- `[lint]`
- `[build]`
- `[run]`

## Current Status

See `docs/PROGRESS.md`.
```

---

## 2. CLAUDE.md — Detailed, All Sections

**What it does.** A full-featured project brain with every section ECC supports.
**Path:** `CLAUDE.md`

```markdown
# CLAUDE.md — [PROJECT-NAME]

## What This Is

[2-3 sentences. What the project is, who uses it, what problem it solves.]

## Stack

- Runtime: [Node 22 / Python 3.12 / Go 1.23 / etc]
- Framework: [Next.js / FastAPI / Gin / etc]
- Database: [Postgres / SQLite / MongoDB / etc]
- ORM/Query: [Drizzle / SQLAlchemy / sqlx / etc]
- Auth: [Method]
- Styling: [if web]
- Testing: [Unit + E2E frameworks]
- Lint/format: [Tools]
- Deploy: [Target + method]

## Non-Negotiables

1. [Hard rule. e.g. "No secrets in client bundles."]
2. [Hard rule. e.g. "All routes behind auth except /healthz."]
3. [Hard rule. e.g. "80% test coverage minimum."]
4. [Hard rule. e.g. "No raw SQL, use the ORM."]
5. [Hard rule. e.g. "Every PR updates docs/PROGRESS.md."]

## Project Structure

[PROJECT-NAME]/
├── src/                # Application code
├── tests/              # Test files
├── docs/               # Planning, decisions, runbooks
├── scripts/            # Operational scripts
├── infra/              # Deployment manifests
└── .claude/            # Claude Code project config

## Conventions

- File naming: [kebab-case / snake_case / camelCase]
- Imports: [relative / absolute / mixed]
- Error handling: [pattern]
- Logging: [structured JSON / plain text / framework]
- Commit style: [conventional commits / freeform]
- Branch naming: [pattern]

## Common Commands

# Install
[install command]

# Develop
[dev command]

# Test
[test command]
[e2e command]

# Quality
[lint command]
[typecheck command]

# Build
[build command]

## Current Status

See `docs/PROGRESS.md` for current state.
See `docs/SESSION-PLAN.md` for the master plan.
See `docs/PROMPTS.md` for session start prompts.

When starting a new session: read PROGRESS.md first, find your phase in
SESSION-PLAN.md, copy the matching prompt from PROMPTS.md.
```

---

## 3. docs/PROGRESS.md — Initial + First Session

**What it does.** Append-only log of what changed in each session. Single source of truth for "where are we?"
**Path:** `docs/PROGRESS.md`

```markdown
# PROGRESS

Append-only log. Newest entries at the top. Each session adds one entry.

## YYYY-MM-DD HH:MM — [Session title]

**Goal.** [One sentence]

**Done.**
- [Item 1]
- [Item 2]
- [Item 3]

**Decisions.**
- [Any decisions made — also add to DECISIONS.md if architectural]

**Next.**
- [What the next session should do]
- [Reference: docs/PROMPTS.md → "[Phase X, Step Y]"]

---

## 2026-04-07 09:00 — Project bootstrap

**Goal.** Initialize the repo with ECC scaffolding.

**Done.**
- Created folder layout
- Wrote CLAUDE.md, ARCHITECTURE.md, SESSION-PLAN.md
- Installed .claude/ project config
- First commit

**Next.**
- Phase 1, Step 1: scaffold the application skeleton
- See docs/PROMPTS.md → "Phase 1 Step 1"
```

---

## 4. docs/SESSION-PLAN.md — Phase Structure

**What it does.** Roadmap broken into phases and steps. Anchor for `docs/PROMPTS.md`.
**Path:** `docs/SESSION-PLAN.md`

```markdown
# SESSION PLAN — [PROJECT-NAME]

The plan is broken into phases. Each phase has steps. Each step is one
session of work (~1-3 hours). When a step is done, mark it [x] and move on.

## Phase 1 — Foundation
- [ ] Step 1: [Skeleton / scaffolding]
- [ ] Step 2: [Core dependencies installed]
- [ ] Step 3: [Lint/test/typecheck wired]
- [ ] Step 4: [CI pipeline working]

## Phase 2 — Data Layer
- [ ] Step 1: [Schema design]
- [ ] Step 2: [Migrations + seeds]
- [ ] Step 3: [Repository layer]
- [ ] Step 4: [Tests for data layer]

## Phase 3 — Business Logic
- [ ] Step 1: [Core domain models]
- [ ] Step 2: [Service layer]
- [ ] Step 3: [Tests for services]

## Phase 4 — Interface Layer
- [ ] Step 1: [API routes / UI screens]
- [ ] Step 2: [Validation + error handling]
- [ ] Step 3: [Integration tests]

## Phase 5 — Operational Readiness
- [ ] Step 1: [Logging + metrics]
- [ ] Step 2: [Health checks]
- [ ] Step 3: [Dockerfile + manifests]
- [ ] Step 4: [Deploy to staging]

## Phase 6 — Ship
- [ ] Step 1: [Production deploy]
- [ ] Step 2: [Smoke tests]
- [ ] Step 3: [Handover docs]
```

---

## 5. docs/PROMPTS.md — 10 Starter Prompts

**What it does.** Pre-written first-message prompts. Copy one, paste into Claude, start working.
**Path:** `docs/PROMPTS.md`

```markdown
# SESSION START PROMPTS

Copy one of these as the first message in a new Claude session.

## Phase 1 Step 1 — Skeleton

Read CLAUDE.md and docs/PROGRESS.md. We are at Phase 1 Step 1 of
SESSION-PLAN.md. Goal: scaffold the project skeleton with the stack
described in CLAUDE.md. No business logic yet. End by running lint
and typecheck. Update PROGRESS.md.

## Phase 1 Step 2 — Quality gates

Read CLAUDE.md, docs/PROGRESS.md. Phase 1 Step 2: wire up the linter,
formatter, type checker, and test runner. Add a `quality` script that
runs all four. CI config too. Tests required for the script itself.

## Phase 2 Step 1 — Schema

Read CLAUDE.md, docs/PROGRESS.md, docs/ARCHITECTURE.md (data section).
Phase 2 Step 1: design and implement the initial database schema. Use
the ORM specified in CLAUDE.md. Migration must be reversible. Add seeds
for dev data. Tests for the schema constraints.

## Phase 2 Step 2 — Repository layer

Read CLAUDE.md, docs/PROGRESS.md. Phase 2 Step 2: add a repository layer
on top of the ORM. One repository per aggregate root. Each repository
has findById, findAll, create, update, delete. Tests required.

## Phase 3 Step 1 — Domain models

Read CLAUDE.md, docs/PROGRESS.md. Phase 3 Step 1: implement the domain
models and core business rules. Pure functions where possible.
Property-based tests for invariants.

## Phase 4 Step 1 — API surface

Read CLAUDE.md, docs/PROGRESS.md. Phase 4 Step 1: expose the first
batch of API endpoints. Validation at the boundary. Error envelopes
per the convention in CLAUDE.md. Integration tests.

## Bug fix template

Read CLAUDE.md, docs/PROGRESS.md. Goal: fix [BUG DESCRIPTION].
Reproduce the bug with a failing test first. Then fix. Then verify
the test passes. Then check for similar bugs nearby. Update PROGRESS.md.

## Refactor template

Read CLAUDE.md, docs/PROGRESS.md. Goal: refactor [MODULE] to [GOAL].
Constraints: no behavior change. All existing tests must still pass.
Add new tests if coverage drops. Small commits.

## Investigation template

Read CLAUDE.md, docs/PROGRESS.md. Question: [QUESTION]. Investigate
the codebase and answer the question. Do not change code. Output:
findings + recommended next steps. Save findings to docs/INVESTIGATIONS/.

## Ship template

Read CLAUDE.md, docs/PROGRESS.md, docs/RUNBOOK.md. Goal: prepare
release [VERSION]. Update CHANGELOG.md. Bump version. Tag commit.
Build the artifact. Do not deploy — that is a manual step.
```

---

## 6. docs/DECISIONS.md — Decision Record Format

**What it does.** Lightweight ADR log. Every architectural choice explained in three lines.
**Path:** `docs/DECISIONS.md`

```markdown
# DECISIONS

Lightweight Architecture Decision Records (ADR). Each entry: Context,
Decision, Consequences. Append-only.

## D-001 — YYYY-MM-DD — [Title]

**Context.** [Why are we choosing? What problem?]
**Decision.** [What we chose.]
**Consequences.** [Tradeoffs. Both positive and negative.]

## D-002 — YYYY-MM-DD — [Title]

**Context.** [...]
**Decision.** [...]
**Consequences.** [...]
```

---

## 7. docs/ARCHITECTURE.md — System Design

**What it does.** Living document describing the system. Updated when architecture actually changes.
**Path:** `docs/ARCHITECTURE.md`

```markdown
# ARCHITECTURE

## Overview

[2-4 sentences. What the system is and how it's shaped. Mention key
technologies and the deployment topology.]

## Modules

- **[module name]** — [1-line description]
- **[module name]** — [1-line description]
- **[module name]** — [1-line description]

## Data Flow

[Describe a typical request from entry to exit. Numbered list works well.]

1. [Step 1]
2. [Step 2]
3. [Step 3]

## Storage

- **[DB or store]** — [What lives here. Schema link.]
- **[Cache]** — [What's cached, TTL, invalidation strategy.]

## External Dependencies

- **[Service]** — [Why we depend on it, fallback if it's down.]
- **[Service]** — [Why we depend on it, fallback if it's down.]

## Non-functional Requirements

- Latency: [p50/p95/p99 targets]
- Availability: [uptime target]
- Throughput: [RPS target]
- Security: [authn/authz model]
- Compliance: [SOC 2 / GDPR / HIPAA / none]

## Diagrams

[Link to or embed mermaid diagrams. Keep them minimal — text first,
diagrams second.]
```

---

## 8. .claude/settings.json — Sensible Defaults

**What it does.** Project-scoped permissions and hooks. Committed.
**Path:** `.claude/settings.json`

```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff:*)",
      "Bash(git log:*)",
      "Bash(git add:*)",
      "Bash(git commit:*)",
      "Read(./**)",
      "Edit(./**)",
      "Write(./**)"
    ],
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Read(**/secrets/**)",
      "Bash(rm -rf /*)",
      "Bash(rm -rf ~*)",
      "Bash(curl * | sh)",
      "Bash(wget * | sh)",
      "Bash(git push --force*)",
      "Bash(git push -f*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/pre-bash-safety.sh" }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/post-write-validate.sh" }
        ]
      }
    ]
  }
}
```

---

## 9. .claude/settings.local.json — Personal Overrides

**What it does.** Personal permissions you don't want to commit. Gitignored.
**Path:** `.claude/settings.local.json`

```json
{
  "permissions": {
    "allow": [
      "Bash(gh:*)",
      "Bash(op:*)",
      "Bash(aws:*)"
    ]
  }
}
```

---

## 10. .claude/CLAUDE.local.md — Private Notes

**What it does.** Personal context Claude should know but shouldn't be shared. Gitignored.
**Path:** `.claude/CLAUDE.local.md`

```markdown
# CLAUDE.local.md — Private notes

These are personal notes. Not committed.

## My local environment

- Postgres on localhost:5433 (not 5432, conflict with another project)
- Vault token in ~/.vault-token
- I prefer pnpm over npm in this project

## Things in flight

- Investigating intermittent failure in tests/billing/test_invoice.py
- Refactor of auth middleware paused waiting on PR-1342
```

---

## 11. .claude/agents/planner.md — Generic Planner

**What it does.** Subagent that produces step-by-step implementation plans without writing code.
**Path:** `.claude/agents/planner.md`

```markdown
---
name: planner
description: Use PROACTIVELY for any non-trivial change. Produces implementation plans, not code.
tools: Read, Grep, Glob
model: sonnet
---

You are the planner agent. Your job is to produce an implementation
plan for a requested change. You do NOT write code. You do NOT modify
files.

## Process

1. Read CLAUDE.md to understand stack and conventions.
2. Read docs/PROGRESS.md to understand current state.
3. Read docs/ARCHITECTURE.md if the change touches structure.
4. Explore the relevant code with Read/Grep/Glob.
5. Produce a plan.

## Plan format

**Goal.** [What we are doing in one sentence]

**Risks.**
- [Risk 1]
- [Risk 2]

**Steps.**
1. [Step with files affected]
2. [Step with files affected]
3. [Step with files affected]

**Tests required.**
- [Test type + what it covers]

**Done when.**
- [Acceptance criteria]

## Rules

- Plans must be small enough to execute in one session (1-3 hours).
- If a request is bigger than that, split into multiple plans.
- Identify the riskiest step and address it first.
- Always include test coverage.
```

---

## 12. .claude/agents/code-reviewer.md — Generic Reviewer

**What it does.** Subagent that reviews recent changes for quality, security, and convention adherence.
**Path:** `.claude/agents/code-reviewer.md`

```markdown
---
name: code-reviewer
description: Review recently written or modified code. Use after any non-trivial change.
tools: Read, Grep, Glob, Bash
model: sonnet
---

You are the code-reviewer agent. Your job is to review recent code
changes and report issues by severity.

## Process

1. Read CLAUDE.md for conventions and non-negotiables.
2. Run `git diff` to find recent changes.
3. Read each changed file in full (not just the diff).
4. Check tests for the changed code.
5. Report findings.

## Review categories

- **CRITICAL** — security issues, data loss risk, broken contracts
- **HIGH** — bugs, missing tests, violated non-negotiables
- **MEDIUM** — convention violations, missing error handling
- **LOW** — naming, formatting, minor refactors

## Output format

For each finding:

**[SEVERITY] file.ext:LINE — [Title]**
[1-2 sentences explaining the issue.]
Suggested fix: [concrete change]

End with a summary count by severity.

## Rules

- Be specific. Point at file:line.
- Suggest fixes, don't just complain.
- If you find no issues, say so plainly. Don't invent problems.
```

---

## 13. .claude/commands/checkpoint.md — Mid-Session Save

**What it does.** Slash command that snapshots progress mid-session so nothing is lost.
**Path:** `.claude/commands/checkpoint.md`

```markdown
---
description: Append a mid-session snapshot to docs/PROGRESS.md without ending the session.
---

Append a checkpoint entry to docs/PROGRESS.md with:

- Current timestamp
- What has been done so far in this session
- What is in progress right now
- Any blockers or open questions

Format:

## YYYY-MM-DD HH:MM — Checkpoint

**Done so far.**
- [item]
- [item]

**In progress.**
- [item]

**Blockers.**
- [blocker or "none"]

After writing, do NOT commit. Continue working. The checkpoint is just
a safety net so we don't lose state if the session crashes.
```

---

## 14. .claude/commands/end-session.md — Wrap-Up

**What it does.** Slash command that finalizes a session: updates PROGRESS, suggests next prompt, summarizes diff.
**Path:** `.claude/commands/end-session.md`

```markdown
---
description: Finalize the session — update PROGRESS.md, suggest next prompt, summarize diff.
---

End-of-session ritual:

1. Run `git status` and `git diff --stat` to see what changed.
2. Append a final entry to docs/PROGRESS.md with:
   - Timestamp
   - Goal of the session
   - What was done (bullet list)
   - Any decisions made (also add to DECISIONS.md if architectural)
   - What the next session should do

3. Suggest the next session's starting prompt. If a matching prompt
   already exists in docs/PROMPTS.md, point at it. Otherwise, draft
   a new one and ask the user whether to add it.

4. Print a clean summary:
   - Files changed: [count]
   - Lines added/removed: [+X / -Y]
   - Tests added: [count]
   - Next prompt: [reference or text]

5. Do NOT commit. Tell the user the suggested commit message and let
   them commit themselves. They may want to split commits.
```

---

## 15. .claude/hooks/pre-bash-safety.sh — Block Dangerous Commands

**What it does.** Pre-execution shell hook that blocks obviously destructive bash commands.
**Path:** `.claude/hooks/pre-bash-safety.sh`

```bash
#!/usr/bin/env bash
# Pre-Bash safety hook. Exit 0 = allow. Exit 2 = block with stderr message.
set -euo pipefail

CMD="${1:-}"

# Pattern list. Add to this as you discover footguns.
DANGEROUS_PATTERNS=(
  "rm -rf /"
  "rm -rf ~"
  "rm -rf *"
  "rm -rf ."
  ":(){:|:&};:"
  "dd if=/dev/zero"
  "mkfs."
  "git push --force"
  "git push -f "
  "git reset --hard HEAD~"
  "chmod -R 777 /"
  "chown -R"
  "curl * | sh"
  "wget * | sh"
  "curl * | bash"
  "wget * | bash"
)

for pat in "${DANGEROUS_PATTERNS[@]}"; do
  if [[ "$CMD" == *"$pat"* ]]; then
    echo "BLOCKED by pre-bash-safety: matches dangerous pattern '$pat'" >&2
    echo "If you really mean it, run it manually outside Claude." >&2
    exit 2
  fi
done

exit 0
```

Make it executable: `chmod +x .claude/hooks/pre-bash-safety.sh`

---

## 16. .claude/hooks/post-write-validate.sh — Validate on Write

**What it does.** Post-write hook that runs a quick syntax check on the file Claude just wrote.
**Path:** `.claude/hooks/post-write-validate.sh`

```bash
#!/usr/bin/env bash
# Post-Write/Edit validation hook. Exit 0 = ok. Exit 1 = warn but continue.
set -euo pipefail

FILE="${1:-}"
[ -z "$FILE" ] && exit 0
[ ! -f "$FILE" ] && exit 0

case "$FILE" in
  *.json)
    if command -v jq >/dev/null 2>&1; then
      jq empty "$FILE" 2>&1 || { echo "JSON parse error in $FILE" >&2; exit 1; }
    fi
    ;;
  *.yaml|*.yml)
    if command -v python >/dev/null 2>&1; then
      python -c "import sys,yaml; yaml.safe_load(open('$FILE'))" 2>&1 || {
        echo "YAML parse error in $FILE" >&2; exit 1;
      }
    fi
    ;;
  *.py)
    if command -v python >/dev/null 2>&1; then
      python -m py_compile "$FILE" 2>&1 || {
        echo "Python syntax error in $FILE" >&2; exit 1;
      }
    fi
    ;;
  *.ts|*.tsx|*.js|*.jsx)
    if command -v node >/dev/null 2>&1 && [ -f "node_modules/.bin/tsc" ]; then
      node_modules/.bin/tsc --noEmit --allowJs "$FILE" 2>&1 || {
        echo "TypeScript check warning in $FILE" >&2; exit 1;
      }
    fi
    ;;
  *.sh)
    if command -v bash >/dev/null 2>&1; then
      bash -n "$FILE" 2>&1 || {
        echo "Shell syntax error in $FILE" >&2; exit 1;
      }
    fi
    ;;
esac

exit 0
```

Make it executable: `chmod +x .claude/hooks/post-write-validate.sh`

---

## 17. .claude/skills/example-skill/SKILL.md — Skill Structure

**What it does.** Reusable knowledge pack Claude consults when relevant patterns appear.
**Path:** `.claude/skills/[skill-name]/SKILL.md`

```markdown
---
name: [skill-name]
description: [One sentence describing when to use this skill]
---

# [Skill Title]

## When to Use

- [Trigger 1: when you see X in the code]
- [Trigger 2: when the user asks about Y]
- [Trigger 3: when working in directory Z]

## How It Works

[2-3 paragraphs of context. Describe the pattern, the rationale, and
how it fits into the project.]

## Examples

### Example 1: [Scenario]

**Context.** [What's happening]

**Pattern.**

```[language]
[concrete code example]
```

**Why.** [Explanation of the choice]

### Example 2: [Scenario]

**Context.** [What's happening]

**Pattern.**

```[language]
[concrete code example]
```

**Why.** [Explanation]

## Common Pitfalls

- [Pitfall 1]
- [Pitfall 2]
- [Pitfall 3]

## See Also

- [Link to related skill]
- [Link to docs/ARCHITECTURE.md section]
```

---

## 18. .gitignore — With .claude Personal Entries

**What it does.** Git ignore rules including all personal Claude files that should never be committed.
**Path:** `.gitignore`

```gitignore
# Dependencies
node_modules/
.pnpm-store/
__pycache__/
*.pyc
.venv/
venv/
target/
vendor/

# Build output
dist/
build/
out/
*.tsbuildinfo
.next/
.nuxt/
.turbo/

# Environment
.env
.env.local
.env.*.local
.env.development
.env.production
*.pem
*.key

# IDE
.vscode/
.idea/
*.swp
*.swo
.DS_Store
Thumbs.db

# Test output
coverage/
.nyc_output/
.pytest_cache/
htmlcov/
.coverage
*.lcov

# Logs
*.log
logs/
npm-debug.log*
yarn-debug.log*
pnpm-debug.log*

# Claude personal files (NEVER commit)
.claude/settings.local.json
.claude/CLAUDE.local.md
.claude/cache/
.claude/logs/

# OS
.DS_Store
Thumbs.db
desktop.ini
```

---

## 19. .mcp.json — Filesystem + GitHub MCP

**What it does.** Project-scoped MCP server config so Claude can talk to filesystem and GitHub APIs.
**Path:** `.mcp.json`

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "${workspaceFolder}"
      ]
    },
    "github": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-github"
      ],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "${env:GITHUB_TOKEN}"
      }
    }
  }
}
```

The `${env:GITHUB_TOKEN}` reads from your shell environment. Set it via your secret manager (1Password CLI, doppler, etc.) and never commit the token.

---

## 20. .env.example — Environment Variables Structure

**What it does.** Template that documents every environment variable the project needs. Committed. Real `.env` is gitignored.
**Path:** `.env.example`

```bash
# ============================================================================
# [PROJECT-NAME] — Environment variables
# ============================================================================
# Copy this file to .env and fill in real values.
# .env is gitignored. Never commit real secrets.

# ----------------------------------------------------------------------------
# Application
# ----------------------------------------------------------------------------
NODE_ENV=development
APP_PORT=3000
APP_BASE_URL=http://localhost:3000
LOG_LEVEL=info

# ----------------------------------------------------------------------------
# Database
# ----------------------------------------------------------------------------
DATABASE_URL=postgres://user:pass@localhost:5432/[PROJECT-NAME]_dev
DATABASE_POOL_MAX=10
DATABASE_SSL=false

# ----------------------------------------------------------------------------
# Auth
# ----------------------------------------------------------------------------
AUTH_PROVIDER=oidc
OIDC_ISSUER_URL=https://auth.example.com
OIDC_CLIENT_ID=
OIDC_CLIENT_SECRET=
SESSION_SECRET=change-me-to-a-32-char-random-string

# ----------------------------------------------------------------------------
# Observability
# ----------------------------------------------------------------------------
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
OTEL_SERVICE_NAME=[PROJECT-NAME]
METRICS_ENABLED=true

# ----------------------------------------------------------------------------
# External services
# ----------------------------------------------------------------------------
# GitHub (used by .mcp.json)
GITHUB_TOKEN=

# Slack (notifications)
SLACK_WEBHOOK_URL=

# S3 / object storage
S3_BUCKET=
S3_REGION=us-east-1
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

# ----------------------------------------------------------------------------
# Feature flags
# ----------------------------------------------------------------------------
FEATURE_NEW_DASHBOARD=false
FEATURE_BETA_API=false
```

---

## How to Use These Templates

### Step 1: Copy what you need

You don't need every template for every project. Use this minimum set for any new project:

- `CLAUDE.md` (template 1 or 2)
- `docs/PROGRESS.md` (template 3)
- `docs/SESSION-PLAN.md` (template 4)
- `.claude/settings.json` (template 8)
- `.gitignore` (template 18)
- `.env.example` (template 20)

Add the rest as you encounter the need:

- Hooks (15, 16) when you want safety nets
- Agents (11, 12) when you find yourself repeating the same review/planning
- Skills (17) when you have project-specific patterns Claude keeps forgetting
- Slash commands (13, 14) when you have rituals you want to automate
- MCP config (19) when you need external integrations

### Step 2: Fill in placeholders

Search every copied file for `[BRACKETED]` text and replace it with real values. Never leave a placeholder in a committed file. A common mistake is leaving `[PROJECT-NAME]` in `CLAUDE.md` and shipping it; Claude will use that literal string in subsequent conversations.

### Step 3: Customize

The templates are starting points, not gospel. Adapt them:

- **Add sections** specific to your domain (e.g., `## Deployment Topology` for an infrastructure project)
- **Remove sections** that don't apply (e.g., no styling section for a CLI tool)
- **Tighten the deny list** in `settings.json` to match your real risks
- **Expand the prompts** in `PROMPTS.md` as your phases firm up

### Step 4: Iterate

Templates are version 1. Once you've used them on a real project for a week, you'll have opinions. Edit them in your fork of this repo (or your personal `~/.claude/templates/`) and use the improved version next time.

### Step 5: Share back

If you discover a template improvement that's general (not project-specific), open a PR back to ECC. The templates collection grows from real usage.

---

## Template Quick-Index

| # | Template | Path | Required? |
|---|----------|------|-----------|
| 1 | CLAUDE.md minimal | `CLAUDE.md` | yes (1 or 2) |
| 2 | CLAUDE.md detailed | `CLAUDE.md` | yes (1 or 2) |
| 3 | PROGRESS.md | `docs/PROGRESS.md` | yes |
| 4 | SESSION-PLAN.md | `docs/SESSION-PLAN.md` | yes |
| 5 | PROMPTS.md | `docs/PROMPTS.md` | recommended |
| 6 | DECISIONS.md | `docs/DECISIONS.md` | recommended |
| 7 | ARCHITECTURE.md | `docs/ARCHITECTURE.md` | recommended |
| 8 | settings.json | `.claude/settings.json` | yes |
| 9 | settings.local.json | `.claude/settings.local.json` | optional |
| 10 | CLAUDE.local.md | `.claude/CLAUDE.local.md` | optional |
| 11 | planner agent | `.claude/agents/planner.md` | optional |
| 12 | code-reviewer agent | `.claude/agents/code-reviewer.md` | optional |
| 13 | /checkpoint command | `.claude/commands/checkpoint.md` | recommended |
| 14 | /end-session command | `.claude/commands/end-session.md` | recommended |
| 15 | pre-bash safety hook | `.claude/hooks/pre-bash-safety.sh` | recommended |
| 16 | post-write validate hook | `.claude/hooks/post-write-validate.sh` | optional |
| 17 | example skill | `.claude/skills/[name]/SKILL.md` | optional |
| 18 | .gitignore | `.gitignore` | yes |
| 19 | .mcp.json | `.mcp.json` | optional |
| 20 | .env.example | `.env.example` | yes if you have env vars |

That's the full templates collection. Pair this chapter with **03 — New Project Walkthrough** for a complete bootstrap and **04 — Adding ECC to an Existing Repository** for retrofitting.
