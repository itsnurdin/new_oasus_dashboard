# 10 — Checklists for Every Phase

> A checklist-driven reference. Every phase of an ECC project has recurring things to verify. Use these as copy-paste checklists in your `PROGRESS.md`, PR descriptions, or as muscle memory before you run the next command.

These checklists are deliberately opinionated. They reflect what has actually prevented mistakes on real projects. Skip items at your peril, and when you do skip one, document why in `PROGRESS.md` so future-you doesn't repeat the mistake.

---

## How to Use These Checklists

Three ways to use checklists effectively:

1. **Copy them into `PROGRESS.md`** at the start of a session so Claude can see them and check them off with you.
2. **Copy them into a PR description** so reviewers see your own pre-flight check.
3. **Memorize the short ones** (pre-commit, pre-push) until they're automatic.

When an item does not apply, strike it through rather than delete it. Future readers should see the reasoning.

---

## Pre-Project Checklist

Before starting a brand-new project, confirm you are ready:

- [ ] ECC installed and verified (`ls ~/.claude/agents | wc -l` > 0), or you've intentionally decided to skip it
- [ ] Project name decided and agreed with stakeholders
- [ ] Stack identified at high level (language, framework, DB, host)
- [ ] Constraints documented (budget, deadlines, compliance, performance targets)
- [ ] Git remote ready (GitHub / GitLab / self-hosted)
- [ ] You've read [06-SESSION-WORKFLOW.md](./06-SESSION-WORKFLOW.md) and understand the three memory layers
- [ ] You have a clear "what does done look like" statement
- [ ] You have at least 60 minutes uninterrupted for session 1

If any item is unchecked, fix it before running `claude`. Starting a session with unclear scope wastes context and produces drift.

---

## New Project Setup Checklist

For the very first session of a brand-new project:

- [ ] `mkdir my-project && cd my-project`
- [ ] `git init && git branch -M main`
- [ ] Create initial `README.md` with project purpose (one paragraph)
- [ ] Create `CLAUDE.md` with:
  - [ ] Project overview
  - [ ] Stack and versions
  - [ ] Commands (test, lint, build, run)
  - [ ] Conventions
  - [ ] Mid-Session Checkpoint section
  - [ ] Session End Protocol section
- [ ] Create `docs/` folder
  - [ ] `docs/PROGRESS.md` with Phase 1 heading
  - [ ] `docs/SESSION-PLAN.md` with phased outline
  - [ ] `docs/PROMPTS.md` with session-start templates
  - [ ] `docs/DECISIONS.md` empty but present
- [ ] Create `.claude/` folder
  - [ ] `.claude/settings.json` (team-wide allowed tools)
  - [ ] `.claude/settings.local.json` (personal overrides)
  - [ ] `.claude/commands/checkpoint.md`
  - [ ] `.claude/commands/end-session.md`
- [ ] Create `.gitignore` with:
  - [ ] `.env`
  - [ ] `.env.*`
  - [ ] `.claude/settings.local.json`
  - [ ] `CLAUDE.local.md`
  - [ ] `node_modules/` / language equivalent
  - [ ] Build artifacts
- [ ] First commit: `git commit -m "chore: initial project scaffold"`
- [ ] Add remote: `git remote add origin <url>`
- [ ] First push: `git push -u origin main`

---

## Existing Repo Integration Checklist

When adopting ECC into a repository that already exists:

- [ ] Read the repo's existing `README.md` and any docs
- [ ] `claude` then run `/init` (or write `CLAUDE.md` manually)
- [ ] Review generated `CLAUDE.md` and correct any errors
- [ ] Add Mid-Session Checkpoint section to `CLAUDE.md`
- [ ] Add Session End Protocol section to `CLAUDE.md`
- [ ] Create `docs/PROGRESS.md` with a "Phase 0: Onboarding" first entry
- [ ] Create `docs/DECISIONS.md` and back-fill any obvious past decisions
- [ ] Create `docs/PROMPTS.md` with copy-paste templates
- [ ] Add `.claude/` folder with settings and commands
- [ ] Add `.claude/settings.local.json` and `CLAUDE.local.md` to `.gitignore`
- [ ] Wrap any existing shell scripts as slash commands in `.claude/commands/` (optional but recommended)
- [ ] Run the test suite to confirm nothing is broken
- [ ] Commit: `chore: add ECC project scaffold`
- [ ] Open a PR so teammates can review the new scaffold

---

## Pre-Session Checklist

Run through this before **every** session, no exceptions:

- [ ] `git pull --rebase` — start from latest main (or your branch)
- [ ] `git status` — working tree is clean
- [ ] Read `docs/PROGRESS.md` — understand current state
- [ ] Review the "Next Session Start Prompt" at the bottom
- [ ] Decide on exactly **one** goal for this session
- [ ] Write that goal down (in your head is not enough)
- [ ] Block 60-120 minutes with no interruptions
- [ ] Close Slack, silence phone
- [ ] Coffee/water ready
- [ ] If working in a shared repo: check that no one else is mid-PR on the same files

If you can't commit to 60 focused minutes, don't start. Sessions under 30 minutes often produce more cleanup than progress.

---

## During Session Checklist

The things to watch for while working:

- [ ] Pasted the full start prompt (not just "continue")
- [ ] Confirmed Claude actually read `CLAUDE.md` and `PROGRESS.md`
- [ ] Working on the planned goal — not drifting into adjacent work
- [ ] Any new bug noticed is written to a "later" list, not chased now
- [ ] `/checkpoint` after each significant step
- [ ] Never run `/compact` without a `/checkpoint` first
- [ ] Commits are small and focused
- [ ] Tests are written (TDD) or added alongside the code
- [ ] If Claude proposes a decision, confirmed it and noted it for `DECISIONS.md`
- [ ] If the session crosses 90 minutes, start wrapping up

---

## Session End Checklist (THE CRITICAL ONE)

This is the most important checklist in the guide. Do it every single time.

- [ ] Run `/end-session`
- [ ] Verify `docs/PROGRESS.md` was updated with:
  - [ ] Date and session number
  - [ ] Goal
  - [ ] Result: SUCCESS / PARTIAL / BLOCKED
  - [ ] Bulleted "Completed" list
  - [ ] Any blockers
  - [ ] Any decisions made
  - [ ] Files modified
  - [ ] Next session goal
- [ ] Verify "Next Session Start Prompt" is present at the bottom of `PROGRESS.md`
- [ ] If anything permanent changed, updated `CLAUDE.md`
- [ ] If a decision was made, added entry to `DECISIONS.md`
- [ ] `git status` — review what's changed
- [ ] `git diff` — skim for secrets or debugging leftovers
- [ ] `git add` specific files (not `-A` unless you've reviewed)
- [ ] `git commit -m "<type>: <what changed>"`
- [ ] `git push` (if working with a team or across machines)
- [ ] `/exit` from Claude Code

Skipping any of these leaves the next session broken. Do not skip.

---

## Post-Session Checklist

After you `/exit`, before you walk away:

- [ ] Repo is in a clean state (`git status` is clean)
- [ ] Working code committed
- [ ] No secrets accidentally committed (double-check `.env`, API keys)
- [ ] `PROGRESS.md` has a clear "Next Session Start Prompt" at the bottom
- [ ] If blocker noted, you know what to do next to unblock
- [ ] If decision made, `DECISIONS.md` reflects it
- [ ] You told any collaborators what you did (Slack, standup, etc.)

---

## Phase Transition Checklist

When moving from one phase to the next (e.g. Phase 2 → Phase 3):

- [ ] All items in the current phase are `[x]` in `PROGRESS.md`
- [ ] All tests passing on main
- [ ] Documentation updated (README, API docs, inline comments)
- [ ] `PROGRESS.md`: mark phase complete, add a closing summary
- [ ] `SESSION-PLAN.md`: update next phase if scope has changed
- [ ] Consider a `git tag` (e.g. `phase-2-complete`)
- [ ] Consider a GitHub release if it's a meaningful milestone
- [ ] Announce to stakeholders if they care
- [ ] Retrospective: what worked, what didn't (add to `DECISIONS.md` or `LESSONS.md`)
- [ ] First session of new phase: rewrite the start prompt

---

## Cross-Machine Checklist — Before Switching

Leaving one machine to continue on another:

- [ ] All work committed
- [ ] `git push` succeeded
- [ ] `PROGRESS.md` has explicit next-session prompt at the bottom
- [ ] Any uncommitted experiments noted in `CLAUDE.local.md` (gitignored)
- [ ] Any environment variables you'll need on the other machine are documented in `.env.example` or a password manager
- [ ] Local DB state, if relevant, is exported or recreatable
- [ ] Laptop is charged, bag is packed (mundane but real)

---

## Cross-Machine Checklist — On the New Machine

Arriving on the other machine:

- [ ] `git clone` (first time) or `git pull --rebase` (returning)
- [ ] `cd` into project
- [ ] Install dependencies (`npm install`, `pip install -r requirements.txt`, etc.)
- [ ] Copy/create `.env` from `.env.example`
- [ ] Verify tests still pass locally
- [ ] Read `docs/PROGRESS.md`
- [ ] Paste "Next Session Start Prompt" from `PROGRESS.md` into Claude
- [ ] Confirm Claude has full context before editing
- [ ] Optional: install ECC on this machine if not present

---

## Onboarding a Teammate Checklist

When a new developer joins the project:

- [ ] `README.md` explains project purpose, stack, quickstart
- [ ] `CLAUDE.md` is current and accurate
- [ ] `docs/SESSION-PLAN.md` shows the master plan
- [ ] `docs/PROGRESS.md` reflects current state
- [ ] `docs/DECISIONS.md` captures the "why" of past choices
- [ ] `docs/PROMPTS.md` has copy-paste session start templates
- [ ] `.claude/settings.json` is committed and works
- [ ] `.claude/settings.local.json` is gitignored
- [ ] `.env.example` shows every required env var
- [ ] Teammate can `git clone`, install deps, run tests, and run `claude` without help
- [ ] Teammate has read [06-SESSION-WORKFLOW.md](./06-SESSION-WORKFLOW.md)
- [ ] Teammate knows about `/checkpoint` and `/end-session`
- [ ] Teammate has their first solo session on a small, isolated task

---

## Production Readiness Checklist

Before promoting a project to production:

- [ ] All tests passing (unit, integration, E2E)
- [ ] Test coverage meets target (e.g. 80%)
- [ ] Security review completed (secret scanning, dependency audit)
- [ ] Documentation complete (README, API docs, architecture overview)
- [ ] Runbook for operations (how to deploy, rollback, debug)
- [ ] Monitoring configured (logs, metrics, alerts)
- [ ] Backup and restore tested end-to-end
- [ ] Load/performance testing done for expected traffic
- [ ] `DECISIONS.md` captures all major architectural choices
- [ ] `CLAUDE.md` reflects production configuration
- [ ] Disaster recovery plan documented
- [ ] On-call rotation set up (if team project)
- [ ] Legal/compliance review (privacy policy, ToS, GDPR, etc., if applicable)
- [ ] Rollback plan tested, not just documented
- [ ] First production deploy is during a low-traffic window

---

## Pre-Commit Checklist

Every commit, without exception:

- [ ] No secrets in committed files (`git diff --cached` and skim for API keys, passwords, tokens)
- [ ] No `console.log`, `print()`, or `debugger;` leftover from debugging
- [ ] Tests pass locally
- [ ] Lint passes locally
- [ ] Type check passes (if typed language)
- [ ] `CLAUDE.md` still accurate (if you changed something it describes)
- [ ] Commit message follows conventional format: `<type>: <description>`
- [ ] Commit is focused on one logical change (not "misc fixes")
- [ ] Large refactors are a separate commit from behavior changes

Conventional commit types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`.

---

## Pre-Push Checklist

Before `git push`:

- [ ] Local commit(s) are clean
- [ ] `PROGRESS.md` is updated
- [ ] No personal/local files committed
- [ ] CI will pass (tests pass locally at minimum)
- [ ] You know which branch you're pushing to
- [ ] You're not force-pushing to main or shared branches
- [ ] If pushing a feature branch, PR description is ready

---

## Pre-PR Checklist

Before opening a pull request:

- [ ] Branch is up to date with main (`git pull --rebase origin main`)
- [ ] All commits follow conventional format
- [ ] PR title is clear and describes the user-visible change
- [ ] PR description includes:
  - [ ] Summary of what changed
  - [ ] Why (link to issue or `DECISIONS.md` entry)
  - [ ] Test plan — what you ran, what the reviewer should run
  - [ ] Screenshots (if UI change)
  - [ ] Breaking changes (if any)
- [ ] Self-reviewed the diff before asking others
- [ ] CI is green
- [ ] Labels and reviewers assigned
- [ ] Linked to the relevant issue or ticket

---

## Code Review Checklist

When reviewing someone else's PR (or your own before merging):

- [ ] Code does what the PR description says
- [ ] No secrets or debug code
- [ ] Tests cover the new behavior
- [ ] Tests would fail without the fix (for bug fixes)
- [ ] Error handling is explicit
- [ ] No obvious performance regressions
- [ ] Code is readable without lots of comments
- [ ] Names are clear and consistent with the rest of the codebase
- [ ] No deep nesting (>4 levels)
- [ ] Functions are small (<50 lines)
- [ ] No hardcoded values that should be config
- [ ] `CLAUDE.md` updated if permanent facts changed

---

## Incident Response Checklist

When something breaks in production:

- [ ] Stop the bleed first (rollback, disable feature flag, scale up)
- [ ] Communicate status to stakeholders
- [ ] Capture current state (logs, metrics, screenshots) before changing anything
- [ ] Open a dedicated incident channel/doc
- [ ] Start a fresh Claude Code session with a focused prompt
- [ ] Use the `build-error-resolver` or appropriate diagnostic agent
- [ ] Fix forward only after root cause is understood
- [ ] `/checkpoint` aggressively during incident work
- [ ] Post-incident: write a short postmortem in `docs/INCIDENTS.md`
- [ ] Add preventive measures to `DECISIONS.md` or rules
- [ ] Update runbook with new lessons

---

## Weekly Maintenance Checklist

For active projects, do this once a week:

- [ ] Dependency audit (`npm audit`, `pip-audit`, `cargo audit`)
- [ ] Review open PRs and issues
- [ ] Check CI health (flaky tests, slow builds)
- [ ] Review `PROGRESS.md` against `SESSION-PLAN.md` — are we on track?
- [ ] Update `DECISIONS.md` with any choices made that week
- [ ] Archive old logs or clean disk if self-hosted
- [ ] Run backup/restore drill if production
- [ ] Confirm monitoring alerts are still routed to the right people

---

## Abandon Ship Checklist

Sometimes you need to stop a session that's gone wrong:

- [ ] Save any salvageable work: `git stash` or `git add` + commit as `wip: abandoned session N`
- [ ] Write the lesson learned in `PROGRESS.md` under the session entry
- [ ] Do NOT commit code that you don't understand
- [ ] Do NOT keep pushing if Claude is confused — `/exit` and restart fresh
- [ ] Note in `PROGRESS.md` that the session was aborted and why
- [ ] Set the next session goal to "retry with smaller scope"
- [ ] Walk away for at least 30 minutes before the next attempt

---

## Final Note

Checklists feel like bureaucracy the first few times. Then they feel like nothing. Then they feel like relief, because you stop making the same mistakes.

The fastest developers are not the ones who skip checklists. They are the ones who internalized them so deeply that the checks happen without effort. Use these lists until you don't need them. Then keep them around for the hard weeks.

See also:
- [06-SESSION-WORKFLOW.md](./06-SESSION-WORKFLOW.md) for the why behind the session checklists
- [11-TROUBLESHOOTING.md](./11-TROUBLESHOOTING.md) for when a checklist item fails
