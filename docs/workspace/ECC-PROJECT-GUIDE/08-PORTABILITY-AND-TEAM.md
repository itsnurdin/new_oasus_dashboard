# 08 — Portability: Cross-Machine and Team Workflows

A solo dev on a single machine can get away with a lot of shortcuts: shell history remembers context, muscle memory fills in the gaps, open editor tabs serve as a poor-man's task list. The moment you add a second machine, a second person, or a CI runner, those shortcuts break. This chapter is about building a Claude Code setup that survives those transitions.

The central question is: **if you walked away from this project for three weeks and came back on a different machine with no memory of what you were doing, could you resume in five minutes?** If the answer is no, this chapter is for you.

---

## The Portability Problem

Four facts make portability hard:

1. **Claude has no memory across sessions.** Every new conversation starts from zero. The only state is what you put in files.
2. **`~/.claude/` is per-machine, not per-project.** Your global ECC install is not shared; teammates have their own.
3. **Different teammates have different ECC versions.** One has the latest skills, another is six months behind.
4. **CI/CD environments don't have ECC at all.** Runners are ephemeral and lean.

If you rely on muscle memory, hand-wavy "I'll remember where I left off", or custom shortcuts that only exist in your `~/.claude/`, none of it travels. The work comes to a halt the moment any of those four assumptions breaks.

---

## The Solution: Self-Sufficient `.claude/` + ECC On Top

The core principle:

> **Everything the project needs lives in the project's `.claude/`. ECC provides bonus capability when present, but is never required.**

Concretely, this means:

- The project's custom agents live in `<project>/.claude/agents/`.
- The project's custom commands live in `<project>/.claude/commands/`.
- The project's custom skills live in `<project>/.claude/skills/`.
- Hooks the project depends on are scripted in `<project>/.claude/hooks/` and wired in `<project>/.claude/settings.json`.
- `CLAUDE.md` documents everything needed to work on the project.
- `PROGRESS.md` documents what was done last and what is next.

When ECC is installed globally, you additionally get 30 agents, 53 skills, 62 commands, and 27 hooks for free — but the project does not assume their presence.

### Two Modes of Operation

| Mode                                   | Project works | Bonus capability     |
| -------------------------------------- | ------------- | -------------------- |
| Project `.claude/` only                | Yes           | None (pure project)  |
| Project `.claude/` + ECC global        | Yes           | Full ECC arsenal     |

Both modes yield a working session. The second mode is richer.

---

## Scenario A: Same Person, Two Machines

You have a Mac at the office and a Mac at home. Both have ECC installed. You switch between them throughout the week.

### Workflow

**End of Monday at the office**

1. In Claude: `/checkpoint` or `/end-session`.
2. The command updates `PROGRESS.md` with:
   - What was just done
   - What is in flight (files edited but not committed)
   - What the next session should do
   - Any open decisions
3. Commit: `git add -A && git commit -m "wip: end of Monday session"`.
4. Push: `git push`.

**Tuesday morning at home**

1. `git pull`.
2. `claude` (open Claude in the project).
3. Read `PROGRESS.md`, or paste the start prompt from `PROMPTS.md`:

   ```
   Read PROGRESS.md and CLAUDE.md, then tell me what the next three
   actions are. Wait for my confirmation before making any changes.
   ```

4. Claude loads the full context in under 30 seconds and you keep going.

### What Makes This Work

- `PROGRESS.md` is the session bridge. It is the only file that needs to be fresh.
- Git is the source of truth. Anything not committed is lost.
- Both machines have identical `.claude/` folders because it is committed.

---

## Scenario B: Same Person, New Machine (No ECC Yet)

You just got a new laptop. You have not installed ECC yet. You need to work on the project now.

### Workflow

1. `git clone <repo>`.
2. `cd <repo>`.
3. `claude`.
4. Everything in `<project>/.claude/` is loaded automatically:
   - Project agents, commands, skills, hooks all work.
   - `settings.json` permissions are enforced.
   - `CLAUDE.md` is loaded.
5. Paste the start prompt. Resume.

### What You Miss (Temporarily)

Without ECC installed globally, you do not have access to:

- The 30 global agents (planner, tdd-guide, etc.)
- The 53 global skills
- The 62 global commands (`/tdd`, `/plan`, `/e2e`, etc.)
- Any global hooks

You can still work. You just do not get the bonus capabilities. Install ECC later (`./install.sh` or whatever method you prefer) and the bonuses appear.

### Key Invariant

**The project must not break without ECC.** If a project command references `@planner` (a global agent), that command should fall back gracefully or should include a project-local `planner.md` copy.

---

## Scenario C: Onboarding a Teammate

A new teammate joins. They clone the repo. They may or may not have ECC installed.

### Their First Five Minutes

1. `git clone <repo>`.
2. Read the project README and CLAUDE.md.
3. `claude`.
4. Paste the onboarding prompt from `PROMPTS.md`:

   ```
   You are onboarding me to this project. Read CLAUDE.md, PROGRESS.md,
   and .claude/README.md. Then give me a 10-bullet tour of:
   - What this project does
   - How the codebase is organized
   - The development workflow
   - Which /commands are available
   - Which agents I can invoke
   - What PROGRESS.md is currently tracking
   - What the top 3 gotchas are
   Wait for questions before suggesting any actions.
   ```

5. Claude walks them through the project in 2-3 minutes.
6. They paste the start prompt and begin working.

### The Payoff

Onboarding that used to take a half-day ("let me show you around the codebase") now takes ten minutes because the tour is in git.

---

## Scenario D: CI/CD Pipelines

A GitHub Actions runner has no `~/.claude/`. It does not even have `claude` installed. But you want to use the project's automation.

### What Works in CI

Anything in `.claude/` that is a plain script can run without Claude:

- `.claude/hooks/*.sh` — call them directly from the workflow.
- `.claude/commands/*.md` — if they document a shell script, run the script.

### What Does Not Work in CI

- Agents (require Claude).
- Skills (require Claude).
- Slash commands that rely on Claude's judgment.

### Hybrid Approach

Use hooks and scripts for the deterministic parts; use Claude for the judgment parts.

Example GitHub Action snippet:

```yaml
- name: Validate manifests
  run: bash .claude/hooks/post-write-validate.sh

- name: Run tests
  run: npm test

- name: Run Claude review (optional)
  if: github.event_name == 'pull_request'
  run: |
    # assuming claude CLI is installed in CI
    claude --non-interactive \
      --prompt "Run @code-reviewer on the diff and output JSON"
```

---

## Scenario E: Pair Programming on the Same Machine

Two devs share a machine (rare but it happens — interviews, workshops, bootcamps).

### The Split

- `settings.json` — shared, team-wide permissions.
- `settings.local.json` — per-user personal overrides. Gitignored.
- `CLAUDE.md` — shared project instructions.
- `CLAUDE.local.md` — private notes. Gitignored.

Both devs use the same `~/.claude/` (same OS user) but keep their personal tweaks in the `.local` files. Committed files stay clean.

---

## Cross-Platform Considerations

### macOS, Linux, Windows (WSL)

ECC and project `.claude/` folders are designed to work on all three. The caveats:

| Topic              | macOS / Linux                 | Windows (WSL)          | Windows (native)       |
| ------------------ | ----------------------------- | ---------------------- | ---------------------- |
| Path separators    | `/`                           | `/`                    | `\` (avoid)            |
| Shell              | bash/zsh                      | bash/zsh               | PowerShell (not ideal) |
| Hook scripts       | `.sh` with `chmod +x`         | `.sh` with `chmod +x`  | `.ps1` or `.cmd`       |
| Line endings       | LF                            | LF                     | CRLF (configure git)   |
| `~/.claude/`       | `/Users/<name>/.claude`       | `/home/<name>/.claude` | `%USERPROFILE%/.claude`|

**Recommendation**: write hook scripts in bash and run Claude inside WSL on Windows. Cross-platform Node.js scripts work everywhere but are heavier.

### Line Endings

Git can silently replace LF with CRLF on Windows, which breaks bash scripts. Add to `.gitattributes`:

```
*.sh text eol=lf
.claude/hooks/*.sh text eol=lf
```

### Hook Executability

Git preserves the executable bit. If it gets lost:

```bash
chmod +x .claude/hooks/*.sh
git update-index --chmod=+x .claude/hooks/*.sh
```

---

## Sync Strategies

### Git is the Source of Truth

Anything not committed does not exist. Get into the habit:

- Commit before leaving your desk.
- Pull before starting a session.
- Push at the end of every session (not just at the end of the day).

### `PROGRESS.md` is the Session Bridge

`PROGRESS.md` is a short, structured file that answers:

- What was just completed?
- What is in flight (edited but not done)?
- What is the next step?
- Any open questions or decisions?

It is updated by `/checkpoint` or `/end-session` commands. It is committed. It is the file Claude reads first in any new session.

### Commit Before Switching Machines

A typical end-of-session sequence:

```bash
/end-session          # updates PROGRESS.md
git add -A
git commit -m "wip: session end $(date +%Y-%m-%d)"
git push
```

### Pull Before Starting

A typical start-of-session sequence:

```bash
git pull
claude
# paste start prompt from PROMPTS.md
```

---

## Conflict Resolution

### Two Teammates Working on the Same Files

Same as any git conflict: resolve manually, commit, push. Nothing Claude-specific.

### `PROGRESS.md` Merge Conflict

This is common in active teams. Strategies:

1. **Prefer the latest timestamp.** If both updates are recent, keep both sections.
2. **Section-based merge.** `PROGRESS.md` should have clear sections (Done / In Flight / Next / Questions). Merge each section independently.
3. **Ask Claude.** Paste both versions and ask: "Merge these PROGRESS.md files without losing any information."

Example merged `PROGRESS.md`:

```markdown
# PROGRESS

## Done (2026-04-07)
- [Alice] Added postgres patterns skill
- [Bob] Fixed the failing migration test

## In Flight
- [Alice] Database reviewer agent — draft at .claude/agents/database-reviewer.md
- [Bob] None

## Next Session
1. Alice: finish database-reviewer and test on the last 3 migrations
2. Bob: wire the reviewer into /db-migrate

## Open Questions
- Should the reviewer block on MEDIUM issues or just warn?
```

### Preventing Conflicts

- Use initials or names on `PROGRESS.md` entries.
- `/checkpoint` frequently — smaller commits means smaller conflicts.
- Agree on who owns which parts of the project.

---

## Self-Sufficiency Checklist

Before calling a project portable, walk through this checklist:

- [ ] Does `.claude/` contain every agent the project's workflows reference?
- [ ] Does `.claude/` contain every command the project's workflows reference?
- [ ] Does `.claude/` contain every skill the project's workflows reference?
- [ ] Are all hooks wired in `settings.json` (not relying on global ECC hooks)?
- [ ] Is `.mcp.json` committed with every MCP the project needs?
- [ ] Are required environment variables documented in `CLAUDE.md`?
- [ ] Does `.gitignore` protect `settings.local.json`, `CLAUDE.local.md`, and any credentials?
- [ ] Is `PROGRESS.md` fresh (updated within the last session)?
- [ ] Does `CLAUDE.md` explain how to run tests, build, deploy?
- [ ] Is there a `PROMPTS.md` with paste-ready session start prompts?
- [ ] Can a teammate clone, open, and resume work in under 10 minutes?

If any box is unchecked, the project is not yet portable.

---

## When to Stick With ECC-Only (No Project `.claude/`)

Not every project needs a custom `.claude/` folder. Skip it if:

- You are a solo dev on a single machine.
- The project uses a completely standard stack (generic web app with React + Express).
- You do not need deterministic behavior (no production deploys, no regulated data).
- You do not have custom workflows — `/tdd`, `/plan`, `/code-review` from ECC are enough.

In this mode, everything happens in `~/.claude/`. The project is just source code. When you outgrow this, add `.claude/` to the project without removing anything from `~/.claude/`.

---

## When to Use Project `.claude/` (With or Without ECC)

Create a project `.claude/` folder when:

- **Team collaboration.** Other people will use Claude on this codebase.
- **Multi-machine work.** You hop between laptops.
- **Specialized domain.** k3s, embedded firmware, ML training, trading systems — places where generic ECC knowledge is not enough.
- **Deterministic behavior required.** Hooks must fire the same way for everyone.
- **CI/CD integration.** Automation needs the same scripts Claude uses.
- **Regulated environment.** You need audit trails and locked-down permissions.
- **Long-running project.** A project that lives more than 3 months will accumulate custom knowledge worth codifying.

---

## Comparison: ECC-Only vs Project `.claude/` vs Both

| Capability                          | ECC Only  | Project Only | Both           |
| ----------------------------------- | --------- | ------------ | -------------- |
| Works on a clean machine            | No        | Yes          | Yes            |
| Works in CI                         | No        | Partial      | Partial        |
| Shares with teammates               | No        | Yes          | Yes            |
| Generic coding help (`/tdd`, etc.)  | Yes       | No (unless copied) | Yes        |
| Project-specific agents             | No        | Yes          | Yes            |
| Custom hooks for the project        | No        | Yes          | Yes            |
| Enforces team-wide guardrails       | No        | Yes          | Yes            |
| Per-user customization              | Yes       | Yes (local)  | Yes            |
| Travels with the repo               | No        | Yes          | Partial (global does not) |
| Zero-setup for new teammates        | No        | Yes          | Yes            |

---

## Decision Tree: Which Mode Should This Project Use?

```
            Is this project used by more than one person?
                               |
                 +-------------+-------------+
                 |                           |
                YES                          NO
                 |                           |
                 v                           v
           Project .claude/          Do you use >1 machine?
           (required)                       |
                 |                  +-------+-------+
                 |                  |               |
                 |                 YES              NO
                 |                  |               |
                 |                  v               v
                 |           Project .claude/   Is the project
                 |           (recommended)      > 3 months old?
                 |                                   |
                 |                         +---------+---------+
                 |                         |                   |
                 |                        YES                  NO
                 |                         |                   |
                 |                         v                   v
                 |                  Project .claude/       ECC only
                 |                  (recommended)          (fine for now)
                 |
                 v
           Do you also use
           generic ECC commands?
                 |
        +--------+--------+
        |                 |
       YES                NO
        |                 |
        v                 v
   Install ECC       Project only
   + project         (self-sufficient)
   (best of both)
```

---

## Summary

Portability is not a feature you add at the end; it is an invariant you maintain from day one. The recipe:

1. **Put everything the project needs in `.claude/`.** Do not assume ECC is installed.
2. **Commit the whole `.claude/` folder** (except `settings.local.json` and `CLAUDE.local.md`).
3. **Maintain `PROGRESS.md`** as the session bridge. Update it every session.
4. **Write paste-ready prompts** in `PROMPTS.md` for start, end, and common tasks.
5. **Document everything in `CLAUDE.md`** — environment variables, run commands, conventions.
6. **Test portability regularly** by resuming on a different machine or as a different user.

If a teammate can clone, open Claude, paste one prompt, and start shipping code, you have won. Everything in this guide exists to make that possible.

This concludes the core chapters of the ECC Project Guide. The remaining chapters are references: command catalogs, agent directories, skill indexes, and real-world case studies.
