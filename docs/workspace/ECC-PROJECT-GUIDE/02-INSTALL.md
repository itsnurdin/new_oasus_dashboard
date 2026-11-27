# 02 — Installing ECC

> Getting from zero to a fully configured `~/.claude/` in about five minutes. This chapter covers prerequisites, the install itself, verification, common errors, updates, and uninstallation. Read it once, then come back to it when something breaks.

---

## 1. Prerequisites

Before you install ECC, make sure the machine has three things:

### 1.1 Node.js 18 or newer

ECC's installer, hook scripts, and utility scripts all run on Node. 18 is the minimum; 20 LTS or 22 LTS is recommended.

Check what you have:

```bash
node --version
```

If that prints `v18.x.x` or higher, you are set. If it prints nothing, or a lower version, install Node from [nodejs.org](https://nodejs.org) or via your package manager:

```bash
# macOS (Homebrew)
brew install node

# Linux (nvm — recommended so you can update easily)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
nvm install 20
nvm use 20

# Windows (winget)
winget install OpenJS.NodeJS.LTS
```

### 1.2 Git

You need git to clone the repo and (optionally) to pull updates later.

```bash
git --version
```

If missing: `brew install git` on macOS, `apt install git` / `dnf install git` on Linux, `winget install Git.Git` on Windows.

### 1.3 Claude Code CLI

ECC configures `~/.claude/`, which only matters if Claude Code is actually installed. If you have never installed it, do so first:

```bash
# Preferred: npm global install
npm i -g @anthropic-ai/claude-code

# Alternative: one-line installer
curl -fsSL https://claude.ai/install.sh | sh
```

Verify:

```bash
claude --version
# Expected: claude x.y.z or similar
```

On first launch, `claude` will prompt you to authenticate. Do that now — ECC won't help you through auth. Once you can type `claude` in any directory and get a working REPL, you are ready.

---

## 2. The Five Install Steps

At a high level:

```
1. Clone the ECC repo
2. Run `npm install` inside it       <-- REQUIRED, commonly skipped
3. Choose a profile
4. Run `./install.sh --profile <name>`
5. Verify
```

Now in detail.

### Step 1 — Clone the repo

Pick a home for the ECC source. It does not have to live in your project — ECC installs *from* here *to* `~/.claude/`, so treat this as a toolchain install.

```bash
cd ~/Downloads     # or ~/src, or wherever you keep tools
git clone https://github.com/affaanmustafa/everything-claude-code.git
cd everything-claude-code
```

If you already have the repo somewhere, `cd` into it. If you downloaded a zip, `unzip` it and `cd` into the resulting directory.

### Step 2 — Run `npm install` (THIS IS REQUIRED)

This is the step that trips people up. The installer script and several hook scripts depend on `ajv` (a JSON schema validator). If you skip `npm install`, the installer will crash with `Cannot find module 'ajv'`.

```bash
npm install
```

You should see something like:

```
added 47 packages in 3s
```

No warnings are blocking. A few deprecation warnings for transitive dependencies are normal — ignore them.

> **Why is this needed?** ECC's installer validates every agent, skill, command, and hook file against a JSON schema before copying it, so you don't get a half-broken install. The validator is `ajv`, and `ajv` is a dependency in `package.json`. If you never run `npm install`, `node_modules/` is empty and the installer can't load `ajv`.

### Step 3 — Choose an install profile

ECC ships five profiles. Each is a curated bundle — you don't have to pick files by hand.

| Profile | Agents | Skills | Commands | Best For |
|---------|--------|--------|----------|----------|
| **core** | ~10 | ~15 | ~20 | Trying ECC out; constrained context; minimal footprint |
| **developer** | ~25 | ~40 | ~50 | Day-to-day coding work in any language |
| **security** | ~15 | ~25 | ~30 | Security audits, penetration testing, code review |
| **research** | ~12 | ~20 | ~25 | Architecture research, prototyping, exploration |
| **full** | 30 | 53 | 62 | Everything. Power users. Will cost more context tokens. |

If you don't know, pick **developer**. It's the daily driver profile and what most of this guide assumes. You can always add more later with a second install.

### Step 4 — Run the installer

```bash
./install.sh --profile developer
```

What you'll see (abridged):

```
ECC Installer v1.9.0
Profile: developer
Target:  /Users/<you>/.claude/

[ok] Validating source files
[ok] Creating ~/.claude/ directories
[ok] Installing 25 agents
[ok] Installing 40 skills
[ok] Installing 50 commands
[ok] Installing 30 hook scripts
[ok] Installing 45 rules
[ok] Merging settings.json
[ok] Writing install manifest

Install complete. Run `claude` in any project to use ECC.
```

If you see red text instead of `[ok]`, jump to Section 5 (Common Install Errors).

### Step 5 — Verify

See Section 3 below.

---

## 3. Verification: What to Check After Install

After a successful install, run each of these and confirm the counts. If something is wildly off, the install did not complete — rerun it.

```bash
# 1. ~/.claude/ exists and has the expected subdirectories
ls ~/.claude/
# Expected: agents/ skills/ commands/ rules/ hooks/ scripts/ settings.json CLAUDE.md ...

# 2. Agent count
ls ~/.claude/agents/ | wc -l
# Expected: 30 (full profile) or the count for your chosen profile

# 3. Skill count
ls ~/.claude/skills/ | wc -l
# Expected: 53 (full) / fewer for other profiles

# 4. Command count
ls ~/.claude/commands/ | wc -l
# Expected: 62 (full) / fewer for other profiles

# 5. Hook script count
ls ~/.claude/scripts/hooks/ | wc -l
# Expected: ~30

# 6. settings.json is valid JSON
node -e "JSON.parse(require('fs').readFileSync(require('os').homedir() + '/.claude/settings.json'))" && echo "valid"
# Expected: valid
```

If you want a one-liner that checks everything:

```bash
for d in agents skills commands rules; do
  printf "%-10s %s\n" "$d" "$(ls ~/.claude/$d 2>/dev/null | wc -l)"
done
```

### Smoke test: launch a session

The real verification is launching Claude Code in a test directory and checking that the extras are live:

```bash
mkdir -p /tmp/ecc-test && cd /tmp/ecc-test
claude
```

Once the REPL is up, try:

```
/plan         # should print the planning workflow, not "unknown command"
/tdd          # should print the TDD workflow
```

If both commands work, ECC is installed correctly and ready. Exit with `/exit` or Ctrl-D.

---

## 4. What Got Installed Where

A quick map so you know what ECC touched. Nothing is installed outside `~/.claude/` unless you explicitly opted in.

```
~/.claude/
  |- CLAUDE.md              # global instructions, auto-loaded every session
  |- settings.json          # hooks, permissions, allowed tools
  |- agents/
  |   |- planner.md
  |   |- code-reviewer.md
  |   |- tdd-guide.md
  |   |- ...                # 25-30 agents depending on profile
  |- skills/
  |   |- python-patterns/
  |   |   `- SKILL.md
  |   |- tdd-workflow/
  |   |- ...                # 40-53 skills
  |- commands/
  |   |- plan.md
  |   |- tdd.md
  |   |- code-review.md
  |   |- ...                # 50-62 commands
  |- rules/
  |   |- common/            # language-agnostic rules
  |   |- python/
  |   |- typescript/
  |   |- golang/
  |   |- ...
  |- scripts/
  |   `- hooks/             # Node.js hook scripts invoked by settings.json
  |- mcp_servers.json       # optional MCP config (only if you enabled it)
  `- .ecc-manifest.json     # what ECC installed (for updates/uninstall)
```

The `.ecc-manifest.json` file is how the installer knows what it put where. Don't delete it unless you are uninstalling.

---

## 5. Common Install Errors and Fixes

### Error: `Cannot find module 'ajv'`

```
Error: Cannot find module 'ajv'
Require stack:
- /Users/you/Downloads/everything-claude-code/scripts/validate.js
```

**Cause:** you skipped `npm install`.

**Fix:**

```bash
cd /path/to/everything-claude-code
npm install
./install.sh --profile developer
```

### Error: `EACCES: permission denied` on `~/.npm`

```
npm ERR! Error: EACCES: permission denied, mkdir '/Users/you/.npm/_cacache/...'
```

**Cause:** at some point in the past you ran `sudo npm install`, and now root owns files in `~/.npm`. This is a common, annoying historical footgun.

**Fix (macOS / Linux):**

```bash
sudo chown -R $(whoami) ~/.npm
```

Then retry `npm install`. Never use `sudo` with npm again — use a version manager like `nvm` instead.

### Error: `Permission denied: ./install.sh`

```
zsh: permission denied: ./install.sh
```

**Cause:** the install script isn't marked executable (common after unzip or certain git configs).

**Fix:**

```bash
chmod +x install.sh
./install.sh --profile developer
```

### Error: `claude: command not found` during verification smoke test

**Cause:** Claude Code CLI isn't installed or isn't on your PATH.

**Fix:**

```bash
npm i -g @anthropic-ai/claude-code
# If still not found, check your PATH includes the npm global bin:
npm bin -g
# Add that directory to PATH in ~/.zshrc or ~/.bashrc if it's missing
```

### Error: `settings.json` is invalid JSON after install

Very rare, usually only if you had a pre-existing `~/.claude/settings.json` with comments (JSON doesn't allow comments) and the installer tried to merge into it.

**Fix:** back up and reset:

```bash
mv ~/.claude/settings.json ~/.claude/settings.json.bak
./install.sh --profile developer --force
```

Then manually re-add anything you wanted from the backup.

### Error: hooks don't seem to run

If you see the commands install fine but hooks never trigger on tool use:

1. Check that `~/.claude/settings.json` has a `hooks` key.
2. Check that hook script paths in `settings.json` are absolute (`/Users/you/.claude/scripts/hooks/foo.js`), not relative.
3. Check scripts are executable: `chmod +x ~/.claude/scripts/hooks/*.js`.

---

## 6. Updating ECC

ECC is versioned. To pull the latest curated content:

```bash
cd /path/to/everything-claude-code
git pull
npm install            # in case dependencies changed
./install.sh --update  # preserves your customizations where possible
```

The `--update` flag tells the installer to diff against the manifest and only replace ECC-owned files. Your local customizations (anything you added by hand that isn't in the manifest) are left alone.

If you want a clean slate instead:

```bash
./install.sh --profile developer --force
```

`--force` overwrites without diffing. Use this if an update misbehaves.

---

## 7. Uninstalling

There are two ways, depending on how clean you want to be.

### Full clean uninstall (ECC-owned files only)

If you kept `.ecc-manifest.json`, the installer can reverse itself:

```bash
cd /path/to/everything-claude-code
./install.sh --uninstall
```

This removes only the files ECC put there. Your own additions to `~/.claude/` — custom agents, custom skills, hand-edited CLAUDE.md sections not owned by ECC — survive.

### Nuclear option (remove all of `~/.claude/`)

> **Warning:** this deletes *everything* under `~/.claude/`, including any personal files you added, your auth credentials, and any session history. Back up first.

```bash
# Back up first
mv ~/.claude ~/.claude.bak.$(date +%Y%m%d)
# Then (if you really want to) reinstall Claude Code auth
claude  # will prompt to re-authenticate
```

After the backup, you can `./install.sh --profile developer` fresh.

---

## 8. Multi-Profile Installs

You can layer profiles. Say you installed `developer` last week and now want to add `security`:

```bash
./install.sh --profile security --additive
```

The `--additive` flag merges `security` content *into* your existing install without removing `developer` content. The installer is smart enough to skip files already present.

If you want to switch profiles entirely (e.g., from `developer` to `full`), omit `--additive`:

```bash
./install.sh --profile full --force
```

---

## 9. Safety Analysis — What ECC Does and Does Not Send

Because ECC installs scripts that run on your machine as PostToolUse and PreToolUse hooks, you should know what they can see. Short answer: everything ECC ships is local-only, no telemetry, no network calls by default.

**What runs by default after install:**

- Formatters (prettier, black, rustfmt, gofmt, etc.) — only if the binary is present on your PATH.
- Linters (eslint, ruff, clippy, golangci-lint) — same condition.
- Secret scanners — regex-based, local-only, no upload.
- Progress logging — writes to `~/.claude/sessions/` on your disk.

**What does NOT run unless you opt in with an env var:**

- `governance-capture` hook — requires `ECC_GOVERNANCE_ENABLED=1`. Sends tool-use metadata to a governance endpoint you configure. Off by default.
- `insaits-security-wrapper` — requires `INSAITS_API_KEY`. Routes through an external policy engine. Off by default.
- Any MCP server — only activates if you add it to `~/.claude/mcp_servers.json`.

**What ECC never does:**

- Phone home to the author's servers.
- Transmit file contents anywhere.
- Install packages globally (npm, brew, etc.) as a side effect.
- Modify files outside `~/.claude/`.
- Change your shell configuration.

If you are operating in a regulated environment and need to prove this, the install manifest at `~/.claude/.ecc-manifest.json` lists every file ECC touched and its sha256 hash. Every hook script is plain Node.js — auditable with `cat` and `grep`.

---

## 10. Verification Checklist (Copy-Paste)

Run this block after install. Everything should print a number or `valid`. If anything fails, see Section 5.

```bash
echo "=== ECC Install Verification ==="
for d in agents skills commands rules; do
  count=$(ls ~/.claude/$d 2>/dev/null | wc -l | tr -d ' ')
  printf "%-10s %s files\n" "$d" "$count"
done
if [ -d ~/.claude/scripts/hooks ]; then
  hc=$(ls ~/.claude/scripts/hooks 2>/dev/null | wc -l | tr -d ' ')
  printf "%-10s %s files\n" "hooks" "$hc"
fi
if [ -f ~/.claude/settings.json ]; then
  node -e "JSON.parse(require('fs').readFileSync(require('os').homedir() + '/.claude/settings.json')); console.log('settings.json valid')"
fi
if [ -f ~/.claude/.ecc-manifest.json ]; then
  v=$(node -e "console.log(JSON.parse(require('fs').readFileSync(require('os').homedir() + '/.claude/.ecc-manifest.json')).version)")
  echo "ECC version: $v"
fi
echo "=== Done ==="
```

Expected output for a `developer` profile install:

```
=== ECC Install Verification ===
agents     25 files
skills     40 files
commands   50 files
rules      45 files
hooks      28 files
settings.json valid
ECC version: 1.9.0
=== Done ===
```

---

## 11. Next Steps

You are installed. Now:

1. Open any project directory in your terminal.
2. Run `claude`.
3. Type `/plan` and describe what you want to build.

That's the normal working loop. The next chapter explains the layout of `~/.claude/` in detail so you know where to poke when you want to customize something.
