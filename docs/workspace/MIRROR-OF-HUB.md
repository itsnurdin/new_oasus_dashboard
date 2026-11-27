# MIRROR - do not edit files in this folder

This `docs/workspace/` tree is a generated **mirror** of the canonical OASUS workspace SSOT in the hub
repo **`new_main_crypto`** (`new_main_crypto/docs/workspace/`, a sibling folder in the same workspace root).

- Edit the hub copy only, then run from any repo:
  `python ../new_main_crypto/tools/workspace/sync_workspace_docs.py --apply`
  and commit the hub and every mirror repo.
- Check for drift: `python ../new_main_crypto/tools/workspace/sync_workspace_docs.py --check`
- Start reading at `docs/workspace/START-HERE.md`.

Edits made here are overwritten by the next sync.
