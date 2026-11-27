---
name: feedback-vm-write-needs-go-each-time
description: "Every write to the VM (sst migration, file, docker) needs the user's explicit go for that write, after preview + backup + dry-run; nothing hidden"
metadata:
  type: feedback
---

The VM `oasusserver` is read-only for Claude (R16, "Jangan mengubah script di SERVER"). A write happens only after: (1) the mapped rows / preview are shown, (2) a read-only COPY backup exists, (3) a `BEGIN..ROLLBACK` dry-run gave the expected counts, (4) the user said "go" for THAT migration. Approval of one migration does not cover the next. Report rows the sheet omits instead of dropping them ("nothing hide").

**Why:** 2026-10-23 a load was committed before confirmation and the user objected; since then every load (021-040) followed preview -> backup -> dry-run -> go -> apply -> verify. The session permission classifier may also refuse a remote write after approval; then the user runs the prepared command and Claude verifies read-only.

**Update 2026-11-12 (user, standing approval):** "go, selalu allow untuk lakukan dry-run dan apply ke server" - for a PREPARED `sst` migration Claude may run the dry-run and the apply itself without asking again, still in order backup -> dry-run (expected counts) -> apply -> read-only verify, and report the result. Any other VM write (files, docker, scripts) still needs a fresh go.

**How to apply:** `docs/workspace/DEPLOYMENT-CHECKLIST.md` gates, `docs/workspace/Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md` commands; never TRUNCATE/DROP; one trading-day window per migration. Related: [[project-set-story-deployment]].
