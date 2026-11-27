# 06 — The Multi-Session Workflow

> This is the most important document in the ECC Project Guide. If you read only one file, read this one. Everything else in ECC exists to support the workflow described here.

Building a real project with Claude Code is not a single conversation. It is a **series of focused sessions**, each one loading just enough context to make progress on a single goal. The difference between "Claude is amazing" and "Claude is frustrating and forgetful" is almost always whether the developer runs **one 4-hour session** or **four 1-hour sessions with proper handoffs**.

This document explains the multi-session workflow in depth.

---

## Why Multiple Sessions, Not One Long Session

New Claude Code users almost always make the same mistake: they open a terminal, run `claude`, and keep the session going for hours. They treat it like a single long conversation with a human collaborator. It feels productive at first. Then things go wrong.

### Context window fills up

Claude Code has a large context window (roughly 200k tokens on Sonnet, up to 1M on Opus 4.6 with the extended-context flag), but it is not infinite. Every file Claude reads, every tool output, every message you type, and every response Claude generates consumes tokens. A "simple" session where Claude reads a handful of source files, runs tests, inspects logs, and iterates on a fix can easily consume 80k tokens in the first 30 minutes.

Once you cross roughly **70% context utilization**, several things start happening:

- Claude begins re-reading files it already saw, because earlier content has been pushed out of attention
- Tool calls become slower because the model is processing a huge prompt every turn
- The model forgets decisions made earlier in the session
- Auto-compaction kicks in and summarizes history, losing nuance

### Quality degrades as Claude forgets early decisions

This is subtle and dangerous. Claude doesn't announce "I forgot the schema we agreed on 90 minutes ago." It just silently produces code that contradicts earlier decisions. You spot it when tests fail, or worse, when the bug ships.

The fix is not "remind Claude constantly" — that wastes tokens too. The fix is **short, focused sessions with durable handoffs**.

### Long sessions are slower and more expensive

Every API call in a long session sends the entire prior transcript back to the model. A 100k-token session costs ~5x more per turn than a 20k-token session, and is noticeably slower. Finishing a feature in four 1-hour sessions usually costs **less total money** than one 4-hour session, and produces better code.

### The 2-hour rule

A good rule of thumb: **no single session should exceed two hours**. If you're still working at the two-hour mark, you are in the danger zone. Save your progress, commit, close the session, take a break, and start a fresh one. Your future self will thank you.

---

## The Three Memory Layers (CRITICAL CONCEPT)

Claude Code has **no memory between sessions by default**. When you quit and restart, everything from the previous conversation is gone. To work on a project across many sessions, you must give Claude persistent memory yourself. ECC uses three layers:

```
┌───────────────────────────────────────────────────────────────┐
│ Layer 1: CLAUDE.md                                            │
│ Permanent project facts. Auto-read every session.             │
│ Rarely changes. Things like: stack, conventions, constraints. │
└───────────────────────────────────────────────────────────────┘
                            ▲
                            │ auto-loaded
                            │
┌───────────────────────────────────────────────────────────────┐
│ Layer 2: docs/PROGRESS.md                                     │
│ Running session log. Read on demand via a prompt.             │
│ Updated every session. Things like: what happened, blockers.  │
└───────────────────────────────────────────────────────────────┘
                            ▲
                            │ manually requested
                            │
┌───────────────────────────────────────────────────────────────┐
│ Layer 3: git log                                              │
│ Code history. Inspectable via `git log`, `git diff`.          │
│ Updated per commit. Things like: what code changed and why.   │
└───────────────────────────────────────────────────────────────┘
```

### Layer 1: CLAUDE.md — permanent facts

`CLAUDE.md` is the file Claude Code automatically reads at the start of every session. It should contain information that is **true for the whole project, forever**, such as:

- Project purpose in one paragraph
- Tech stack and versions
- Directory structure
- Coding conventions you always follow
- Commands for running tests, linting, building
- Deployment targets
- Non-obvious constraints

**It should not contain transient information** like "currently debugging auth issue" or "next I need to add pagination." Those belong in `PROGRESS.md`.

### Layer 2: docs/PROGRESS.md — running log

This is the session bridge. Every time you end a session, you (or the `/end-session` command) append a session entry. Every time you start a new session, you ask Claude to read this file. The result: each new session begins with full knowledge of what the last session did, without wasting context on old code.

### Layer 3: git log — code history

Often overlooked. `git log --oneline -20` and `git diff HEAD~5` give Claude precise, structured knowledge of what changed recently. When Claude needs to know "what did we do in the last session?" the answer is sometimes best read from git, not from `PROGRESS.md`.

---

## Files That Bridge Sessions

A well-configured ECC project has five files that bridge sessions:

| File | Purpose | Update frequency |
|---|---|---|
| `CLAUDE.md` | Permanent facts, auto-read | Rarely (once per major change) |
| `docs/PROGRESS.md` | Running session log | Every session |
| `docs/DECISIONS.md` | Decision log | When you make a choice |
| `docs/SESSION-PLAN.md` | Master plan | Once, updated at phase boundaries |
| `docs/PROMPTS.md` | Copy-paste session starters | When a new pattern emerges |

### CLAUDE.md

Auto-loaded. Contains **permanent facts only**.

### docs/PROGRESS.md

The single most important file for multi-session workflows. Structure shown below.

### docs/DECISIONS.md

A lightweight architectural decision record (ADR). Every time you decide "we're using Postgres, not MySQL" or "we're going with REST, not GraphQL," add an entry. This prevents re-litigating decisions in future sessions.

### docs/SESSION-PLAN.md

The master plan, written at the start of the project. Something like:

```
Phase 1: Project scaffold (1-2 sessions)
Phase 2: Auth (2-3 sessions)
Phase 3: Core CRUD (3-4 sessions)
Phase 4: UI polish (2 sessions)
Phase 5: Deploy (1 session)
```

### docs/PROMPTS.md

Copy-paste session-start prompts. See below.

---

## The Session Cycle (Step by Step)

### Step 1: Pre-session prep

Before running `claude`:

```bash
cd ~/projects/my-project
git pull --rebase
cat docs/PROGRESS.md  # or open in editor
```

Read the last session entry. Remind yourself of where you left off. **Decide on exactly one goal** for this session.

### Step 2: Open Claude Code

```bash
cd ~/projects/my-project
claude
```

### Step 3: Paste session start prompt

Do **not** type `"continue"` or `"pick up where we left off"`. Claude has no idea where you left off. Paste a structured prompt:

```
Continue work on <project-name>.

1. Read CLAUDE.md for project facts.
2. Read docs/PROGRESS.md to understand where we are.
3. Goal for this session: <ONE specific goal>.

Do not start coding until you have confirmed the goal and outlined
a plan.
```

`docs/PROMPTS.md` should contain ready-to-use variants for common session types (feature, bug fix, refactor, deploy).

### Step 4: Claude reads context

Claude auto-reads `CLAUDE.md`, then follows your instruction to read `PROGRESS.md`. It now has a surprisingly complete picture of the project without burning context on source code it doesn't need.

### Step 5: Work on the goal

One goal. Don't drift. If you notice a bug in a file Claude touches, write it down somewhere and address it next session. Scope creep is the enemy of good session hygiene.

### Step 6: Mid-session checkpoint (CRITICAL)

This is the step most new users skip, and it's the difference between a smooth multi-session project and a nightmare.

After every **significant step**, run:

```
/checkpoint
```

This appends a short entry to `PROGRESS.md` describing what was just completed, without ending the session. Why do this mid-session?

- If Claude crashes, you don't lose the progress log
- If the session runs long, the crucial information is durably stored
- You build up a granular record of the session as you go

### Step 7: Hit a stopping point

Natural stopping points:

- The goal is complete
- You hit a blocker that needs research or another person
- You're running out of time
- You've been working for 90+ minutes and quality is degrading

### Step 8: End session

Run:

```
/end-session
```

This command (installed from ECC, defined in `.claude/commands/end-session.md`) does several things:

1. Appends a full session summary to `PROGRESS.md`
2. Writes the **next session start prompt** to the bottom of `PROGRESS.md`
3. Reminds you to commit
4. Optionally updates `DECISIONS.md` and `CLAUDE.md` if anything permanent changed

### Step 9: Commit and close

```bash
git add -A
git commit -m "feat: add user login flow"
git push
```

Then in Claude:

```
/exit
```

You're done. The next session begins fresh, with full context, ready to go.

---

## The Reminder System Explained

ECC's reference project `k3s-install/` (and any project that copies its pattern) includes two sections in `CLAUDE.md` that transform the workflow:

### Mid-Session Checkpoint section

Something like:

```markdown
## Mid-Session Checkpoint

After completing any significant step, proactively remind the user:
"We just finished <X>. Want me to /checkpoint before we continue?"

Trigger phrases: "ok done", "that worked", "moving on", "next".
```

Claude reads this at session start and proactively offers checkpoints. You don't have to remember.

### Session End Protocol section

```markdown
## Session End Protocol

When the user indicates the session is wrapping up, run /end-session
to save state and generate the next-session prompt.

Trigger phrases: "thanks", "let's commit", "I'm done", "that's it for today".
Also trigger if session has been running >90 minutes.
```

The combination of these two sections means Claude proactively manages session hygiene **for you**. You can focus on the work.

---

## Long Session Survival Guide

Sometimes you have to go long. Here's how to survive:

```
0-30 min:    Productive. Full context. Normal pace.
             → No special action needed.

30-60 min:   Still good. Consider a /checkpoint if you've finished
             a discrete step.
             → /checkpoint after each completed step.

60-90 min:   Warning zone. Context is filling. Claude may start
             re-reading files.
             → /checkpoint after EVERY step. No exceptions.
             → Avoid starting new exploration.

90-120 min:  Danger zone. Quality is degrading.
             → /checkpoint
             → /compact (only AFTER a checkpoint!)
             → Finish the current step and STOP.

120+ min:    Stop. Commit. End session. Start fresh tomorrow.
             → Anything after 2 hours is working against you.
```

**Critical rule**: never run `/compact` without a `/checkpoint` first. Compaction summarizes history, which may lose details. Your `PROGRESS.md` entry is durable; the compacted context is not.

---

## PROGRESS.md Structure

Here is the complete template. Copy this into `docs/PROGRESS.md` at project start.

```markdown
# Progress Log

## Current Phase

**Phase 2: Auth** (started 2026-03-30)

## Last Updated

2026-04-07 by Alice, session 7

## Phase Overview

- [x] Phase 1: Project scaffold
- [ ] Phase 2: Auth
  - [x] User model
  - [x] Password hashing
  - [ ] Login endpoint
  - [ ] Session cookies
  - [ ] Logout
- [ ] Phase 3: Core CRUD
- [ ] Phase 4: UI polish
- [ ] Phase 5: Deploy

---

## Session Log

### Session 7 — 2026-04-07

**Goal:** Implement login endpoint with bcrypt password check.

**Result:** PARTIAL

**Completed:**
- Added `POST /login` route
- Wired bcrypt.compare against stored hash
- Basic happy-path test passing

**Blockers:**
- Rate limiting library choice unresolved (express-rate-limit vs
  custom Redis-backed). Need to decide before session 8.

**Decisions:**
- Passwords hashed with bcrypt cost factor 12 (see DECISIONS.md #4)

**Files modified:**
- src/routes/auth.ts
- src/lib/hash.ts
- tests/auth.test.ts

**Next session goal:**
Pick rate limiting strategy, implement it, add tests for lockout.

---

### Session 6 — 2026-04-05

**Goal:** Password hashing utility.

**Result:** SUCCESS

**Completed:**
- bcrypt wrapper with configurable cost
- Unit tests for hash + verify
- Added to user creation flow

**Files modified:**
- src/lib/hash.ts
- src/models/user.ts
- tests/hash.test.ts

**Next session goal:**
Implement POST /login endpoint.

---

## Next Session Start Prompt

Paste this when opening the next Claude Code session:

> Continue work on my-project, Phase 2 Auth.
>
> 1. Read CLAUDE.md for project facts.
> 2. Read docs/PROGRESS.md — we are on session 8.
> 3. Goal: Pick a rate-limiting strategy (express-rate-limit vs
>    custom Redis), implement it on POST /login, add tests for
>    lockout after 5 failed attempts.
> 4. Do not start coding until you have confirmed the goal and
>    outlined a plan.
```

---

## CLAUDE.md vs PROGRESS.md Decision Tree

When new information arrives, where does it go?

```
New piece of info
       │
       ▼
Is it a permanent fact about the project?
(stack, convention, constraint, command)
       │
    ┌──┴──┐
   YES    NO
    │      │
    ▼      ▼
 CLAUDE.md  Is it a decision between options?
            │
         ┌──┴──┐
        YES    NO
         │      │
         ▼      ▼
   DECISIONS.md  Is it "what happened today"?
                 │
              ┌──┴──┐
             YES    NO
              │      │
              ▼      ▼
         PROGRESS.md  SESSION-PLAN.md (plan change)
```

### Examples

| Info | Where |
|---|---|
| "The production DB IP is now 10.0.2.5" | `CLAUDE.md` |
| "We just installed nginx on the server" | `PROGRESS.md` |
| "We decided to use Postgres over MySQL" | `DECISIONS.md` |
| "We always use conventional commits now" | `CLAUDE.md` |
| "Today's session was about auth" | `PROGRESS.md` |
| "The Phase 3 plan changed to include caching" | `SESSION-PLAN.md` |
| "We're blocked on vendor response" | `PROGRESS.md` |
| "API base URL is /api/v2" | `CLAUDE.md` |

---

## Auto-read vs Manual-read

| File | How Claude loads it |
|---|---|
| `CLAUDE.md` | **Auto-read** every session, no action needed |
| `docs/PROGRESS.md` | **Manual** — only read when you tell Claude to |
| `docs/DECISIONS.md` | **Manual** — read when relevant to current task |
| `docs/SESSION-PLAN.md` | **Manual** — read at phase boundaries |

This is why your session start prompt must **explicitly say "read docs/PROGRESS.md"**. Claude will not read it on its own.

---

## Anti-patterns

Things to avoid:

### "I'll remember what to write in PROGRESS.md"
You won't. Write to the file as you go. `/checkpoint` exists for this reason.

### Letting one session run for 4 hours
Quality degrades after 2 hours. Stop, commit, restart.

### Not committing between sessions
If Claude crashes or your laptop reboots, uncommitted work is lost and `PROGRESS.md` is ahead of `git log`. Always commit at session end.

### Trusting Claude to remember across sessions
Claude cannot remember. Across sessions, Claude only knows what you put in files it reads. Trust files, not the model.

### Putting active tasks in CLAUDE.md
`CLAUDE.md` is for permanent facts. Tasks go in `PROGRESS.md`. If you put tasks in `CLAUDE.md`, you'll forget to remove them and Claude will be confused about what's done.

### Saying "continue" without context
Every session starts cold. "Continue" tells Claude nothing. Paste a full start prompt every time.

### Running /compact without /checkpoint first
`/compact` summarizes the session history, which can lose detail. If you haven't checkpointed, you've lost that detail. Always checkpoint first.

### Editing CLAUDE.md mid-session without telling Claude
If you change `CLAUDE.md` during a session, Claude is still operating on the version it read at session start. Either tell Claude to re-read it, or wait until the next session.

---

## Concrete Workflow Examples

### Example 1: Solo developer, 1-week project

A solo dev building a CLI tool over a week.

```
Day 1 (90 min)  — Session 1: scaffold, CLAUDE.md, first commands
Day 2 (60 min)  — Session 2: config file parsing
Day 3 (90 min)  — Session 3: main command logic
Day 4 (60 min)  — Session 4: error handling and retries
Day 5 (60 min)  — Session 5: tests and coverage
Day 6 (45 min)  — Session 6: docs and README
Day 7 (30 min)  — Session 7: publish to npm
```

Each session starts with `git pull`, reads `PROGRESS.md`, does one thing, ends with `/end-session` and commit. Total: ~7 hours of Claude time, spread across a week. The code quality and architectural consistency are **much higher** than a single 7-hour marathon session would produce.

### Example 2: Team developer, 3-month project

Three developers building a web app over 12 weeks.

```
Week 1:   Shared SESSION-PLAN.md, per-dev feature branches
Weeks 2-10: Each dev runs ~3-5 sessions per week on their branch
          PROGRESS.md is per-branch (merged carefully)
          DECISIONS.md is shared, updated via PR
Week 11:  Integration sessions, lots of checkpoints
Week 12:  Deploy, post-deploy fixes
```

Key team rules:

- `CLAUDE.md`, `DECISIONS.md`, `SESSION-PLAN.md` are **committed to main**
- `PROGRESS.md` lives on feature branches, merged on PR close
- `.claude/settings.local.json` is gitignored
- `.claude/settings.json` is committed (team-wide allowed tools)

### Example 3: Cross-machine workflow (laptop + desktop)

You work on a desktop at home and a laptop on the road.

**Before leaving the desktop:**

```bash
/end-session
git add -A
git commit -m "wip: save state for cross-machine handoff"
git push
```

**On the laptop:**

```bash
git pull --rebase
cd ~/projects/my-project
claude
```

Paste the "Next Session Start Prompt" from the bottom of `PROGRESS.md`. Claude loads the exact state. You continue as if you never left.

**Tip**: keep a `CLAUDE.local.md` (gitignored) for machine-specific facts like local paths, local DB credentials, which ports are free. Claude Code reads both `CLAUDE.md` and `CLAUDE.local.md` if present.

---

## The TL;DR

- Don't run one long session. Run many short ones.
- Context lives in `CLAUDE.md` (permanent) and `PROGRESS.md` (running log).
- Start every session with a structured prompt that tells Claude to read both.
- `/checkpoint` after every significant step in long sessions.
- `/end-session` at the end to write the next start prompt.
- Commit after every session. Always.
- 2-hour rule. Don't exceed it.
- Trust files, not the model.

If you do these things, Claude Code becomes a reliable long-term collaborator on a real project. If you don't, it becomes a clever but forgetful intern.

See also:
- [10-CHECKLISTS.md](./10-CHECKLISTS.md) for actionable checklists per phase
- [11-TROUBLESHOOTING.md](./11-TROUBLESHOOTING.md) when things go wrong
