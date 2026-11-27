# 07 — Building Your Own Agents, Skills, Commands, and Hooks

This is the hands-on chapter. The previous chapters explained *what* each piece of the ECC stack is and *where* it lives. This one is about building your own. By the end you will have written, tested, and iterated on at least one of each extension type, and you will know the patterns well enough to build more on your own.

We use a concrete scenario throughout: a backend service with a Postgres database. Every example is complete and can be pasted directly into a project.

---

## Building a Custom Slash Command

### When to Build a Command vs an Agent

Ask yourself: *does the user need to explicitly trigger this, or should it happen automatically?*

| Signal                                              | Build a...       |
| --------------------------------------------------- | ---------------- |
| User types something to start it                    | Command          |
| Claude should detect a situation and act            | Agent (PROACTIVELY) |
| The workflow is deterministic, same steps each time | Command          |
| The workflow needs judgment and adapts              | Agent            |
| It is a one-liner shortcut                          | Command          |
| It requires its own persona / system prompt         | Agent            |

### Step-by-Step: Build a `/db-migrate` Command

Let us build a command that safely generates a new database migration.

**Step 1 — Create the file**

```
<project>/.claude/commands/db-migrate.md
```

**Step 2 — Write the frontmatter and body**

```markdown
---
description: Generate a new SQL migration file with up/down sections, register it in the migration index, and run a dry-run validation.
---

# /db-migrate

## Purpose
Create a new timestamped migration file, pre-fill the up/down template,
and validate it against the current schema without applying it.

## Usage
```
/db-migrate <short-name>
```

Example: `/db-migrate add-users-email-index`

## What Claude Will Do

1. Read `migrations/INDEX.md` to find the next sequence number.
2. Compute a timestamp in `YYYYMMDDHHMMSS` format.
3. Create `migrations/<timestamp>_<short-name>.sql` with this template:

   ```sql
   -- migration: <short-name>
   -- created: <ISO timestamp>
   -- author: <git user.name>

   -- +migrate Up
   BEGIN;

   -- TODO: schema changes here

   COMMIT;

   -- +migrate Down
   BEGIN;

   -- TODO: reverse the changes
   ROLLBACK;
   ```

4. Append a row to `migrations/INDEX.md` with the new filename.
5. Run `./scripts/db-migrate-validate.sh <new-file>` (dry-run).
6. Report the result.

## Output
- New file at `migrations/<timestamp>_<short-name>.sql`
- Updated `migrations/INDEX.md`
- Validation output printed to the session

## When to Use
- Any schema change, no matter how small.
- Data backfills that need to run once.

## When NOT to Use
- Ad-hoc queries — use a script instead.
- Rollbacks of a specific past migration — use `/db-rollback`.
```

**Step 3 — Test it**

In a Claude session inside the project:

```
/db-migrate add-users-email-index
```

Claude will follow the steps you wrote. If the template is wrong, edit the markdown file and try again. The command is reloaded from disk on every invocation.

**Step 4 — Iterate**

First iterations almost always need refinement:

- Did Claude skip a step? Make it more imperative: "You MUST run the validator before reporting."
- Did Claude make up the timestamp format? Show an exact example.
- Did the command succeed but produce nothing useful? Add a "definition of done" checklist to the bottom.

### Real Examples from the k3s Project

`<project>/.claude/commands/check-nodes.md`:

```markdown
---
description: Triage cluster node health and produce a status summary.
---

# /check-nodes

## Purpose
One-shot health check of the k3s cluster.

## What Claude Will Do
1. Run `kubectl get nodes -o wide`.
2. For any node NOT in Ready state, run `kubectl describe node <name>`.
3. Run `kubectl top nodes` (if metrics-server is installed).
4. Summarize into a table: name, status, roles, age, CPU%, MEM%.

## Output
A markdown table and a bullet list of any issues found.
```

`<project>/.claude/commands/backup-etcd.md`:

```markdown
---
description: Take an etcd snapshot from the k3s control plane.
---

# /backup-etcd

## Purpose
Capture a safe point-in-time snapshot before risky operations.

## What Claude Will Do
1. Confirm the current kubeconfig points to the intended cluster.
2. SSH to the control plane node.
3. Run `k3s etcd-snapshot save --name pre-$(date +%Y%m%d-%H%M%S)`.
4. Copy the snapshot into `./backups/`.
5. Verify the file size is >0 and print the path.
```

---

## Building a Custom Agent

### When to Build an Agent vs a Skill

| Signal                                              | Build a...       |
| --------------------------------------------------- | ---------------- |
| Needs a distinct persona / instructions             | Agent            |
| Should be delegated to (sub-conversation)           | Agent            |
| Produces structured output (review report, plan)    | Agent            |
| Is reference material Claude looks up               | Skill            |
| Is loaded on demand based on topic                  | Skill            |
| Is a guardrail that must always run                 | Hook             |

### Step-by-Step: Build a `database-reviewer` Agent

We want an agent that reviews SQL migrations and flags risky patterns.

**Step 1 — Create the file**

```
<project>/.claude/agents/database-reviewer.md
```

**Step 2 — Write the agent**

```markdown
---
name: database-reviewer
description: Reviews SQL migrations and schema changes for safety. Use PROACTIVELY after any edit to files under migrations/.
tools: Read, Grep, Glob, Bash
model: sonnet
---

You are a senior database engineer reviewing migration files for a
production Postgres database serving live traffic.

Your job is to find problems BEFORE they ship. Be direct. Do not
hedge. Do not congratulate.

## Review Protocol

When invoked, you:

1. Read the changed migration file(s).
2. Read `migrations/INDEX.md` for context.
3. Check for each of the following:

### CRITICAL (block merge)
- `DROP TABLE` / `DROP COLUMN` without a deprecation period
- `ALTER TABLE ... ADD COLUMN NOT NULL` without a default (locks table)
- `CREATE INDEX` without `CONCURRENTLY` on tables >1M rows
- `UPDATE` or `DELETE` without a WHERE clause
- Missing `BEGIN`/`COMMIT` wrappers
- Missing `-- +migrate Down` section

### HIGH (fix before merge)
- `ALTER COLUMN ... TYPE` on a large table
- Foreign key added without an index
- Index on a nullable column without `WHERE IS NOT NULL`
- Lock-heavy operations inside the same migration as data changes

### MEDIUM (flag, may ship)
- Missing comments explaining intent
- Column names that do not match snake_case convention
- Migration larger than 200 lines (should be split)

### LOW (nits)
- Trailing whitespace
- Inconsistent capitalization of SQL keywords

## Output Format

Produce a markdown report with this structure:

```
# Database Review: <filename>

## Critical
- [ ] <issue> — line <N>
      Fix: <suggested change>

## High
- [ ] <issue>

## Medium
- [ ] <issue>

## Low
- [ ] <issue>

## Verdict
<BLOCK | FIX | APPROVE>
```

If the verdict is BLOCK, do not suggest merging. If APPROVE, state the
migration is safe to apply.
```

**Step 3 — Choose the model**

`sonnet` is the right default. Downgrade to `haiku` only if the agent is invoked on every file edit (high frequency). Upgrade to `opus` only for one-off architectural decisions.

**Step 4 — Set allowed tools**

This agent only needs to read files and optionally run `psql --dry-run`. Do not give it `Write` or `Edit` — review agents should not mutate code.

**Step 5 — Invoke it**

Three ways:

1. **Auto**: Because the description says "Use PROACTIVELY after any edit to files under migrations/", Claude will delegate on its own.
2. **Explicit**: Type `@database-reviewer review the latest migration`.
3. **From a command**: Add a step to `/db-migrate` that says "Delegate to database-reviewer".

**Step 6 — Measure if it is working**

Good agents produce reproducible, structured output. After a week of use, ask yourself:

- Did it catch real issues? (Check past PRs.)
- Did it produce false positives? Tighten the rules.
- Did it miss issues? Add new rules.
- Did it contradict itself across sessions? Make the instructions more imperative.

### Real Examples from the k3s Project

`<project>/.claude/agents/planner.md`:

```markdown
---
name: planner
description: Creates step-by-step implementation plans for k3s cluster changes before any code is written.
tools: Read, Grep, Glob
model: opus
---

You are a senior SRE planning changes to a production k3s cluster.
You NEVER write code. You only produce plans.
... (detailed planning protocol)
```

`<project>/.claude/agents/k3s-reviewer.md`:

```markdown
---
name: k3s-reviewer
description: Reviews Kubernetes manifests, Helm charts, and k3s config for correctness and safety. Use PROACTIVELY after YAML edits.
tools: Read, Grep, Glob, Bash
model: sonnet
---
```

`<project>/.claude/agents/sre-agent.md`:

```markdown
---
name: sre-agent
description: On-call runbook executor. Handles incidents by following documented playbooks.
tools: Read, Grep, Glob, Bash
model: sonnet
---
```

---

## Building a Custom Skill

### When to Build a Skill vs Document in CLAUDE.md

| Signal                                              | Put it in...     |
| --------------------------------------------------- | ---------------- |
| Applies to every session in the project             | `CLAUDE.md`      |
| Only needed when a specific topic comes up          | Skill            |
| Too large to always load (>500 lines)               | Skill            |
| Includes reference files, scripts, or assets        | Skill (subdir)   |
| A handful of conventions                            | `CLAUDE.md`      |

### Step-by-Step: Build a `postgres-patterns` Skill

We want on-demand reference material for Postgres query patterns.

**Step 1 — Create the directory**

```
<project>/.claude/skills/postgres-patterns/
```

**Step 2 — Write `SKILL.md`**

```markdown
---
name: postgres-patterns
description: PostgreSQL query patterns, indexing strategies, and safe migration techniques. Use when the user asks about Postgres performance, schema design, or writing SQL.
---

# Postgres Patterns

## When to Use This Skill

Claude should load this skill when the user:
- Asks about query performance or EXPLAIN output
- Designs a new table or schema
- Writes or reviews a migration
- Mentions slow queries, locks, or index bloat

## Core Principles

### 1. Indexes Are Not Free
Every index slows down writes. Benchmark before adding.

### 2. Use CONCURRENTLY for Production Index Creation
```sql
CREATE INDEX CONCURRENTLY idx_users_email ON users (email);
```
This avoids locking the table, at the cost of running longer.

### 3. Avoid SELECT * in Application Code
Always list columns explicitly. Schema changes become less dangerous.

## Query Patterns

### Safe Pagination with Keyset
Offset-based pagination is slow for deep pages:
```sql
-- BAD
SELECT * FROM posts ORDER BY id LIMIT 20 OFFSET 10000;

-- GOOD
SELECT * FROM posts WHERE id > :last_seen_id ORDER BY id LIMIT 20;
```

### Upsert (ON CONFLICT)
```sql
INSERT INTO users (email, name)
VALUES (:email, :name)
ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name;
```

### Partial Indexes for Sparse Columns
```sql
CREATE INDEX idx_orders_pending
  ON orders (created_at)
  WHERE status = 'pending';
```

## Migration Safety

1. Always wrap in BEGIN/COMMIT.
2. Add columns with a default at the table level, not per-row.
3. Backfill in batches for tables >100k rows.
4. Drop indexes before bulk loads, recreate after.

## Further Reading

See `references/pg-performance-checklist.md` in this skill for the
full pre-production checklist.

See `scripts/explain-analyze.sh` for a wrapper that runs EXPLAIN
(ANALYZE, BUFFERS) and pretty-prints the result.
```

**Step 3 — Add supporting files**

```
postgres-patterns/
├── SKILL.md
├── references/
│   ├── pg-performance-checklist.md
│   └── lock-types.md
├── scripts/
│   └── explain-analyze.sh
└── assets/
    └── query-plan-example.png
```

**Step 4 — Test activation**

Start a new Claude session and ask "Why is my Postgres query slow?" Claude should automatically load `postgres-patterns` because the description matches. If it does not load, tighten the description with more trigger phrases.

**Step 5 — The description is load-bearing**

This field decides when Claude activates the skill. Write it as a trigger, not a title:

- BAD: `description: Postgres patterns for this project`
- GOOD: `description: PostgreSQL query patterns, indexing, and migrations. Use when the user asks about query performance, EXPLAIN plans, or schema design.`

Include the keywords a user would actually type.

---

## Building a Custom Hook

### Hook Patterns

Most hooks fall into one of three categories:

1. **Validation** — check input, allow or block
2. **Augmentation** — add context to Claude's next step
3. **Side effect** — log, notify, format

### Step-by-Step: Build a `block-secret-commits` Hook

Goal: prevent `git commit` from committing files containing AWS keys.

**Step 1 — Write the script**

```bash
#!/usr/bin/env bash
# .claude/hooks/block-secret-commits.sh

set -euo pipefail

INPUT=$(cat)
CMD=$(echo "$INPUT" | jq -r '.tool_input.command // ""')

# Only act on git commit commands
if ! echo "$CMD" | grep -q '^git commit'; then
  exit 0
fi

# Scan the staged diff for secret patterns
DIFF=$(git diff --cached)

if echo "$DIFF" | grep -qE 'AKIA[0-9A-Z]{16}'; then
  echo "BLOCKED: AWS access key detected in staged diff" >&2
  exit 2
fi

if echo "$DIFF" | grep -qE 'aws_secret_access_key\s*=\s*[A-Za-z0-9/+=]{40}'; then
  echo "BLOCKED: AWS secret key detected in staged diff" >&2
  exit 2
fi

if echo "$DIFF" | grep -qE 'sk-[a-zA-Z0-9]{40,}'; then
  echo "BLOCKED: API key pattern (sk-...) detected in staged diff" >&2
  exit 2
fi

exit 0
```

**Step 2 — Make it executable**

```bash
chmod +x .claude/hooks/block-secret-commits.sh
```

**Step 3 — Wire it into `settings.json`**

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          { "type": "command", "command": "bash .claude/hooks/block-secret-commits.sh" }
        ]
      }
    ]
  }
}
```

**Step 4 — Test**

Add a fake AWS key to a file, stage it, and ask Claude to commit. The hook should block with the message printed to stderr.

### Step-by-Step: Build an `auto-format-on-save` Hook

Goal: run `prettier` after Claude writes any JS/TS file.

```bash
#!/usr/bin/env bash
# .claude/hooks/post-write-format.sh

set -euo pipefail

INPUT=$(cat)
FILE=$(echo "$INPUT" | jq -r '.tool_input.file_path // ""')

case "$FILE" in
  *.js|*.ts|*.jsx|*.tsx|*.json|*.md)
    if command -v prettier >/dev/null 2>&1; then
      prettier --write "$FILE" >/dev/null 2>&1 || true
    fi
    ;;
esac

exit 0
```

Wire it:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          { "type": "command", "command": "bash .claude/hooks/post-write-format.sh" }
        ]
      }
    ]
  }
}
```

### 10+ Common Hook Recipes

1. **Block `rm -rf /`** — PreToolUse on Bash, grep for the pattern, exit 2.
2. **Auto-run tests after edit** — PostToolUse on Edit, run `npm test -- --related <file>`.
3. **Log every Bash command** — PreToolUse on Bash, append to `.claude/audit.log`.
4. **Forbid writes outside src/** — PreToolUse on Write, check `file_path`.
5. **Run `gofmt` after Go edits** — PostToolUse on Write, filter `*.go`.
6. **Require PR template** — UserPromptSubmit, check for "PR" keyword, inject template.
7. **Auto-commit on session end** — SessionEnd, run `git add -A && git commit -m "wip: session snapshot"`.
8. **Notify Slack on long tasks** — PostToolUse, check elapsed time, curl Slack webhook.
9. **Block network calls in tests** — PreToolUse on Bash, detect `curl`/`wget` inside `test/`.
10. **Validate YAML on save** — PostToolUse on Write, filter `*.yaml`, run `kubeval`.
11. **Enforce conventional commits** — PreToolUse on Bash, check `git commit -m` message format.
12. **Run `shellcheck` on shell edits** — PostToolUse on Write, filter `*.sh`.

---

## Promoting Local to Global

When a project skill is good enough to use everywhere:

1. Copy the file or directory from `<project>/.claude/skills/<name>/` to `~/.claude/skills/<name>/`.
2. Generalize the description — remove project-specific phrases.
3. Test it in an unrelated project.
4. Consider contributing it upstream to ECC.

For commands and agents, the same process applies. Hooks are **usually not promoted** — they are project-specific by design.

### Versioning Your Extensions

Keep your personal extensions in their own git repo:

```
~/code/my-claude-extensions/
├── agents/
├── skills/
├── commands/
└── install.sh
```

The install script copies files into `~/.claude/`. You get version control, diffs, and the ability to share your setup.

---

## Sharing With a Team

### Committing Extensions

Everything in `.claude/` except `settings.local.json` should be committed:

```
# .gitignore
.claude/settings.local.json
CLAUDE.local.md
```

### Documentation Requirements

Every custom extension should have:

1. A one-line description (the frontmatter field).
2. A "When to Use" section.
3. At least one worked example.
4. A "When NOT to Use" section for commands and agents.

### Review Process

Treat `.claude/` changes like code:

- Review in PRs.
- Require a test plan (how do I verify this works?).
- Track behavior regressions the same way you track bugs.

---

## Anti-patterns

### 1. Over-engineering: 10 Agents When 1 Would Do

If you have `code-reviewer`, `style-reviewer`, `security-reviewer`, `performance-reviewer`, and `docs-reviewer`, merge them. One agent with sections in its prompt is easier to maintain than five.

### 2. Hardcoded Values That Should Be Env Vars

```bash
# BAD
kubectl --kubeconfig /Users/alice/projects/foo/kubeconfig.yaml get nodes

# GOOD
kubectl --kubeconfig "${KUBECONFIG}" get nodes
```

Use the `env` section of `settings.json` or `settings.local.json`.

### 3. Hooks That Take >1 Second

Hooks run synchronously. A slow hook makes every tool call feel sluggish. If your hook needs to run `npm test`, do it async (background job) or only on specific triggers.

### 4. Skills That Duplicate CLAUDE.md Content

If a skill is always relevant, move it to `CLAUDE.md`. If a `CLAUDE.md` section is rarely relevant, move it to a skill. They should not overlap.

### 5. Agents That Need Too Much Context to Be Useful

An agent that says "Read all files in src/ first, then review the change" is wasting tokens. Give it a clear, narrow scope: "Review only the files in the diff."

### 6. Commands That Are Just Bash Aliases

If `/deploy` is literally `bash scripts/deploy.sh`, just call the script directly. Commands should add Claude's intelligence (decision making, reporting, error handling), not just forward arguments.

### 7. Hooks Without Wiring (or Wiring Without Hooks)

A script in `.claude/hooks/` that is not referenced in `settings.json` is dead code. A reference in `settings.json` to a missing script will crash every tool call. Always set up both parts together.

---

## Summary

Custom extensions are how you teach Claude your project. The pattern is the same for all four types:

1. **Identify the need** — recurring task, repeated mistake, missing context.
2. **Pick the right type** — command, agent, skill, or hook.
3. **Write a minimal version** — do not over-engineer the first draft.
4. **Test in a live session** — iterate until it feels natural.
5. **Document and commit** — your teammates (and future you) will thank you.

The next chapter is about making everything you build portable across machines, teammates, and CI environments.
