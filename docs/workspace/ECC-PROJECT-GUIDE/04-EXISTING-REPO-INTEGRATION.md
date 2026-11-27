# 04 — Adding ECC to an Existing Repository

Most real projects already exist when you discover ECC. You have months or years of code, a README that may or may not be accurate, a CI pipeline you half-remember writing, scripts you inherited, and at least one load-bearing bash one-liner that nobody wants to touch. This chapter is about bolting ECC onto that reality without breaking what works.

Goal: get Claude Code to work *with* your existing repo inside a single afternoon, then let ECC compound from there.

Total time estimate: **2–4 hours** for a medium repo (5k–50k LOC), longer for very large codebases or those with no documentation at all.

---

## Step 1: Audit the Existing Repo (20–40 minutes)

Before you change a single thing, understand what you're walking into. The temptation is to immediately run `/init` and trust the output. Don't. Claude Code's auto-generated `CLAUDE.md` is a starting point; it is not ground truth.

### 1.1 Read what the humans wrote

Open these files in order and actually read them:

1. `README.md` — What does the project *claim* to be?
2. `CONTRIBUTING.md` — How are humans supposed to work on it?
3. `package.json` / `pyproject.toml` / `go.mod` / `Cargo.toml` — What are the real dependencies and scripts?
4. `Makefile` / `justfile` / `Taskfile.yml` — Common commands humans actually use.
5. `.github/workflows/*` — What does CI enforce?
6. Any `ARCHITECTURE.md`, `docs/`, or `wiki/` — Design intent, if it exists.

Take notes. You are building a mental model.

### 1.2 Inspect the language and structure

Run a directory listing that excludes noise:

```bash
cd /path/to/existing-repo
git ls-files | head -100
git ls-files | awk -F. '{print $NF}' | sort | uniq -c | sort -rn | head
```

The second command gives you the extension histogram, which tells you the real language mix. A repo that claims to be "a Python service" but has 40% TypeScript files is actually a polyglot project, and your `CLAUDE.md` needs to reflect that.

### 1.3 Check for existing Claude Code config

```bash
ls -la .claude 2>/dev/null
test -f CLAUDE.md && echo "CLAUDE.md exists" || echo "no CLAUDE.md"
```

If a `CLAUDE.md` already exists, you are integrating, not bootstrapping. Read it carefully and decide what to keep.

### 1.4 Note existing automation

List every script and hook the project already runs:

- Pre-commit hooks (`.pre-commit-config.yaml`, `.husky/`, `.git/hooks/`)
- CI jobs (test, lint, typecheck, security, deploy)
- Release automation (semantic-release, release-please)
- Dev tooling (docker-compose, devcontainer, nix flakes)

Your ECC hooks should **never duplicate** existing automation. If the project already runs Biome on commit, your `post-write-validate.sh` should not also run Biome; it should just run the typechecker.

### 1.5 Write the audit down

Create a scratch file — not yet committed — called `AUDIT.txt` and jot down:

```
Stack: Python 3.12 + FastAPI + SQLAlchemy + Postgres
Real language mix: 82% Python, 10% SQL, 5% YAML, 3% shell
README accuracy: medium. Out of date re: auth module.
Existing automation: pre-commit (ruff, mypy), GitHub Actions (pytest, docker build)
Known pain points: no test coverage report, deploy is manual
Directories that matter: src/app, src/app/routers, tests/, alembic/, scripts/
Secrets: live in .env (gitignored) and Vault. Don't surface paths.
```

This file goes away at the end. It is scaffolding for your thinking.

---

## Step 2: Run /init to Generate CLAUDE.md (10 minutes)

Now — and only now — run `/init`.

```bash
cd /path/to/existing-repo
claude
> /init
```

Claude will scan the repo and produce a `CLAUDE.md`. Review it carefully.

### 2.1 What Claude usually gets right

- Top-level commands from `package.json` / `Makefile`
- Basic directory tree
- The primary language
- Obvious frameworks it recognizes

### 2.2 What Claude usually gets wrong

- **Non-obvious conventions.** Claude can't see unwritten team rules.
- **Stale README claims.** If the README says "we use Redux" but the code uses Zustand, Claude may write "Redux".
- **Deployment topology.** It can see the Dockerfile but not how it maps to environments.
- **Non-negotiables.** Security and compliance rules that live in people's heads.

### 2.3 Edit it

Open `CLAUDE.md` and rewrite aggressively. Pull from your audit notes. Add a `## Non-Negotiables` section even if Claude didn't generate one. Add `## Conventions` describing things Claude couldn't infer: error handling pattern, logging format, commit message style, branch naming.

Commit this separately from any code changes so the diff is reviewable:

```bash
git add CLAUDE.md
git commit -m "docs: add CLAUDE.md for Claude Code integration"
```

---

## Step 3: Add docs/PROGRESS.md (5 minutes)

For an existing repo, "progress" is whatever state the repo is in today. You are not pretending the project started yesterday.

Create `docs/PROGRESS.md`:

```markdown
# PROGRESS

## Phase 0 — Onboarding (2026-04-07)

**Current state.** Repo is in production, serving ~3k DAU. All services
healthy. Last deploy: 2026-04-03 (v2.11.4).

**Known open items.**
- Flaky test in tests/auth/test_oidc.py (tracked in GH-812)
- Deprecation warning from SQLAlchemy 2.1 in 4 files
- Missing docstrings in src/app/routers/billing.py

**Recent focus.** Adding ECC integration. No code changes planned this session
beyond CLAUDE.md and .claude/ scaffolding.
```

Commit:

```bash
git add docs/PROGRESS.md
git commit -m "docs: seed PROGRESS.md with current state"
```

---

## Step 4: Add Project .claude/ Folder (15 minutes)

Create the minimum viable project config. Resist the urge to install 20 agents on day one.

### 4.1 Minimal settings.json

```json
{
  "permissions": {
    "allow": [
      "Bash(pytest:*)",
      "Bash(ruff:*)",
      "Bash(mypy:*)",
      "Bash(alembic:*)",
      "Bash(docker compose:*)",
      "Bash(git status)",
      "Bash(git diff:*)",
      "Bash(git log:*)",
      "Read(./**)",
      "Edit(./**)",
      "Write(./**)"
    ],
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Bash(rm -rf /*)",
      "Bash(curl * | sh)",
      "Bash(docker push:*)"
    ]
  }
}
```

Notice: the allow list mirrors **commands the repo already uses**. You are not introducing new tools.

### 4.2 settings.local.json and .gitignore

Add to `.gitignore`:

```gitignore
.claude/settings.local.json
.claude/CLAUDE.local.md
```

Create an empty `.claude/settings.local.json`:

```json
{ "permissions": { "allow": [] } }
```

### 4.3 Skip the bells and whistles

Do **not** create:

- Custom agents (yet)
- Custom skills (yet)
- Complex hooks (yet)

You will add those once you find friction in real sessions. Adding them before you have used Claude on the repo is premature optimization.

Commit:

```bash
git add .claude/settings.json .gitignore
git commit -m "chore: add minimal .claude/ project config"
```

---

## Step 5: Identify Patterns Worth Capturing (20–30 minutes)

This is the highest-leverage step. You are going to walk through the repo's history and find the things you do over and over. Each one becomes a slash command, an agent, or a skill.

### 5.1 Look at git history

```bash
git log --oneline --since="3 months ago" | head -100
```

Read the commit messages. Count patterns:

- How many times did you run migrations? → candidate for `/migrate`
- How many times did you add a new API route? → candidate for `/route` generator
- How many times did you debug the same kind of error? → candidate for a skill

### 5.2 Look at the README for setup commands

If the README has a "Getting Started" section that is 20 steps long, every one of those steps is a potential slash command or script. Many already exist in `scripts/`; wrap them.

### 5.3 Look at existing scripts

```bash
ls scripts/
```

Every script in there is a candidate for a slash command. A command like `/seed-db` that just calls `scripts/seed_db.sh` is valuable because Claude can now invoke it without re-learning the arguments every time.

### 5.4 Categorize

Split the patterns into three buckets:

- **Slash commands** — short, repeatable operations. One-shot.
- **Agents** — specialized roles with their own prompt. Multi-step reasoning.
- **Skills** — reference knowledge that multiple sessions need. Docs, not actions.

---

## Step 6: Add Custom Slash Commands for Repeating Tasks (20 minutes)

Start with three. No more, no less.

### 6.1 /migrate

`.claude/commands/migrate.md`:

```markdown
---
description: Create, apply, or roll back Alembic migrations for the existing database.
---

Based on the user's request, either:

1. **Create a new migration**: run `alembic revision --autogenerate -m "<message>"`,
   then show the generated file and ask the user to confirm before running upgrade.
2. **Apply pending**: run `alembic upgrade head`.
3. **Roll back one step**: run `alembic downgrade -1`.

Before creating: verify the SQLAlchemy models compile (`python -c "from src.app.db import Base; print(Base.metadata.tables.keys())"`).

After applying: run `pytest tests/db/` to verify the migration did not break existing tests.
```

### 6.2 /test-focus

`.claude/commands/test-focus.md`:

```markdown
---
description: Run pytest for a specific module or test name pattern with coverage for only the matching source files.
---

Usage: /test-focus <pattern>

Run: `pytest -xvs -k "<pattern>" --cov=src --cov-report=term-missing`

Report any failing tests and the first failing assertion. If all pass, report
coverage for the matched source files only.
```

### 6.3 /lint-fix

`.claude/commands/lint-fix.md`:

```markdown
---
description: Run ruff + mypy and fix issues incrementally.
---

1. Run `ruff check --fix .`
2. Run `ruff format .`
3. Run `mypy src/`
4. If mypy has errors, fix the highest-impact ones first (files with the most errors).
5. Do not change behavior — only types, annotations, and formatting.
6. Re-run until clean or report remaining issues.
```

Commit:

```bash
git add .claude/commands/
git commit -m "feat: add /migrate, /test-focus, /lint-fix slash commands"
```

---

## Step 7: Add Safety Hooks (15 minutes)

Two hooks. Start small.

### 7.1 Pre-bash safety

`.claude/hooks/pre-bash-safety.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
CMD="${1:-}"

# Block obviously destructive patterns
case "$CMD" in
  *"rm -rf /"*|*"rm -rf ~"*|*"rm -rf *"*)
    echo "BLOCKED: destructive rm pattern"; exit 2 ;;
  *"git push --force"*|*"git push -f"*)
    echo "BLOCKED: force push (use --force-with-lease manually if needed)"; exit 2 ;;
  *"docker push"*)
    echo "BLOCKED: direct docker push (go through CI)"; exit 2 ;;
  *"alembic downgrade base"*)
    echo "BLOCKED: full downgrade (use --step N instead)"; exit 2 ;;
esac

exit 0
```

```bash
chmod +x .claude/hooks/pre-bash-safety.sh
```

### 7.2 Post-write validation

`.claude/hooks/post-write-validate.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
FILE="${1:-}"

case "$FILE" in
  *.py)
    python -m py_compile "$FILE" || {
      echo "SYNTAX ERROR in $FILE"; exit 1;
    }
    ;;
  *.yaml|*.yml)
    python -c "import sys,yaml; yaml.safe_load(open('$FILE'))" || {
      echo "YAML PARSE ERROR in $FILE"; exit 1;
    }
    ;;
  *.json)
    python -c "import json; json.load(open('$FILE'))" || {
      echo "JSON PARSE ERROR in $FILE"; exit 1;
    }
    ;;
esac

exit 0
```

```bash
chmod +x .claude/hooks/post-write-validate.sh
```

Wire them into `.claude/settings.json` (add the `hooks` section per the template in **09 — Templates**).

Commit:

```bash
git add .claude/hooks/ .claude/settings.json
git commit -m "feat: add pre-bash safety and post-write validation hooks"
```

---

## Step 8: First Session With Claude (30–60 minutes)

Pick a small, concrete goal. Not a refactor. Not a rewrite. Something you could do yourself in an hour.

### 8.1 Good first-session goals

- "Add an `email_verified` boolean to the User model and wire it through the signup endpoint."
- "Fix the flaky test in `tests/auth/test_oidc.py`."
- "Add a `/healthz/deep` endpoint that checks DB connectivity."
- "Update the docstrings in `src/app/routers/billing.py` to match the actual behavior."

### 8.2 Bad first-session goals

- "Refactor the database layer." (too big)
- "Migrate from FastAPI to Litestar." (too risky)
- "Add multi-tenancy." (too cross-cutting)
- "Delete all the dead code." (Claude can't know what's dead)

### 8.3 Start the session

```bash
claude
```

Paste a prompt like:

```
Read CLAUDE.md and docs/PROGRESS.md. Goal: add an email_verified boolean
column to the User model. Must include: Alembic migration, model update,
signup endpoint change, updated tests, PROGRESS.md entry. Use /migrate
for the migration. Use /test-focus to verify.
```

### 8.4 Work through it

Use `/checkpoint` at natural break points. Run tests yourself in a second terminal. At the end, `/end-session` and commit.

---

## Common Pitfalls When Integrating

### Trusting auto-generated CLAUDE.md 100%
Claude's `/init` is a starting point. Always rewrite. Non-obvious conventions are the whole point of `CLAUDE.md`.

### Adding 50 hooks at once
Start with 2. Add a third only after you feel pain that a hook would prevent.

### Replacing working scripts with Claude commands
If you have `scripts/deploy.sh` that works, don't rewrite it as a Claude command. **Wrap it.** The command calls the script.

### Committing settings.local.json or .env
Gitignore both on day one. Audit `git status` before every commit.

### Letting Claude refactor "while it's there"
Claude will offer to clean up adjacent code. Say no. Small PRs. One concern per commit.

### Duplicating CI in hooks
If CI already runs Biome, don't run Biome in a hook. Use hooks for faster-feedback things that CI is too slow to catch (syntax, JSON parse, YAML parse).

---

## Migration Patterns for Different Repo Shapes

### Pattern A: Monorepo with multiple deployables

Give each deployable its own `CLAUDE.md` at its root:

```
monorepo/
├── CLAUDE.md              # workspace-level: how packages relate
├── apps/
│   ├── web/CLAUDE.md      # web-specific conventions
│   └── api/CLAUDE.md      # api-specific conventions
└── packages/
    └── shared/CLAUDE.md   # library conventions
```

Claude Code reads the nearest `CLAUDE.md` when you `cd` into a subdirectory and start a session.

### Pattern B: Legacy repo with no documentation

1. Have Claude read the top 20 files by recency: `git log --name-only --pretty=format: | grep -v '^$' | head -30`
2. Ask Claude to *describe* what it thinks the repo does.
3. Correct its description. That correction becomes `CLAUDE.md`.
4. Iterate: "now look at the tests; does that match?" Correct again.
5. Stop when the description is accurate. Commit it.

### Pattern C: Repo with existing automation you love

Don't fight it. Write `CLAUDE.md` that says "always use `make test`, never `pytest` directly" and trust that the Makefile knows more than Claude does. The goal is to **augment** your existing workflow, not replace it.

### Pattern D: Very large repo (100k+ LOC)

- Do not try to describe the whole thing in `CLAUDE.md`.
- Instead, describe the *current area of focus* and point at `docs/ARCHITECTURE.md` for the map.
- Use per-directory `CLAUDE.md` files for parts of the repo you actively work in.
- Consider a `docs/INDEX.md` that lists "where things live" by concept.

### Pattern E: Repo in a language ECC doesn't ship a skill for

You can still use ECC. The core value is `CLAUDE.md` + `docs/` + `.claude/`. Language-specific skills are nice-to-have, not required. Write your own skill later under `.claude/skills/` once patterns emerge.

---

## Before/After Diff: A Sample Existing Repo

### Before

```
existing-fastapi-app/
├── README.md
├── pyproject.toml
├── src/app/
├── tests/
└── .github/workflows/
```

`git status` shows years of history, no Claude-anything, no `docs/` folder.

### After Step 8

```
existing-fastapi-app/
├── README.md
├── CLAUDE.md                           ← NEW
├── pyproject.toml
├── src/app/
├── tests/
├── docs/                               ← NEW
│   └── PROGRESS.md
├── .claude/                            ← NEW
│   ├── settings.json
│   ├── commands/
│   │   ├── migrate.md
│   │   ├── test-focus.md
│   │   └── lint-fix.md
│   └── hooks/
│       ├── pre-bash-safety.sh
│       └── post-write-validate.sh
├── .gitignore                          ← UPDATED
└── .github/workflows/
```

Four new files, three new folders, one updated `.gitignore`. No code changed. The repo still builds, still tests, still deploys. But now every Claude session starts with context and ends with recorded progress.

That is the whole integration. From here, you use Claude the same way you would on a new project — read PROGRESS, do the work, end session, commit — except the foundation was already there.

---

## Next Steps

Once your existing repo has ECC bolted on, the path forward is the same as a new project:

1. Use it for real work for two weeks.
2. Notice friction.
3. Add hooks, commands, and skills to remove that friction.
4. Keep `docs/PROGRESS.md` current. Always.

See **09 — Templates** for every template referenced in this chapter.
