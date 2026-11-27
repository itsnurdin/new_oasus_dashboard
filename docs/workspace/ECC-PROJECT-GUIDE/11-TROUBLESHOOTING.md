# 11 — Troubleshooting Common Issues

> A problem/solution reference. Search this file (Ctrl+F) by the error message or symptom you're seeing. Each entry names the symptom, explains the cause, and gives a concrete fix.

Everything here is drawn from real failures on real ECC projects. If your issue isn't listed, see the "When to Ask for Help" section at the bottom.

---

## Install Issues

### "Cannot find module 'ajv'" when running `node scripts/...`

**Cause:** You pulled the ECC repo but didn't install its Node dependencies.

**Fix:**
```bash
cd ~/Downloads/everything-claude-code-main
npm install
```

Re-run the script. If the error persists, delete `node_modules` and `package-lock.json` and try again.

---

### "EACCES: permission denied on ~/.npm"

**Cause:** A previous `sudo npm install` left npm's cache owned by root, and now a normal user install can't write to it.

**Fix:**
```bash
sudo chown -R $(whoami) ~/.npm
```

Never use `sudo` with `npm install` again. Use `nvm` or a `~/.npm-global` prefix if you need to install CLIs.

---

### "Permission denied: ./install.sh"

**Cause:** The install script is not executable.

**Fix:**
```bash
chmod +x install.sh
./install.sh
```

---

### "command not found: claude"

**Cause:** Claude Code CLI is not installed or not on PATH.

**Fix:**
```bash
# macOS/Linux — install Claude Code first
npm install -g @anthropic-ai/claude-code

# Verify
claude --version
```

If the command is installed but still not found, your shell's PATH doesn't include the npm global bin directory. Run `npm config get prefix` and add `$(npm config get prefix)/bin` to PATH in your shell rc file.

---

### "No such file or directory: ~/.claude/"

**Cause:** Claude Code has never been run on this machine, or ECC was never installed.

**Fix:**
```bash
claude --version  # first run creates ~/.claude/
# then install ECC
cd ~/Downloads/everything-claude-code-main
./install.sh full
```

---

### "tsc: command not found" when running a hook

**Cause:** A hook calls a local binary that's not on PATH in the hook's environment.

**Fix:** In the hook script, use the full path (`./node_modules/.bin/tsc`) or call via package manager (`npm exec tsc`).

---

## Session Issues

### "Claude doesn't remember previous session"

**Cause:** This is **expected**. Claude has no memory between sessions.

**Fix:** Paste a session start prompt that tells Claude to read `CLAUDE.md` and `docs/PROGRESS.md`. See [06-SESSION-WORKFLOW.md](./06-SESSION-WORKFLOW.md).

---

### "Claude keeps re-reading the same files"

**Cause:** Context window is filling up and earlier reads have been pushed out of attention.

**Fix:**
1. Run `/checkpoint` immediately to save progress
2. Run `/compact` to summarize history
3. If still bad, `/exit` and start a fresh session with the next-session prompt from `PROGRESS.md`

---

### "Claude won't run a command I expect"

**Cause:** The command is in the deny list or not in the allow list in `.claude/settings.json` or `.claude/settings.local.json`.

**Fix:**
```bash
cat .claude/settings.json | grep -A 20 permissions
cat .claude/settings.local.json | grep -A 20 permissions
```

Add the command to the allow list. Restart the session.

---

### "/checkpoint says 'command not found'"

**Cause:** The slash command file doesn't exist in `.claude/commands/`.

**Fix:**
```bash
ls .claude/commands/
```

If `checkpoint.md` is missing, copy it from ECC:
```bash
cp ~/Downloads/everything-claude-code-main/k3s-install/.claude/commands/checkpoint.md .claude/commands/
```

Or from any existing ECC project.

---

### "Hooks aren't running"

**Cause:** Three possibilities — hook not wired in `settings.json`, script not executable, or script path wrong.

**Fix:**
1. Open `.claude/settings.json` and confirm the hook is listed under `hooks`
2. `chmod +x .claude/hooks/*.sh`
3. Run the hook script manually to see the error
4. Check the matcher pattern — hooks only fire on matching tool calls

---

### "Skill not auto-activating when I expected"

**Cause:** The skill's `description` field doesn't match the topic you're asking about well enough for auto-activation.

**Fix:** Edit the skill file's frontmatter `description` to include more topic keywords. Restart the session.

---

### "Claude used the wrong agent"

**Cause:** Agent selection is heuristic. Claude picks the best match based on descriptions.

**Fix:** Invoke the agent explicitly: `"Use the security-reviewer agent to check auth.ts"`.

---

### "Session crashed mid-task"

**Cause:** Network blip, rate limit, or a runaway tool call.

**Fix:**
1. Check `git status` — any uncommitted changes?
2. Check `docs/PROGRESS.md` — when was the last `/checkpoint`?
3. Restart with: `claude` then paste the next-session prompt
4. If work was lost, check `~/.claude/projects/<project-slug>/` for session logs

---

## File Issues

### "PROGRESS.md doesn't exist"

**Cause:** Project wasn't initialized with the ECC layout.

**Fix:**
```bash
mkdir -p docs
printf "# Progress Log\n\n## Current Phase\n\nPhase 0: Onboarding\n\n## Session Log\n" > docs/PROGRESS.md
git add docs/PROGRESS.md
git commit -m "docs: add PROGRESS.md for session tracking"
```

---

### "CLAUDE.md isn't being read"

**Cause:** Wrong location or wrong filename. Claude Code auto-reads `CLAUDE.md` **only from the project root**, and the filename is case-sensitive on Linux.

**Fix:**
```bash
ls CLAUDE.md  # must exist at repo root
file CLAUDE.md  # must be plain UTF-8 text
```

If the file is under `docs/` or named `claude.md`, move/rename it to the project root as `CLAUDE.md`.

---

### "settings.local.json got committed accidentally"

**Cause:** Not in `.gitignore`, or was added before `.gitignore` existed.

**Fix:**
```bash
# Add to .gitignore
echo ".claude/settings.local.json" >> .gitignore

# Remove from tracking without deleting local file
git rm --cached .claude/settings.local.json

# Commit
git add .gitignore
git commit -m "chore: ignore local claude settings"
```

---

### "Hook script error: jq: command not found"

**Cause:** Hook uses `jq` but it's not installed on this machine.

**Fix options:**
1. Install `jq`: `brew install jq` or `apt install jq`
2. Rewrite the hook in pure bash or Node (ECC prefers Node for portability)

---

### ".env file accidentally committed"

**Cause:** `.env` not in `.gitignore` or was committed before `.gitignore` existed.

**Fix:**
```bash
# Remove from tracking but keep local copy
git rm --cached .env

# Add to gitignore
echo ".env" >> .gitignore
echo ".env.*" >> .gitignore

# Commit
git add .gitignore
git commit -m "chore: stop tracking .env"

# IMPORTANT: rotate any secrets that were in that file
# They are now in git history forever
```

If the commit was pushed to a public repo, **assume the secret is compromised** and rotate immediately.

---

### "CLAUDE.md became a 2000-line monster"

**Cause:** People keep adding session notes and decisions to `CLAUDE.md` instead of `PROGRESS.md` / `DECISIONS.md`.

**Fix:** Extract everything transient into `docs/PROGRESS.md` and `docs/DECISIONS.md`. `CLAUDE.md` should be under ~300 lines.

---

## Sync Issues

### "Merge conflict in PROGRESS.md"

**Cause:** You and a teammate both wrote session entries to `PROGRESS.md`.

**Fix:** Keep both entries — they are independent facts. Sort by date, concatenate under the Session Log heading. `PROGRESS.md` conflicts are almost always "accept both".

---

### "Two teammates edited the same source file"

**Cause:** Normal git merge conflict.

**Fix:** Standard git conflict resolution. Tip: run `claude` and ask it to help resolve the conflict — it's surprisingly good at explaining both sides.

---

### "Just cloned the repo and Claude has no context"

**Cause:** A fresh clone has no Claude history.

**Fix:** That's fine — context comes from files, not from Claude's memory. `cd` into the repo, run `claude`, paste the start prompt from the bottom of `docs/PROGRESS.md`.

---

### "ECC installed on machine A, not B"

**Cause:** You ran `./install.sh` on one machine but not the other.

**Fix options:**
1. Install on machine B the same way
2. Or: rely only on project-level `.claude/` (committed to repo) — this works without user-level ECC install, just with fewer agents/skills available

---

## Performance Issues

### "Sessions feel slow"

**Cause:** Context is full. Each turn sends the whole transcript.

**Fix:**
1. `/checkpoint`
2. `/compact`
3. If still slow, `/exit` and start fresh

---

### "Claude rereads the same files repeatedly"

**Cause:** Earlier reads have been pushed out of attention by newer content.

**Fix:** Start a fresh session. The new session will read the current file state once and hold it.

---

### "Hooks slow down every tool call"

**Cause:** A hook is doing too much work (reading large files, running linters, network calls).

**Fix:** Hooks must finish in under 1 second. Optimize or remove:
- Move expensive work to CI, not hooks
- Use `Stop` hooks (session end) instead of `PostToolUse` hooks when possible
- Cache results where appropriate

---

### "Too many skills loading at once"

**Cause:** Skill descriptions are too broad, matching many topics.

**Fix:** Narrow the `description` field in skill frontmatter to specific triggers. Review with `/context-budget`.

---

### "Claude Code uses too much memory"

**Cause:** Large files being held in context, or many background processes from `run_in_background`.

**Fix:** Use the harness's built-in commands to inspect and kill background processes. Avoid reading huge log files — use `tail -100` or `grep` instead.

---

## Behavior Issues

### "Claude does too much or too little"

**Cause:** The session goal is too vague ("make it better") or too broad ("build the whole feature").

**Fix:** Rewrite the goal as one concrete, testable outcome. "Add rate limiting to POST /login and write a test that fails without it."

---

### "Claude breaks rules in CLAUDE.md"

**Cause:** Rules section is too implicit or too long. Claude may have missed it, or the rule wasn't phrased as a hard constraint.

**Fix:** Move critical rules to the top of `CLAUDE.md` under a header like `## Hard Rules (never break these)`. Use direct language: "ALWAYS", "NEVER". Avoid ambiguity.

---

### "Claude uses the wrong agent for a task"

**Cause:** Auto-selection is heuristic.

**Fix:** Invoke explicitly: `"Use the python-reviewer agent on src/main.py"`.

---

### "Claude won't use my custom skill"

**Cause:** Skill description doesn't mention the terms you're using.

**Fix:** Edit the skill's frontmatter `description` to include the exact keywords from your question. Restart.

---

### "Claude keeps creating new files when I asked it to edit existing ones"

**Cause:** Model default leans toward writing new files. Your instructions didn't explicitly prohibit.

**Fix:** Add to your prompt or CLAUDE.md: `"ALWAYS prefer editing existing files. NEVER create new files unless absolutely necessary."`

---

### "Claude is making unrelated changes"

**Cause:** Scope creep. Claude noticed other issues and is fixing them.

**Fix:** Firm instruction: `"Only touch files directly related to <X>. Do not refactor or fix other issues in this session."` Also: revert the unwanted changes with `git checkout -- <file>` and continue.

---

## Git Issues

### "Pre-commit hook failing because of an unrelated linter error"

**Cause:** The repo's lint rules are strict and a file you didn't touch has a warning.

**Fix:**
1. Fix the unrelated error if it's small (best option)
2. Or: scope the lint check to changed files only (update the hook)
3. Last resort: `git commit --no-verify` and immediately open a follow-up to fix the lint. Never normalize `--no-verify`.

---

### "Push rejected because someone else pushed"

**Cause:** Another commit landed on the remote while you were working.

**Fix:**
```bash
git pull --rebase
# resolve any conflicts
git push
```

---

### "Accidentally committed to main instead of a branch"

**Cause:** Forgot to `git checkout -b feature/x` before committing.

**Fix (if not pushed yet):**
```bash
# Move commit to a new branch
git branch feature/x
git reset --hard HEAD~1  # rewinds main
git checkout feature/x
```

**If already pushed**: open a PR to revert, or coordinate with the team. Never force-push main.

---

### "Force push to main was rejected"

**Cause:** Branch protection. Good.

**Fix:** Don't force push to main. If you truly need to, coordinate with the team and use `--force-with-lease`, not `--force`.

---

### "Lost work after git reset --hard"

**Cause:** Reset discarded uncommitted changes.

**Fix:** Sometimes recoverable via `git reflog`:
```bash
git reflog
# find the SHA from before the reset
git checkout <sha> -- path/to/file
```

If the file was never committed, it's gone. Check your editor's local history if available.

---

## Recovery Procedures

### "Lost work from a crashed session"

**Fix:**
```bash
ls ~/.claude/projects/
# find your project's slug
cat ~/.claude/projects/<slug>/session-*.jsonl | tail -100
```

Session logs capture tool calls and responses. You can reconstruct what Claude did and what it wrote.

---

### "PROGRESS.md got corrupted or deleted"

**Fix:**
```bash
# View the file's history
git log -- docs/PROGRESS.md

# Restore from a specific commit
git checkout <sha> -- docs/PROGRESS.md

# Or just look at previous versions
git show HEAD~1:docs/PROGRESS.md > /tmp/progress-backup.md
```

---

### "CLAUDE.md had wrong info and Claude did wrong things"

**Fix:**
1. Fix `CLAUDE.md`
2. Identify the wrong work (`git log --oneline`, `git diff`)
3. Revert commits that were based on the bad info: `git revert <sha>`
4. Start a fresh session so Claude reads the corrected `CLAUDE.md`
5. Re-do the work with the correct facts

---

### "Cluster/system in unknown state after a partial run"

**Cause:** A provisioning script or migration failed halfway.

**Fix:** Use SRE methodology:
1. **Do not make changes yet.** Gather data first.
2. `kubectl get all -A`, `systemctl status`, database state queries
3. Compare to expected state in `CLAUDE.md` or `DECISIONS.md`
4. Write down the delta
5. Then, and only then, plan the repair
6. Consider a clean tear-down and re-provision if state is too ambiguous

---

### "Committed a secret to a public repo"

**Fix immediately:**
1. **Rotate the secret right now.** Assume it's compromised.
2. Remove from history: use `git filter-repo` or BFG Repo-Cleaner
3. Force push (coordinate with team)
4. Audit: what other services used that secret?
5. Update `.gitignore` so it can't happen again
6. Post-mortem in `DECISIONS.md`

---

## When to Ask for Help

- After 30 minutes stuck on the same error, with no progress
- When the symptom doesn't match any documented pattern here or in upstream docs
- When you're about to take a destructive action (`git reset --hard`, `rm -rf`, `DROP TABLE`) and aren't 100% sure
- When Claude is confidently wrong and you can't figure out why
- When a production incident is ongoing — escalate per runbook, don't debug alone

Where to ask:
- Team Slack or chat
- GitHub Discussions on the ECC repo
- Anthropic Discord for Claude Code questions
- Stack Overflow for language/framework specifics

---

## Diagnostic Commands

Keep these in muscle memory. They answer 80% of "what's wrong with my setup" questions:

```bash
# Check ECC install
ls ~/.claude/agents/ | wc -l
ls ~/.claude/skills/ | wc -l
ls ~/.claude/commands/ | wc -l

# Check Claude Code version
claude --version

# Check project state
git status
git log --oneline -10
git branch --show-current

# Check session state
head -20 docs/PROGRESS.md
tail -30 docs/PROGRESS.md  # next-session prompt lives here

# Check project Claude setup
ls .claude/
ls .claude/commands/
cat .claude/settings.json

# Check permissions
ls -la .claude/hooks/  # are hook scripts executable?

# Check for accidentally committed secrets
git log -p -- .env 2>/dev/null | head -20
git log --all --full-history -- .env

# Check disk usage of Claude projects
du -sh ~/.claude/projects/*/ 2>/dev/null | sort -h | tail -10

# Check if hooks work manually
bash .claude/hooks/post-edit.sh  # or whatever your hook is

# Network sanity check
curl -I https://api.anthropic.com
```

---

## Final Tips

- **Most problems are context problems.** If Claude is doing something weird, the fix is usually "restart the session and give better context" not "argue with Claude harder."
- **Files are the source of truth.** If `PROGRESS.md` says X and Claude says Y, trust the file.
- **When in doubt, commit.** A committed state is a recoverable state. An uncommitted one is a gamble.
- **Read the error message.** Really read it. The first error is usually the real one; later errors are often cascading.
- **Reproduce before fixing.** If you can't reproduce a bug reliably, any "fix" is a guess.

See also:
- [06-SESSION-WORKFLOW.md](./06-SESSION-WORKFLOW.md) for preventive workflow
- [10-CHECKLISTS.md](./10-CHECKLISTS.md) for pre/post-session checks that prevent most of these issues
