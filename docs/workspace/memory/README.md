# `docs/workspace/memory/` - OASUS workspace memory (SSOT)

Last verified: 2026-11-12

## Purpose
Durable notes for Claude Code sessions: the user's working-style feedback, current project facts and references. This
folder is the single home of the workspace memory (canonical in the hub `new_main_crypto`, mirrored into every repo by
`tools/workspace/sync_workspace_docs.py`). It replaced the per-repo `memory/` copies on 2026-11-12, because those copies
had drifted and Claude auto-memory is tied to one PC's absolute path.

## Contents
| Item | What it is for |
|------|----------------|
| `MEMORY.md` | Index, read at session start (session-protocol step 8): always-apply feedback, current facts, history |
| `feedback*.md` | How the user wants work done (chart+day context, natural output, VM write approval, no attribution, ...) |
| `project_*.md` | Current project facts (workspace layout, deployment, SST numbering, engines) |
| `reference_*.md` | External ids and services (Lucid, gsheet, VM, GitHub) |
| `archive/` | Notes about old layouts or finished phases (kept for history, not current) |

## How it is used
- `START-HERE.md` section 6 summarises the always-apply feedback; this folder has the full notes.
- New note: one file with frontmatter (`name`, `description`, `metadata.type`), a line in `MEMORY.md`, then sync + commit.
- Optional on a new PC: copy these files into the Claude auto-memory folder of the new path; the hub stays the source.
- Never store secrets, tokens or private keys here.

## Related
- `../START-HERE.md`, `../../../.claude/rules/session-protocol.md`, `../../../.claude/rules/workspace-ssot.md`
