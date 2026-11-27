# OASUS workspace memory — index (canonical in the hub, mirrored into every repo)

Read at session start (`.claude/rules/session-protocol.md` step 8). One fact per file; add a line here for each new note.
Claude auto-memory (`~/.claude/projects/<path-key>/memory/`) is per-PC and per-path; copy durable notes from it into this
folder at session end, then run `sync_workspace_docs.py --apply`.

## Always apply (user feedback = working style)
- [Chart + day context](feedback-always-chart-and-day-context.md) -- every label/row/diff names chart, trading day (e.g. 8-9 Sep) and date+time
- [Natural output, no hardcode](feedback_natural_output_no_hardcode.md) -- labels/glossary come from the engine (Lucid rules); hardcodes only as approved CSV rows; no label missing
- [VM write needs a go each time](feedback_vm_write_needs_go_each_time.md) -- backup -> dry-run -> apply -> verify; since 2026-11-12 a PREPARED sst migration may be dry-run + applied without a new go (standing approval); other VM writes still need a go
- [No Claude attribution](feedback_no_claude_attribution.md) -- no Co-Authored-By/Generated-with in commits (R1); incident 5d408ce
- [Single Story: local vs sheet only](feedback_single_story_local_vs_sheet_only.md) -- never compare with the VM when fixing Single Story
- [Single Story update workflow](feedback_single_story_update_workflow.md) -- raw A untouched; B logic changes; rerun refresh script + republish PETH artifact
- [Autonomous: don't pause to ask](feedback_autonomous_no_pause.md) -- in master-prompt/workflow runs pick the faithful path and proceed; ask only for real user decisions
- [Heavy tasks -> sub-agent](feedback_heavy_tasks_sonnet_subagent.md) -- heavy/OOM-prone runs go to a dedicated sub-agent
- [Skill questions are informational](feedback_skill_discovery_informational_first.md) -- "is there a skill for X" = survey, not execution

## Current project facts
- [Workspace layout 2026-11-12](project_workspace_layout_20261112.md) -- 5 sibling repos, hub new_main_crypto, generic root, C = new_main_aqset_story
- [Set Story deployment](project_set_story_deployment.md) -- day-by-day VM sst loads from System C; live state in DEPLOYMENT-PLAN.md
- [SST #Set numbering](project_sst_set_numbering.md) -- #Set=N per trading day across all charts; standard text lives in sst-set-story.md
- [Locked engine nmc+newaq](project_locked_engine_nmc_newaq.md) -- 2026-10-18 user locked new_main_crypto + new_main_aqsingle; similarity vs legacy / server
- [new_main_crypto refactor](project_new_main_crypto_python_refactor.md) -- System A clean-arch port of reference_main_crypto2 (status of June 2026)
- [new_main_aqsingle rewrite](project_new_main_aqsingle_rewrite.md) -- System B rewrite, 100% vs monolith (status of July 2026)
- [External sources](reference_external_sources.md) -- Lucid doc id, gsheet id/tab, VM, GitHub remotes, PETH artifact
- [ECC framework](reference_affaan_ecc_star_anomaly.md) -- ECC (everything-claude-code) is the user's ~/.claude; don't re-raise the star alarm
- [System lineage map](../SYSTEM-LINEAGE-MAP.md) -- 2 references -> 4 refactor packages / 3 lineages (report: ../SYSTEM-LINEAGE-MAP-REPORT.md)

## History (archive/ — old layouts and finished phases; do not treat as current)
- [OASUS bootstrap 2026-04-11](archive/project_oasus_bootstrap.md) -- oasus_dev with main_crypto / refactor_crypto / aq_flink_system
- [Repo split 2026-10-27](archive/project_main_repo_split_20261027.md) -- oasus_dev/main-repo/ split into 4 GitHub repos (superseded by the 2026-11-12 layout)
- [Fix -> rerun -> dashboard (May 2025)](archive/feedback_fix_rerun_dashboard.md) -- pipeline_dashboard on :8801 (no longer in any repo)
- [main_crypto tracker internals](archive/project_main_crypto_tracker.md) -- legacy main_crypto track insertion / companion rules
- [System A parity milestone](archive/project_system_a_parity_milestone.md) -- legacy S119 parity numbers
- [System B repo + parity](archive/project_system_b_repo_and_parity.md) -- legacy nested main_aqsingle repo and D-007 parity
