# New PC setup — continue OASUS deployment on another computer

> Canonical in the hub `new_main_crypto/docs/workspace/` (mirrored). Written 2026-11-12 from the setup of the first Windows
> laptop. Never move secrets through git, the hub, memory or chat: `.env*`, `*.pem`, `~/.claude/.credentials.json`, tokens.
> After setup, run the checks in section 9 and then follow `START-HERE.md`.

## 1. Accounts and access (ask the user)
| Need | How |
|---|---|
| GitHub access to the 6 private repos (owner `itsnurdin`) | log in as the owner, or as a collaborator account (the first laptop uses `nurdins-dci` through Git Credential Manager; it must be added as collaborator to `new_main_aqset_story-` too) |
| claude.ai account for Claude Code | same account as before (connectors and synced skills follow the account) |
| SSH key for the VM | a new key per PC, public key registered on the VM by a PC that already has access (`SERVER-AND-ACCESS.md` section 3) |
| Lucid + Google Sheets/Drive connectors | authorise in claude.ai connector settings (or `/mcp`) with the account that can open the Lucid doc and the sheet (`memory/reference_external_sources.md`) |

## 2. Software
| Tool | Version used | Notes |
|---|---|---|
| Git for Windows (or system git) | 2.50 | Git Credential Manager for GitHub login |
| Python | 3.10 (CPython, with the `py` launcher on Windows) | every command uses `py -3.10` (Windows) / `python3.10` (Linux/macOS). Another `python` on PATH (e.g. Miniconda 3.13) is fine but not used by the docs |
| Python packages | `py -3.10 -m pip install numpy==2.2.6 pandas==2.3.3 pytz==2025.2 python-dateutil==2.9.0.post0 pydantic==2.13.3 pytest==9.1.1 pytest-cov==7.1.0` (versions that produced the loaded rows on the first laptop, 2026-11-12; B needs pydantic + dateutil, A needs numpy/pytz, pipeline scripts pandas; `psycopg2-binary` only for live adapters) | C (`new_main_aqset_story`) is stdlib-only. Python 3.10 is end-of-life since Oct 2026: the last Windows installer is 3.10.11 (python.org); running the suites on 3.11+ is untested |
| Node.js | 22 LTS (npm, npx) | Claude Code, graft MCP/helpers, dashboard frontend |
| Docker Desktop | 28+ | local dashboard viewer `new_main_dashboard/docker-compose.local.yml` (ports 3100/8100); `new_oasus_dashboard` Go checks run in the `golang:1.27.4-trixie` container (`make test-api-docker`), because a local Go is not required and Windows Application Control can block self-built test binaries |
| bun | 1.3.14 (pinned in `new_oasus_dashboard/web/package.json` `packageManager`) | `new_oasus_dashboard/web`: `bun install --frozen-lockfile`, `bun run check / typecheck / test / build`; install with `npm i -g bun@1.3.14` or the bun installer |
| Playwright chromium | as locked in `web/bun.lock` | `cd new_oasus_dashboard/web && bunx playwright install chromium` (e2e and `bun run screenshots`) |
| OpenSSH client | bundled with Git / Windows | alias `oasusserver` |
| Git Bash | with Git for Windows | runs `*.sh` helpers (`refresh_sept45_check.sh` with `PYTHON="py -3.10"`) |

## 3. Git settings BEFORE cloning (Windows)
```powershell
git config --global core.autocrlf input        # one EOL policy for all repos (LF in the index)
git config --global core.longpaths true
# optional, needs Windows Developer Mode: real symlinks for data_source/rows_sept_nmc_A_raw/*_V5_maincrypto.csv
git config --global core.symlinks true
```
Without symlinks the six `*_V5_maincrypto.csv` raw-A files are 23-24-byte placeholders; the runner reads the real
`*_new_maincrypto.csv` automatically, and `bootstrap_workspace.py` reports the state.

## 4. Clone the six repos side by side
Pick any folder as the workspace root `<ROOT>` and run from it:
```powershell
git clone https://github.com/itsnurdin/new_main_crypto.git new_main_crypto
git clone https://github.com/itsnurdin/new_main_aqsingle.git new_main_aqsingle
git clone https://github.com/itsnurdin/new_main_aqset_story-.git new_main_aqset_story     # folder WITHOUT the dash
git clone https://github.com/itsnurdin/new_main_dashboard.git new_main_dashboard
git clone https://github.com/itsnurdin/new_main_aqset.git new_main_aqset
git clone https://github.com/itsnurdin/new_oasus_dashboard.git new_oasus_dashboard
py -3.10 new_main_crypto/tools/workspace/bootstrap_workspace.py --write-root-claude
```
`--write-root-claude` writes `<ROOT>/CLAUDE.md` (imports START-HERE) and `<ROOT>/.claude/settings.json` (deny list,
`includeCoAuthoredBy: false`) so a Claude session opened in the root sees the onboarding and the guardrails (the root is not a
repo; these two files are machine-local copies of the hub templates in `docs/workspace/templates/`).

## 5. VM access
Follow `SERVER-AND-ACCESS.md` section 3 (new key, register the public key, `~/.ssh/config` block `Host oasusserver`), then test
read-only: `ssh oasusserver "docker ps --format '{{.Names}} {{.Status}}'"`. If the old shared key `oasus-m0.pem` is still in
use: it was committed to repo A history on 2026-10-27 — rotating it is an open user action (`Progress/14` security log).

## 6. Claude Code (user level, not in any repo)
1. Install: `npm i -g @anthropic-ai/claude-code`, run `claude`, `/login` with the same account. Do not copy `.credentials.json`.
2. ECC framework (affaan-m/everything-claude-code) v1.9.0, profile developer: run its installer for `~/.claude`, or copy
   `~/.claude/{rules,agents,commands,skills,hooks,ecc,AGENTS.md}` from the old PC. Check: 9 files in `rules/common`, 28 agents.
3. User skills that exist only on the old PC (copy the folders into `~/.claude/skills/`): `council`, `next-action`,
   `run-in-session`, `operator-action`, `grill-me`, `fix-blocker`, `ecc-deployment-scaffold` (OASUS sessions use mainly
   workflow-authoring (built in), council, next-action).
4. `~/.claude/CLAUDE.md` (`@RTK.md`) + `~/.claude/RTK.md`; optional `rtk` 0.38 binary.
5. `~/.claude/settings.json` — recreate with `/config` (do not copy the file: it holds absolute paths): model opus, effort
   xhigh, `enableWorkflows: true`, permissions default mode `auto`, and **add `"includeCoAuthoredBy": false`** (R1: no Claude
   attribution in commits; this key was missing on the first laptop, see `memory/feedback_no_claude_attribution.md`).
6. Plugins (optional): `/plugin marketplace add JuliusBrussee/caveman` + `/plugin install caveman@caveman` (status line, terse
   mode); `session-tracker` is a local mod from the old PC (copy `~/.claude/mods/session-tracker` or skip).
7. Connectors: authorise Lucid, Google Drive, Google Sheets (and Claude Docs) for the account; smoke-test by reading the Lucid
   doc `7d4d5eba-4df4-4540-b1e5-6b31e9859e7c` and the sheet tab `sept 2026`.
8. Memory: Claude auto-memory is per path, so it starts empty on a new PC. The workspace memory is
   `new_main_crypto/docs/workspace/memory/` (read through START-HERE / session protocol); optionally copy its files into the
   new auto-memory folder once.

## 7. Repo-level Claude settings
Each repo has `.claude/settings.json` (deny list, hooks) and `.mcp.json` (graft code index, `npx -y @nanonets/graft mcp`).
Hooks are wired through `$CLAUDE_PROJECT_DIR` and need `bash` (Git Bash on Windows); approve the graft MCP server the first
time a session starts inside a repo. `.claude/settings.local.json` is personal and gitignored.

Optional - graft code index: the repos ship no `graft/` index folder (checked 2026-11-13: none of the five clones then in use had one). The
index is built on demand by the graft MCP server / CLI (`npx -y @nanonets/graft ...`, needs Node.js) inside a repo, and the
`.claude/skills/graft` skill uses it only when `graft/` exists; without it, sessions fall back to normal search (Grep/Glob/Read).
Nothing else in the setup depends on it.

## 8. Do NOT copy
`.env`, `.env.*` (except `*.env.example`), `*.pem`, `*.key`, `id_*`, `~/.claude/.credentials.json`, `gitlab-*token*`,
`new_main_aqset/test-ai.py` (holds a real API key; rotate it if it was ever shared).

## 9. Verify the PC (all must pass before deployment work)
```powershell
py -3.10 new_main_crypto/tools/workspace/bootstrap_workspace.py --fetch           # repos, branches, mirrors, Python, symlinks
cd new_main_crypto;      py -3.10 -m pytest tests/unit/test_workspace_tools.py -q; cd ..
cd new_main_aqset_story; py -3.10 -m pytest tests -q; cd ..
cd new_main_dashboard/backend/migrations; py -3.10 -m pytest -q; cd ../../..
cd new_oasus_dashboard/web; bun install --frozen-lockfile; bun run check; bun run typecheck; bun run test; cd ..
node scripts/verify-fixtures.mjs; node --test scripts/mock-api.test.mjs scripts/lib/fixture-counts.test.mjs; cd ..
ssh oasusserver "docker ps --format '{{.Names}}'"                                  # read-only
```
Then read `START-HERE.md`. For the Set Story VM loads, run the launcher of `prompt/NEXT-SESSION-MASTER-PROMPT.md`. For the new
dashboard (`new_oasus_dashboard` P2+, deployment PC), run the launcher of `new_oasus_dashboard/docs/prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md` (planning docs: `new_oasus_dashboard/docs/deployment/`).
