# 03 — New Project Walkthrough: From Zero to First Working Session

This guide walks through creating a brand-new project from absolute zero up to the moment you finish your first productive Claude Code session and commit working code. We'll use a fictional but realistic project — an **internal-dashboard** for a small engineering team — as the running example. Every command, every file, and every prompt is shown in full so you can follow along verbatim or adapt to your own scenario.

Total time estimate: **45 minutes to 90 minutes** for the full walkthrough, depending on how much customization you do.

---

## Phase 0: Pre-Project Decisions (5–10 minutes)

Before you create a single file, make three decisions. Write them on paper or in a note app — do not commit them yet.

### 0.1 Pick a project name and directory

The name should be a short, kebab-case identifier you can type a hundred times a day without hating it. For our walkthrough:

- **Name:** `internal-dashboard`
- **Location:** `~/code/internal-dashboard`
- **Visibility:** private (we'll push to a private GitHub repo later)

Avoid names that collide with npm packages, Docker images, or popular open source projects. Also avoid names that contain your company name if you might open-source it later.

### 0.2 Decide stack at high level

Do not go deep yet. You only need three answers:

1. **Primary language:** TypeScript
2. **Runtime/framework:** Next.js 15 (App Router) for the web UI, Node 22 for any scripts
3. **Storage:** SQLite for local dev, Postgres for staging/prod

You will refine this later in `docs/ARCHITECTURE.md`. Right now you just need enough to know which Claude Code skills and slash commands to install.

### 0.3 Identify constraints

Write down anything that constrains the project:

- **Existing infra:** must run inside the company k3s cluster
- **Team:** solo for the first month, then 1 more engineer
- **Deadline:** internal demo in 4 weeks
- **Compliance:** SOC 2 — no PII in logs

Constraints become rows in `docs/DECISIONS.md` later. They drive non-negotiables.

---

## Phase 1: Initialize the Skeleton (5 minutes)

### 1.1 Create the directory

```bash
mkdir -p ~/code/internal-dashboard
cd ~/code/internal-dashboard
git init
git branch -M main
```

### 1.2 Create the top-level folder layout

```bash
mkdir -p docs scripts .claude/agents .claude/commands .claude/hooks .claude/skills
touch README.md .gitignore .env.example
```

The four folders that matter for ECC:

- `docs/` — long-lived planning, decisions, runbooks
- `scripts/` — bash/node scripts the project depends on
- `.claude/` — project-scoped Claude Code configuration
- (your code folders come later — `app/`, `src/`, `infra/`, etc.)

### 1.3 Generate or write CLAUDE.md

You have two options:

**Option A: let Claude generate it.** Inside the directory, run `claude /init` and let it scan the repo. With a near-empty repo, it will produce a thin scaffold that you then fill in.

**Option B: write it by hand.** For a brand-new project this is faster because there is nothing to scan. We'll do option B in Phase 2.

---

## Phase 2: Write CLAUDE.md (Project Brain) (15 minutes)

`CLAUDE.md` is the single most important file in an ECC project. Claude reads it on every session start. It is the project brain. Write it with the same care you would write the front page of an internal wiki.

Create `~/code/internal-dashboard/CLAUDE.md` with the following content:

```markdown
# CLAUDE.md — internal-dashboard

## What This Is

A small internal web dashboard for the engineering team to view CI status,
on-call rotation, deployment history, and incident timelines. Single-tenant,
runs inside our k3s cluster behind SSO. NOT customer-facing.

## Stack

- Runtime: Node 22 LTS
- Framework: Next.js 15 (App Router, Server Components)
- Database: SQLite (dev), Postgres 16 (staging/prod) via Drizzle ORM
- Auth: company SSO (OIDC)
- Styling: Tailwind v4 + shadcn/ui
- Testing: Vitest (unit), Playwright (e2e)
- Lint/format: Biome
- Deploy: Docker image -> k3s cluster via Flux

## Non-Negotiables

1. No PII in logs. Ever. SOC 2 requirement.
2. All routes behind SSO except `/healthz` and `/readyz`.
3. 80% test coverage minimum. Enforced in CI.
4. No raw SQL. Use Drizzle.
5. No client-side secrets. Never expose env vars to the browser.
6. Every PR must update `docs/PROGRESS.md`.

## Project Structure

internal-dashboard/
├── app/                    # Next.js app router
│   ├── (dashboard)/        # Authenticated routes
│   ├── api/                # API routes
│   └── healthz/            # Health checks
├── components/             # Reusable React components
├── lib/                    # Server-side utilities
│   ├── db/                 # Drizzle schema + migrations
│   ├── auth/               # SSO helpers
│   └── obs/                # Logging, metrics, tracing
├── tests/                  # Vitest unit tests
├── e2e/                    # Playwright e2e tests
├── infra/                  # Dockerfile, k8s manifests, flux config
├── scripts/                # Operational scripts
├── docs/                   # Planning docs (see below)
└── .claude/                # Claude Code project config

## Common Commands

# Dev
pnpm install
pnpm dev                    # http://localhost:3000
pnpm db:migrate             # apply Drizzle migrations
pnpm db:seed                # seed dev SQLite

# Quality
pnpm test                   # vitest
pnpm test:e2e               # playwright
pnpm lint                   # biome check
pnpm typecheck              # tsc --noEmit

# Build
pnpm build
docker build -t internal-dashboard:dev .

## Current Status

See `docs/PROGRESS.md` for the current state. See `docs/SESSION-PLAN.md` for
the master plan. When starting a new session, read PROGRESS.md first, then
the relevant section of SESSION-PLAN.md, then pick a prompt from
docs/PROMPTS.md.
```

Save it. Commit nothing yet — we have more to add.

---

## Phase 3: Create docs/ Structure (10 minutes)

The `docs/` folder is where the project's *memory* lives. Five files at minimum.

### 3.1 docs/PROGRESS.md (initial empty state)

```markdown
# PROGRESS

## 2026-04-07 — Project bootstrap

- Created repo skeleton.
- Wrote CLAUDE.md, ARCHITECTURE.md, SESSION-PLAN.md.
- Installed ECC project config under .claude/.
- Next: Phase 1 from SESSION-PLAN.md (Next.js scaffold + auth shell).
```

### 3.2 docs/SESSION-PLAN.md (master plan with phases)

```markdown
# SESSION PLAN — internal-dashboard

## Phase 1 — Foundation (Week 1)
- Next.js 15 scaffold
- Tailwind + shadcn/ui setup
- SSO middleware skeleton
- /healthz + /readyz routes
- Vitest + Playwright wired up
- CI pipeline (GitHub Actions)

## Phase 2 — Data Layer (Week 1-2)
- Drizzle schema for users, deployments, incidents
- SQLite dev migrations
- Postgres staging migrations
- Seed scripts

## Phase 3 — Core Pages (Week 2-3)
- Dashboard home (CI status widget)
- On-call rotation page
- Deployment history page
- Incident timeline page

## Phase 4 — Polish (Week 3-4)
- Empty states, loading states, error boundaries
- Accessibility pass
- Performance budget enforcement
- Demo data for showcase

## Phase 5 — Ship (Week 4)
- Dockerfile
- k8s manifests
- Flux config
- Demo to team
```

### 3.3 docs/PROMPTS.md (per-phase session start prompts)

```markdown
# SESSION START PROMPTS

Use these as the first message in a new Claude Code session.

## Phase 1, Step 1 — Next.js scaffold
Read CLAUDE.md and docs/PROGRESS.md. We are at Phase 1, Step 1 of
SESSION-PLAN.md. Goal: scaffold Next.js 15 with App Router, TypeScript,
Tailwind v4, and Biome. Do not add features. Just the bare skeleton.
Run typecheck and lint at the end. Update PROGRESS.md when done.

## Phase 1, Step 2 — SSO shell
Read CLAUDE.md, docs/PROGRESS.md, and docs/ARCHITECTURE.md (auth section).
Goal: create middleware that protects all routes except /healthz, /readyz,
and /api/auth/*. Use the placeholder OIDC config from .env.example.
Tests required. Update PROGRESS.md.

## Phase 2, Step 1 — Drizzle schema
... (add as you go)
```

### 3.4 docs/DECISIONS.md (architectural decisions log)

```markdown
# DECISIONS

Lightweight ADR format. Each decision: Context, Decision, Consequences.

## D-001 — 2026-04-07 — Use Drizzle over Prisma

**Context.** Need a TypeScript ORM with good migration story.
**Decision.** Drizzle.
**Consequences.** Less ecosystem than Prisma but smaller bundle, better
SQLite story, raw SQL escape hatch when needed.

## D-002 — 2026-04-07 — Single CLAUDE.md, no monorepo split

**Context.** Project is small. One Next.js app, one infra folder.
**Decision.** Single root CLAUDE.md. No per-folder CLAUDE.md.
**Consequences.** If we add a second deployable later, we'll split then.
```

### 3.5 docs/ARCHITECTURE.md (system design)

```markdown
# ARCHITECTURE

## Overview

Single Next.js app serving SSR React. Backend logic lives in route handlers
and server actions. Reads/writes go through Drizzle to SQLite (dev) or
Postgres (staging/prod). SSO via company OIDC provider.

## Modules

- **app/(dashboard)** — authenticated UI
- **app/api** — JSON endpoints for client-side fetches and webhooks
- **lib/db** — Drizzle schema, migrations, query helpers
- **lib/auth** — middleware, session helpers, RBAC
- **lib/obs** — pino logger, OpenTelemetry tracing, /metrics endpoint

## Data Flow

1. Browser requests /dashboard
2. Edge middleware checks SSO cookie. Redirects to OIDC if missing.
3. Server Component fetches via Drizzle.
4. HTML rendered, streamed back.

## Non-functional

- p95 first paint: < 800ms
- p95 API: < 150ms
- Uptime target: 99.5% (internal tool)
- Logs: structured JSON via pino, scrubbed of PII before write
```

---

## Phase 4: Create .claude/ Project Folder (10 minutes)

### 4.1 .claude/settings.json

```json
{
  "permissions": {
    "allow": [
      "Bash(pnpm:*)",
      "Bash(node:*)",
      "Bash(git status)",
      "Bash(git diff:*)",
      "Bash(git log:*)",
      "Read(./**)",
      "Edit(./**)",
      "Write(./**)"
    ],
    "deny": [
      "Bash(rm -rf /*)",
      "Bash(curl * | sh)",
      "Read(.env)",
      "Read(.env.local)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{ "type": "command", "command": ".claude/hooks/pre-bash-safety.sh" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/post-write-validate.sh" }]
      }
    ]
  }
}
```

### 4.2 .claude/settings.local.json (gitignored)

```json
{
  "permissions": {
    "allow": ["Bash(gh:*)"]
  }
}
```

Add `.claude/settings.local.json` to `.gitignore` immediately.

### 4.3 Add a project-scoped agent and a few slash commands

Create `.claude/agents/planner.md`, `.claude/commands/checkpoint.md`, `.claude/commands/end-session.md`, and the two hook shell scripts. The full template content for each lives in **09 — Templates**; copy it from there.

---

## Phase 5: First Session (15–30 minutes)

### 5.1 Pick the prompt

Open `docs/PROMPTS.md`, copy the **Phase 1, Step 1 — Next.js scaffold** prompt to your clipboard.

### 5.2 Start Claude

```bash
cd ~/code/internal-dashboard
claude
```

Paste the prompt as your first message. Claude reads `CLAUDE.md` automatically and then follows your instructions.

### 5.3 Work through it

- Claude will likely propose running `pnpm create next-app .` or generating the files manually. Pick whichever matches your preference.
- Watch the hooks fire on each Write/Edit. If `post-write-validate.sh` complains, fix the issue before moving on.
- When Claude reports that lint and typecheck pass, sanity-check by running them yourself in another terminal.

### 5.4 /checkpoint mid-session

Halfway through, run `/checkpoint`. This appends a snapshot to `docs/PROGRESS.md` so if something blows up you don't lose state. Output looks like:

```markdown
## 2026-04-07 16:42 — Checkpoint

- Next.js installed, app router enabled
- Biome configured
- TODO: wire Tailwind v4
```

### 5.5 /end-session

When you're done, run `/end-session`. It will:

1. Update `docs/PROGRESS.md` with a final entry
2. Suggest the next session's starting prompt
3. Print a summary of files changed

### 5.6 Commit

```bash
git add .
git status                  # double-check no .env or settings.local.json
git commit -m "feat: Phase 1 Step 1 — Next.js scaffold"
```

---

## Phase 6: Verification (5 minutes)

Run through this checklist before closing the laptop:

- [ ] `git status` is clean (or only contains intentional WIP)
- [ ] `docs/PROGRESS.md` reflects the session you just did
- [ ] The next session's prompt exists in `docs/PROMPTS.md`
- [ ] No secrets in committed files (`git grep -i "secret\|token\|password"`)
- [ ] `.claude/settings.local.json` is in `.gitignore` and not staged
- [ ] CI (if you set it up) passes locally: `pnpm lint && pnpm typecheck && pnpm test`

If any item fails, fix it before stopping. The point of ECC is that **the next session starts in a known-good state**.

---

## Common New-Project Issues and Fixes

### "Claude wants to install global packages"
Edit `.claude/settings.json` and add a deny rule for `Bash(npm install -g:*)` and `Bash(pnpm add -g:*)`.

### "Hooks aren't firing"
Make sure the hook scripts are executable: `chmod +x .claude/hooks/*.sh`. Check the Claude Code logs (`~/.claude/logs/`) for hook errors.

### "Claude keeps re-reading the same files"
Your `CLAUDE.md` is too vague. Add a `## Project Structure` tree so Claude knows where things live without exploring.

### "Claude generates code that doesn't match my conventions"
Add a `## Conventions` section to `CLAUDE.md` with explicit rules: file naming, import style, error handling pattern, test layout.

### "I forgot what I was doing between sessions"
You skipped `/end-session`. Always run it. The 30 seconds it costs saves 15 minutes of re-orientation.

### "Tests pass but I don't trust them"
Open `tests/` and read three at random. If you can't tell what they assert, refactor for clarity. Tests are documentation.

---

## What You Have Now

After this walkthrough, your `internal-dashboard` repo contains:

- A working Next.js scaffold
- A `CLAUDE.md` Claude understands
- A `docs/` folder that captures plan, progress, and decisions
- A `.claude/` folder with safety hooks and at least one custom slash command
- A clean git history with one meaningful commit
- A clear next-step prompt in `docs/PROMPTS.md`

That is the foundation. Every subsequent session is just **read PROGRESS, copy PROMPT, work, /end-session, commit**. The work compounds because the project never forgets what it knows.

Move on to **04 — Adding ECC to an Existing Repository** if you want to retrofit this same approach onto a codebase that already exists.
