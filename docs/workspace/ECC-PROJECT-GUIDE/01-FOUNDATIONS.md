# 01 — Foundations: What ECC Is and Why It Matters

> The ground floor. Read this before anything else in the guide. By the end, you should be able to explain ECC to a coworker in two minutes and know exactly what problem it solves.

---

## 1. Start with Claude Code (Not the Model)

Before we can talk about ECC, we need to be precise about what "Claude Code" actually is, because the name gets confused with three different things:

| Name | What It Is | Where It Lives |
|------|------------|----------------|
| **Claude (the model)** | The underlying LLM (Opus, Sonnet, Haiku) | Anthropic's servers |
| **Claude API / SDK** | Programmatic access to the model | Your code, via HTTP or SDK libraries |
| **Claude Code (CLI)** | A terminal app that wraps the model with tools | Your laptop, run as `claude` in a shell |

**Claude Code** is the third one. It's a command-line tool from Anthropic. You install it once with `npm i -g @anthropic-ai/claude-code`, then you run `claude` inside any project directory and you get an interactive REPL that can read files, edit files, run shell commands, search the web, and execute multi-step tasks. It is to Claude what `git` is to a Git server: a local client that gives you superpowers over a remote service.

The important properties of Claude Code:

1. **It runs on your machine.** Files it reads and edits are your real files, not sandbox copies.
2. **It is stateful within a session, stateless between sessions.** When you close the terminal, the model forgets everything unless you wrote it down somewhere on disk.
3. **It is extensible.** You can add agents, skills, hooks, commands, MCP servers, and rules to change what it knows and how it behaves.
4. **It reads `CLAUDE.md` automatically.** Any file named `CLAUDE.md` in your project root (or in `~/.claude/CLAUDE.md` globally) is loaded into context at session start. This is the single biggest lever you have for shaping behavior.

That last point — the auto-read CLAUDE.md — is the seed crystal that the entire ECC philosophy grows from.

---

## 2. So What Is ECC?

**ECC = Everything Claude Code.** It is a curated, opinionated bundle that you install into `~/.claude/` to give Claude Code a much bigger toolbox out of the box. Specifically, ECC ships:

- **30 agents** — specialist subagents you can delegate to (planner, code-reviewer, security-reviewer, tdd-guide, build-error-resolver, etc.)
- **53 skills** — auto-activated knowledge packs the model loads when relevant (Python patterns, Rust testing, Django verification, etc.)
- **62 commands** — slash commands like `/tdd`, `/plan`, `/code-review`, `/learn`, `/save-session`
- **27 hooks** — deterministic trigger-based scripts (PreToolUse, PostToolUse, SessionStart, Stop) that run regardless of what the model "decides"
- **65 rules** — always-loaded guidelines on coding style, security, testing, and git workflow

Built by **Affaan Mustafa**, version **1.9.0**, MIT licensed. The repo lives at `everything-claude-code` and you install it with one command:

```bash
./install.sh --profile developer
```

That command copies the curated content into `~/.claude/` so that *every* Claude Code session on your machine, in any project, gets the upgraded baseline.

In one sentence: **ECC is to Claude Code what oh-my-zsh is to zsh — a community-curated bundle of plugins, themes, and conventions that turns a barebones tool into a full development environment.**

---

## 3. Why ECC Exists (The Real Problems It Solves)

If you have used Claude Code (or any LLM coding assistant) for more than a week, you have hit these walls:

### Problem 1: Amnesia

You spend an hour explaining the architecture, decisions, constraints, and gotchas of your project. The session ends. Tomorrow you open a new session and have to do it all over again. Multiply by 200 working days a year and the waste is enormous.

**ECC's answer:** externalize memory to files. `CLAUDE.md` is auto-loaded. `PROGRESS.md` records what was done. The `save-session` and `resume-session` commands serialize and rehydrate state. The `continuous-learning` skill turns one-off insights into permanent skills.

### Problem 2: Repetition

You tell the model "use TDD," "80% coverage," "no hardcoded secrets," "match our existing style," "run the linter after every change" — and you tell it again on the next task, and the next, and the next.

**ECC's answer:** `rules/` files load automatically and contain those instructions once, forever. Hooks enforce the linter run *deterministically* (the model cannot forget to run it because the harness runs it). Skills like `tdd-workflow` and `coding-standards` carry the conventions across sessions.

### Problem 3: Inconsistent Quality

One day the model writes pristine code with proper error handling. The next day it ships a bug because it skipped tests. Without guardrails, quality drifts with the prompt.

**ECC's answer:** `code-reviewer`, `security-reviewer`, `tdd-guide`, and `verification-loop` agents run as predictable steps in a workflow. The `quality-gate` command bundles them. You stop relying on whether the model "remembers" to be careful.

### Problem 4: Context Window Pollution

Stuff a 100k-token codebase into the context and the model gets dumber, slower, and more expensive. But if you don't give it enough context, it hallucinates.

**ECC's answer:** delegate to **subagents**. Each agent runs in its own context window, does one focused job, returns a short summary, and the main session never sees the noise. The `iterative-retrieval` skill formalizes this pattern.

### Problem 5: No Safety Net for Destructive Operations

The model can run `rm -rf`, `git reset --hard`, `git push --force`, `DROP TABLE`. By default, nothing stops it.

**ECC's answer:** **hooks**. PreToolUse hooks intercept tool calls *before* they execute and can block them. PostToolUse hooks run formatters, linters, and audit logs. These are deterministic — they execute whether or not the model wants them to.

---

## 4. The 5-Layer Architecture

Everything in ECC fits into one of five layers. Understanding the layers — and what each is good and bad at — is the most important mental model in this guide.

```
+-----------------------------------------------------------+
|  Layer 5: COMMANDS  (slash commands you invoke)           |
|             /tdd  /plan  /code-review  /learn             |
+-----------------------------------------------------------+
|  Layer 4: AGENTS  (subagents with their own context)      |
|     planner, code-reviewer, tdd-guide, security-reviewer  |
+-----------------------------------------------------------+
|  Layer 3: HOOKS  (deterministic shell scripts on events)  |
|     PreToolUse | PostToolUse | SessionStart | Stop        |
+-----------------------------------------------------------+
|  Layer 2: SKILLS  (auto-loaded knowledge packs)           |
|       python-patterns, tdd-workflow, e2e-testing, ...     |
+-----------------------------------------------------------+
|  Layer 1: CLAUDE.md  (project memory, auto-read)          |
|       Project overview, conventions, key paths            |
+-----------------------------------------------------------+
```

Read from bottom to top: each layer builds on what's below.

### Layer 1: `CLAUDE.md` — Project Memory

The foundation. Whenever you launch `claude` in a directory, the CLI walks up the directory tree looking for `CLAUDE.md` and loads any it finds into the system prompt. Global: `~/.claude/CLAUDE.md`. Project: `<repo>/CLAUDE.md`.

**Good for:** project overview, key file paths, command cheatsheets, naming conventions, "always do X" rules, "never do Y" rules.

**Bad for:** anything dynamic, anything secret, anything longer than ~500 lines (it eats your context budget on every session).

### Layer 2: Skills — Auto-Activated Knowledge Packs

A **skill** is a markdown file (`SKILL.md`) plus optional supporting files, stored in `~/.claude/skills/<skill-name>/`. Each skill has a frontmatter description that tells the model when to load it. The harness shows the model the *list* of available skills upfront, but only loads a skill's body when it decides the skill is relevant.

**Good for:** patterns and conventions for specific languages or frameworks, step-by-step recipes for repeatable workflows, reference material that would be wasteful to load every session.

**Bad for:** anything you need *guaranteed* to run (use a hook), anything with side effects (skills are pure text).

Examples shipped with ECC: `python-patterns`, `rust-testing`, `django-verification`, `tdd-workflow`, `e2e-testing`, `database-migrations`.

### Layer 3: Hooks — Deterministic Safety and Automation

A **hook** is a JSON entry in `~/.claude/settings.json` (or a project's `.claude/settings.json`) that wires a shell command to a lifecycle event. When that event fires, the harness runs the command. The model has no say in it.

| Event | When It Fires | Typical Use |
|-------|---------------|-------------|
| `PreToolUse` | Before a tool call executes | Block dangerous commands; require confirmation |
| `PostToolUse` | After a tool call returns | Run formatter/linter; log to audit trail |
| `SessionStart` | New session begins | Load project state; print warnings |
| `Stop` | Session ends or model finishes | Save progress; final verification |

**Good for:** anything you need *guaranteed*. Linters. Formatters. Secret scanners. Audit logs. Blocking `rm -rf /`.

**Bad for:** anything that requires judgment — hooks are dumb scripts. Decisions belong to agents and skills.

### Layer 4: Agents — Subagents with Their Own Context

An **agent** is a markdown file with YAML frontmatter (`name`, `description`, `tools`, `model`) plus a system prompt. When the main session invokes an agent (via the `Task` tool), the harness spawns a new Claude session with that prompt and *only* the listed tools, runs it to completion, and returns its final message back to the parent. The parent sees the result, not the agent's internal back-and-forth.

```
Main session
    |
    +-- delegates --> [planner agent]    \
    |                                     |
    +-- delegates --> [code-reviewer]      >  Each in its own context
    |                                     |
    +-- delegates --> [security-reviewer] /
```

**Good for:** focused, well-scoped work that would otherwise pollute the main context. Code review. Security audit. Implementation planning. Test generation.

**Bad for:** open-ended exploration where you need conversational back-and-forth (the parent only sees one final message).

ECC ships 30 agents. The big ones: `planner`, `architect`, `code-reviewer`, `security-reviewer`, `tdd-guide`, `build-error-resolver`, `e2e-runner`, `refactor-cleaner`, `doc-updater`, plus per-language reviewers (`python-reviewer`, `go-reviewer`, `rust-reviewer`, `kotlin-reviewer`, `cpp-reviewer`).

### Layer 5: Commands — Reusable Workflows You Invoke

A **slash command** is a markdown file in `~/.claude/commands/` (or `<project>/.claude/commands/`). When you type `/<name>` in a session, the harness loads that file's contents as if you typed them. Commands often orchestrate skills, agents, and hooks — they're the "front door" for users.

| Command | What It Does |
|---------|--------------|
| `/tdd` | Forces test-first workflow with the `tdd-guide` agent |
| `/plan` | Restates requirements, assesses risks, drafts an implementation plan |
| `/code-review` | Invokes the code-reviewer agent on recent changes |
| `/build-fix` | Routes to the language-appropriate build error resolver |
| `/learn` | Extracts patterns from this session and offers to save them as skills |
| `/save-session` | Serializes session state to `~/.claude/sessions/` |
| `/resume-session` | Loads the most recent session file |
| `/e2e` | Generates and runs Playwright E2E tests |
| `/quality-gate` | Runs the full pre-merge quality bundle |

**Good for:** anything you do more than twice. If you find yourself typing the same instructions, turn them into a command.

**Bad for:** one-off requests (just type them).

---

## 5. How ECC Differs From Vanilla Claude Code

If you install Claude Code with `npm i -g @anthropic-ai/claude-code` and run it with no extras, you get:

- The model
- A tool set: Read, Write, Edit, Bash, Glob, Grep, WebFetch, WebSearch, Task
- Auto-loading of `CLAUDE.md` if present
- That's it

You do *not* get any preinstalled agents, skills, hooks, commands, or rules. Every project starts from zero. Every session is a blank slate. Every coding standard has to be re-explained.

ECC layers on top:

```
+----------------------------------------+
|              ECC adds:                 |
|  30 agents      62 commands            |
|  53 skills      27 hooks               |
|  65 rules       MCP configs            |
+----------------------------------------+
|       Vanilla Claude Code provides:    |
|  Tools (Read/Write/Edit/Bash/etc)      |
|  CLAUDE.md auto-load                   |
|  Task delegation primitive             |
+----------------------------------------+
|              The model                 |
+----------------------------------------+
```

Importantly, **ECC does not modify the Claude Code binary**. Everything ECC adds lives in `~/.claude/` and uses the official extension points. You can uninstall ECC at any time by deleting those files and Claude Code reverts to vanilla.

---

## 6. The Dual-Layer Model: Global vs Project

Claude Code reads configuration from two locations and merges them. ECC takes full advantage of both.

```
~/.claude/                          <-- GLOBAL (your machine, all projects)
   |- CLAUDE.md
   |- agents/
   |- skills/
   |- commands/
   |- rules/
   |- settings.json
   |- scripts/hooks/

<your-project>/.claude/             <-- PROJECT (this repo only)
   |- agents/        (project-specific subagents)
   |- skills/        (project-specific knowledge)
   |- commands/      (project-specific shortcuts)
   |- rules/         (project-specific guardrails)
   |- settings.json  (project-specific hooks)
<your-project>/CLAUDE.md            <-- project memory, auto-loaded
```

**Rule of thumb:** anything that applies to *every* project goes in `~/.claude/`. Anything specific to *this* repo goes in the repo's own `.claude/` directory and gets committed to git so your teammates get the same setup.

ECC installs to `~/.claude/`. Your repos can still add their own `.claude/` overrides — and when there's a conflict, the project-level wins (specific overrides general, like CSS specificity).

---

## 7. What ECC Is NOT

This matters as much as what it is. ECC is *not*:

- **Magic.** It's a pile of markdown files and shell scripts. If it does something surprising, you can read the code.
- **An AI.** It's the configuration *around* the AI. The intelligence comes from the model. ECC just shapes how that intelligence gets applied.
- **A replacement for thinking.** Bad prompts in, bad code out — even with all the rules and hooks. ECC raises the floor; it does not raise the ceiling.
- **A code generator.** It doesn't write your project for you. It makes Claude Code's existing code-writing more consistent.
- **An auto-pilot.** Hooks are deterministic but small; agents are smart but scoped. You still drive the session.
- **A telemetry product.** Nothing in ECC phones home. The opt-in security hooks (`governance-capture`, `insaits-security-wrapper`) are off by default and only activate with explicit environment variables.
- **A vendor lock-in.** Everything is plain markdown, plain JSON, plain shell. You can read it, edit it, fork it, throw half of it out.

---

## 8. The Philosophy

Three ideas underpin everything in ECC. If you internalize these, the rest of the guide is just implementation detail.

### Idea 1: Externalize Memory to Files

The model has no long-term memory. The only memory you get is files on disk. Therefore: write things down. Aggressively. `CLAUDE.md` for project facts. `PROGRESS.md` for current state. `DECISIONS.md` for architectural choices. `SESSION_NOTES.md` for things you discovered. Skills for patterns you want to reuse. The session that builds great memory is more valuable than the session that writes great code, because the great-code session is reproducible from the memory.

### Idea 2: Focused Sessions Beat Sprawling Ones

A 200k-token context full of half-relevant junk produces worse results than a 20k-token context with exactly the right material. Use subagents to keep the main context clean. End sessions when the goal is met. Start fresh when switching tasks. Compaction is a workaround, not a strategy.

### Idea 3: Determinism Where It Matters

Anything that *must* happen (run the linter, scan for secrets, update PROGRESS.md, never `git push --force` to main) belongs in a hook, not a prompt. The model is allowed to forget. The harness is not.

---

## 9. Glossary

A quick reference for the terminology that recurs throughout this guide.

| Term | Meaning |
|------|---------|
| **Claude Code (CC)** | The CLI tool from Anthropic. Installed as `claude` in your shell. |
| **Harness** | The Claude Code binary itself, distinct from the model. The thing that loads files, runs hooks, calls tools. |
| **CLAUDE.md** | Markdown file auto-loaded into context. Global at `~/.claude/CLAUDE.md`, project at `<repo>/CLAUDE.md`. |
| **PROGRESS.md** | Convention (not built in) for tracking what's been done in a project. ECC commands write to it. |
| **Skill** | An auto-activated knowledge pack. Lives in `~/.claude/skills/<name>/SKILL.md`. |
| **Agent (Subagent)** | A delegated Claude session with its own context, prompt, and tool set. Lives in `~/.claude/agents/<name>.md`. |
| **Hook** | A shell command wired to a lifecycle event in `settings.json`. Runs deterministically. |
| **Command** | A slash command. Lives in `~/.claude/commands/<name>.md`. Invoked with `/<name>`. |
| **MCP (Model Context Protocol)** | A protocol for connecting Claude Code to external services (Gmail, Calendar, GitHub, databases). Configured in `~/.claude/mcp_servers.json`. |
| **Rule** | An always-loaded guideline in `~/.claude/rules/<name>.md`. Like CLAUDE.md but modular. |
| **Profile** | A named install bundle: `core`, `developer`, `security`, `research`, `full`. |
| **Session** | One run of `claude` from start to exit. The unit of context. |
| **Context window** | The model's working memory for a session. Bounded (e.g., 200k or 1M tokens). |
| **Compaction** | Asking the model to summarize earlier context to free up window space. |
| **Tool call** | A structured request from the model to invoke a capability (Read, Edit, Bash, etc.). |
| **System prompt** | The instructions injected by the harness before the conversation begins. Includes CLAUDE.md, rules, skills index. |

---

## 10. A One-Minute Mental Model

If you remember nothing else from this chapter, remember this:

> Claude Code is a stateless terminal assistant. ECC makes it stateful and opinionated by piling **markdown** (skills, rules, commands, agents) and **shell scripts** (hooks) into `~/.claude/`. Markdown shapes what the model knows. Shell scripts shape what the harness enforces. Together they turn a blank-slate session into a project that already knows your conventions, your safety rules, and your workflows.

The next chapter walks through getting all of this installed on your machine.
