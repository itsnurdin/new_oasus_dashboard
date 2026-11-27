# 12 — Master Prompts: Universal Session Start Templates

> The single most underrated skill in working with Claude Code is writing the *first* message of a session. This chapter gives you ten-plus battle-tested templates, explains the anatomy of a good session opener, and shows how to chain prompts across long-running projects.

---

## 1. Why Prompts Matter (Even With ECC Installed)

ECC gives the model a lot of baseline knowledge for free: rules auto-load, skills activate on relevance, CLAUDE.md describes the project, agents are one delegation away. But none of that tells the model *what you want it to do right now*. That's the prompt's job.

And here is the uncomfortable truth that ECC cannot fix for you:

> Claude has no memory between sessions. Every single time you start a new session, it wakes up with amnesia. Whatever it learned yesterday — the reasoning for that refactor, the weird edge case in the auth module, the decision to defer the rate limiter — is gone unless you wrote it to a file.

A well-crafted session-start prompt is the bridge that rehydrates the model's understanding of where you are and what comes next. Get the opener right and the session is productive in the first five minutes. Get it wrong and you spend twenty minutes re-explaining context, watching it hallucinate about files that don't exist, or worse, watching it silently make the wrong assumption and confidently push broken code.

---

## 2. The Anatomy of a Great Session Start Prompt

Every good session opener has five components. You can memorize this as **P-C-G-C-E**:

1. **Project identifier** — which project, which branch, which environment
2. **Context files to read** — `CLAUDE.md`, `PROGRESS.md`, recent commits, specific docs
3. **Goal for THIS session** — a single, concrete objective, not a laundry list
4. **Constraints / non-negotiables** — what must NOT change, what MUST hold
5. **Exit criteria** — how you'll know the session is done

Here is the skeleton:

```
[P] Project: <name> on branch <branch>
[C] Please read:
    - CLAUDE.md
    - PROGRESS.md
    - <any other context files>

[G] Goal for this session:
    <one sentence, specific, measurable>

[C] Constraints:
    - <non-negotiable 1>
    - <non-negotiable 2>
    - <...>

[E] Done when:
    - <exit criterion 1>
    - <exit criterion 2>
```

Fill every field. If you cannot name an exit criterion, you do not yet know what "done" means, and the session will drift.

### Why this structure works

- The **project identifier** anchors which CLAUDE.md the model should lean on.
- The **context files** force the first few tool calls to be `Read`, which is cheap and builds shared ground.
- The **single goal** prevents the model from sprawling into unrelated "while we're at it" refactors.
- The **constraints** short-circuit entire classes of wrong answers before they're generated.
- The **exit criteria** let both of you recognize completion instead of drifting into "is there anything else?" theater.

---

## 3. The Template Library

Ten session scenarios, one template each. Placeholders are wrapped in `<angle-brackets>`. Copy, fill, paste.

### Template A — First session of a new project

Use this when a project exists as an idea but there is no code yet, or only scaffolding.

```
Project: <project-name> (NEW — no code yet)
Goal: Establish the project skeleton and write CLAUDE.md.

Please do, in order:
1. Ask me 5 clarifying questions about the project before writing any code.
   Cover: target users, core problem, tech stack preferences, deployment,
   and what "v0.1 done" looks like to me.
2. After I answer, draft a CLAUDE.md that captures:
   - One-paragraph project description
   - Tech stack decisions
   - Directory layout
   - Commands to run tests / build / dev server
   - Coding conventions to enforce
3. Wait for my approval on CLAUDE.md before scaffolding any code.
4. Then use /plan to break v0.1 into phases.

Constraints:
- Do NOT start writing implementation code before CLAUDE.md is approved.
- Do NOT pick a framework without asking.

Done when: CLAUDE.md is committed and /plan has produced phase 1.
```

### Template B — Continue existing project (the daily driver)

The prompt you should use 80% of the time once a project is underway.

```
Project: <project-name> on branch <branch>

Please read first:
- CLAUDE.md
- PROGRESS.md
- The last 5 commits: `git log --oneline -5`

Goal for this session: <one concrete sentence>

Constraints:
- Follow the rules already in CLAUDE.md (don't re-derive them).
- Use TDD — write tests before implementation.
- No scope creep. If you find unrelated issues, note them in PROGRESS.md
  and move on.

Done when:
- <criterion 1, e.g., "all new tests pass">
- <criterion 2, e.g., "PROGRESS.md updated with what was done">
- <criterion 3, e.g., "changes committed with conventional message">
```

### Template C — After hitting a blocker

Use when the previous session ended stuck on a specific problem.

```
Project: <project-name>
Status: Blocked on <concrete problem>.

Please read:
- CLAUDE.md
- PROGRESS.md (the BLOCKERS section at the bottom)
- <the specific file where you're stuck>

Before writing any code:
1. Restate the blocker in your own words.
2. List three possible causes, ordered by likelihood.
3. Propose the smallest experiment to distinguish between them.
4. Wait for my approval on the experiment.

Only after I approve, run the experiment and report the result.

Done when: root cause is identified OR we have new data that rules out
one of the three hypotheses. Not "done when the feature works" — that's
the NEXT session.
```

### Template D — Starting a new phase

Use when phase N is complete and you're opening phase N+1.

```
Project: <project-name>
Transition: Phase <N> complete. Starting Phase <N+1>: <phase name>.

Please read:
- CLAUDE.md
- PROGRESS.md (specifically the "Phase <N+1>" section)
- The task list for Phase <N+1> in tasks/phase-<N+1>.md

Goal for this session:
Complete task 1 of Phase <N+1>: <task description>.

Constraints:
- Stay in scope for Phase <N+1>. No touching Phase <N+2> concerns.
- Use /tdd for each subtask.
- After the task, run /code-review before committing.

Done when: task 1 is implemented, tested (80%+ coverage), reviewed, and
committed. PROGRESS.md is updated.
```

### Template E — Debugging session

Use when a test is failing or a bug has been reported and you need to hunt it down.

```
Project: <project-name>
Bug: <short description of symptom>

Please read:
- CLAUDE.md
- The failing test: <path/to/test>
- The code under test: <path/to/impl>
- Recent commits that touched it: `git log --oneline -10 -- <path>`

Before touching any code:
1. Reproduce the failure and paste the exact error output.
2. Form a hypothesis about the cause. ONE hypothesis.
3. Identify the minimum change that would disprove OR confirm it.
4. Make that change, run the test, report.

Constraints:
- NO shotgun debugging (don't change five things at once).
- NO "fixing" tests to pass — find the real cause.
- If the test itself is wrong, explain why before editing it.

Done when: bug is reproduced, root cause identified, fix applied,
test passes, AND a regression test exists for this specific case.
```

### Template F — Refactoring session

```
Project: <project-name>
Goal: Refactor <module/file> to <specific improvement, e.g., extract the
validation logic into a separate module>.

Please read:
- CLAUDE.md
- <the file to refactor>
- All files that import from it (run Grep first to find them)
- The existing tests for that file

Ground rules:
- Behavior must not change. If a test passes now, it must pass after.
- If a test DOESN'T exist for a behavior you plan to refactor, WRITE the
  test first, confirm it passes on the current code, then refactor.
- Make the refactor in small commits, not one giant diff.

Constraints:
- No adding new features.
- No fixing unrelated bugs (note them in PROGRESS.md).
- No renaming things that aren't part of the refactor.

Done when: all existing tests still pass, new tests cover previously
untested behavior, and the diff tells a clear refactor story.
```

### Template G — Code review session

Use this when you want the model to review work (yours or its own from a previous session) rather than produce new code.

```
Project: <project-name>
Mode: CODE REVIEW (do not write implementation code)

Please read:
- CLAUDE.md
- The diff to review: `git diff <base>..<head>`
  OR the files at <paths>

Then invoke the code-reviewer agent on the diff.

I want feedback on:
- Correctness
- Test coverage
- Error handling
- Security
- Adherence to the rules in CLAUDE.md

Format feedback as:
- CRITICAL issues (must fix before merge)
- HIGH issues (should fix)
- MEDIUM (nice to fix)
- LOW (style nits)

Done when: review is delivered. DO NOT apply fixes — that's a separate
session.
```

### Template H — Documentation session

```
Project: <project-name>
Mode: DOCS ONLY (no code changes)

Please read:
- CLAUDE.md
- Existing docs in <docs-dir>
- The module being documented: <path>

Goal: Write <specific doc> covering:
- What the module does in one paragraph
- Public API with a minimal example for each function
- Common gotchas and edge cases
- Links to related modules

Constraints:
- Do NOT change any code.
- Match the tone and structure of the existing docs (read two examples
  first).
- No emojis unless existing docs use them.
- Cite file paths as absolute paths.

Done when: the doc exists, all code examples actually run, and I've
approved the draft.
```

### Template I — Cross-machine continuation

Use when you just cloned the repo on a new computer (or a fresh VM) and want to pick up where you left off elsewhere.

```
Project: <project-name>
Environment: NEW MACHINE — first session here.

Please do, in order:
1. Read CLAUDE.md
2. Read PROGRESS.md
3. Check that required dev tools are installed:
   <list: e.g., node 20+, pnpm, docker, psql>
   Report which are missing; do not try to install them.
4. Run the project's install step (from CLAUDE.md) and the test suite.
5. Report: build status, test status, anything broken by environment drift.

Only after all five steps: ask me what to do next based on PROGRESS.md.

Constraints:
- Do NOT start implementing the "next task" from PROGRESS.md automatically.
- Do NOT modify .env or any secret files.
- Do NOT install anything globally.
```

### Template J — Recovering after a crashed session

Use when a previous session died mid-task (network drop, crash, context overflow, you closed the terminal).

```
Project: <project-name>
Status: RECOVERING from interrupted session.

Please read:
- CLAUDE.md
- PROGRESS.md
- `git status` (see what's uncommitted)
- `git stash list` (see if anything was stashed)
- The most recent file in ~/.claude/sessions/ if one exists

Before any work:
1. Summarize the state of the working tree.
2. Identify which files were mid-edit (uncommitted with partial changes).
3. For each uncommitted file, tell me whether it looks coherent or
   half-written.
4. Propose either: "resume from X" or "revert and restart from Y".
5. Wait for my choice.

Do not delete, stash, reset, or commit anything without my explicit OK.
```

---

## 4. The Master Universal Prompt

If you want one prompt that works for any project in any state, memorize this:

```
Project: <name> on branch <branch>

Please read these first, in order, before doing anything else:
1. CLAUDE.md
2. PROGRESS.md (if it exists)
3. Output of `git status` and `git log --oneline -5`

Then, in a short paragraph, tell me:
- What project this is (one sentence)
- What state it's in (one sentence)
- What the next logical task appears to be (one sentence)

Do not start any work. After your summary, I will tell you the goal for
this session and we will proceed from there.
```

This is deliberately conservative. It forces alignment before action. It costs one or two extra tool calls, but it saves you from every variant of "the model charged ahead based on stale assumptions."

---

## 5. Bad Prompts vs Good Prompts

Concrete examples. Same intent, different outcomes.

### Example 1: The one-liner

**BAD:**
```
fix the login bug
```

Problems: which project? which bug? which branch? what counts as fixed? The model will either guess (badly) or ask five clarifying questions that you could have front-loaded.

**GOOD:**
```
Project: auth-service on branch fix/login-500
Read CLAUDE.md and tests/login.test.ts first.

Bug: POST /login returns 500 instead of 401 when password is wrong.
Root cause unknown.

Do: Reproduce the failure, find the root cause, write a failing test
that captures the bug, then fix it. Use /tdd.

Done when: the new test fails on main but passes on your fix, and the
original 401 behavior is restored.
```

### Example 2: Vague refactor

**BAD:**
```
clean up the user module, it's messy
```

Problems: "messy" is subjective; "clean up" is unbounded; no exit criteria means the model will keep polishing forever or stop too early.

**GOOD:**
```
Project: my-app on branch refactor/user-module
Read CLAUDE.md, src/user/index.ts, and all files that import from it.

Goal: Extract validation logic out of src/user/index.ts into a new file
src/user/validation.ts. Nothing else.

Constraints:
- All existing tests must still pass.
- No behavior changes.
- Make the move in one commit; fix imports in a second commit.

Done when: validation is in its own file, both commits are on the branch,
and `npm test` is green.
```

### Example 3: The kitchen sink

**BAD:**
```
Add user profiles, fix the pagination bug, update the README, and while
you're at it can you also look at whether we should switch to Postgres?
```

Problems: four unrelated tasks in one session guarantees context sprawl and half-done everything.

**GOOD:** (run four separate sessions, each with Template B, each with one goal)

```
# Session 1
Goal: Add user profiles (schema, API endpoint, tests).

# Session 2
Goal: Fix pagination bug in /api/posts.

# Session 3
Mode: DOCS ONLY
Goal: Update README to reflect current setup steps.

# Session 4
Mode: RESEARCH
Goal: Evaluate Postgres vs current SQLite for our workload. Output a
decision memo, no code changes.
```

### Example 4: Ambiguous "next thing"

**BAD:**
```
continue where we left off
```

Problems: the model doesn't know where you left off because the previous session is gone.

**GOOD:**
```
Project: my-app

Please read CLAUDE.md, PROGRESS.md, and the latest file in
~/.claude/sessions/. Then summarize:
- What the last session accomplished
- What the next task is (per PROGRESS.md)
- Any blockers noted at the bottom of PROGRESS.md

After your summary, I'll confirm and we'll proceed.
```

---

## 6. The /end-session Pattern

One of the highest-leverage habits you can build: at the end of every working session, ask the model to generate the *next* session's prompt. This externalizes context across the session boundary.

Use this as the final message of a session:

```
We're wrapping up this session. Please do three things:

1. Update PROGRESS.md with:
   - What we accomplished this session (bullet list)
   - Current state (one paragraph)
   - Next task
   - Any blockers (empty list if none)

2. Generate a session-start prompt for the NEXT session using
   Template B from the master prompts doc. Fill in the goal with the
   next task you just wrote, and the exit criteria with what "done"
   looks like for it.

3. Print the prompt in a code block so I can copy it.

Do not commit PROGRESS.md — I'll review first.
```

When you come back tomorrow, you paste the generated prompt as your first message. No ramp-up, no "where were we," no wasted tokens.

---

## 7. Chaining Prompts Across Long Projects

For projects that span weeks, use three layered artifacts:

```
CLAUDE.md        <-- facts that never change (stack, conventions, layout)
PROGRESS.md      <-- current state (updated every session)
sessions/*.md    <-- historical log (one file per session, dated)
```

Each session:

1. **Start:** prompt reads CLAUDE.md + PROGRESS.md + latest session file.
2. **Work:** do the goal.
3. **End:** `/end-session` generates tomorrow's prompt, appends to session log, updates PROGRESS.md.

Over weeks this compounds. By session 30, you have a searchable history of decisions, a constantly up-to-date status doc, and a reusable CLAUDE.md that distills everything permanent. New collaborators (or new laptops) can pick up the project by reading three files.

### Tips for chaining that works

- **Keep PROGRESS.md short.** Under 200 lines. Prune old "done" items into an archive section or a separate file once they're more than a week old.
- **Append to the session log, don't rewrite it.** History matters; you will want to reread old decisions.
- **Let CLAUDE.md stabilize.** It should change slowly. If you're editing it every session, you're using it wrong — most of what you're adding belongs in PROGRESS.md or a session log.
- **Commit all three files.** They are your shared memory. Lose them and the project reverts to amnesia mode.

---

## 8. Customizing Templates for Your Project

The templates above are deliberately generic. For a project you work on every day, derive a specialized opener and save it in your project's `.claude/commands/` directory so you can invoke it with a slash:

```
.claude/commands/start.md
```

Contents:

```markdown
---
description: Start a normal work session on my-app
---

Project: my-app on branch {{current_branch}}

Please read:
- CLAUDE.md
- PROGRESS.md
- Recent commits: git log --oneline -5

Project conventions (don't re-derive these):
- TypeScript strict mode, no `any`
- Vitest for unit tests, Playwright for E2E
- 80% coverage minimum
- Conventional commits
- No direct database access outside repositories/

Goal for this session: $ARGUMENTS

Done when: tests pass, coverage is green, PROGRESS.md is updated.
```

Now you type `/start add rate limiting to the login endpoint` and the whole opener is one line.

---

## 9. Anti-Patterns to Avoid

A short list of habits that hurt.

- **Starting with "hey Claude"** — wastes tokens, adds nothing.
- **Describing constraints in prose paragraphs** — bullet lists read faster for both of you.
- **Asking "can you" questions when you mean "please do"** — the model will say yes and then not do it because the question was hypothetical.
- **Telling the model what NOT to do without saying what TO do** — "don't use React" without "use Vanilla JS with these libs" leaves it guessing.
- **Mixing goal and exploration in one session** — pick one mode. Either you're building or you're researching.
- **Forgetting exit criteria** — sessions without exit criteria stretch until you get bored, not until the work is done.
- **Copy-pasting a huge block of logs into the opener** — summarize and point to files. The model can read files; it doesn't need your scrollback.

---

## 10. A Complete Worked Example

Here is what a real session opener for a mid-project day looks like, using Template B with real values instead of placeholders:

```
Project: invoice-api on branch feat/pdf-export

Please read first:
- CLAUDE.md
- PROGRESS.md
- The last 5 commits: git log --oneline -5
- src/export/pdf.ts (the file I'm working on)
- tests/export/pdf.test.ts

Goal for this session:
Implement the line-item rendering in PDF export so invoices with more
than 20 items paginate correctly across pages.

Constraints:
- Use TDD — write a failing test for the 21-item case FIRST.
- Do not change the public API of exportToPdf(). Callers must keep
  working unchanged.
- Stay under 120 lines of new code in src/export/pdf.ts. If it grows
  larger, stop and extract to a helper.
- No new dependencies. We already have pdfkit; use it.

Done when:
- tests/export/pdf.test.ts has a new test for 21-item pagination and
  it passes
- The existing tests still pass
- A manual check on sample-50-items.json produces a visually correct
  PDF with page breaks
- PROGRESS.md has a bullet under "feat/pdf-export" noting today's work
- Changes are committed with a conventional message (feat:)
```

Read that prompt. Notice: every field is filled, no field is vague, a coworker who has never seen the project could read it and understand what the session is about. That is the bar.

---

## 11. Summary

- A session opener has five parts: project, context, goal, constraints, exit criteria.
- Pick the right template for the scenario (A through J).
- When in doubt, use the Master Universal Prompt — it's conservative and safe.
- End every session with `/end-session` so the next session starts hot.
- Chain three files — CLAUDE.md, PROGRESS.md, sessions/ — to carry context across weeks.
- Save your personalized opener as a `/start` command per project.

Good prompts are the cheapest productivity win in the entire ECC toolkit. They cost ten extra seconds to write and save twenty minutes of confused back-and-forth. Build the habit.
