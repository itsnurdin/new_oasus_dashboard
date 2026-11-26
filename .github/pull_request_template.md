## What and why

<!-- One or two sentences. Link the phase (docs/PROGRESS.md) and any decision (docs/DECISIONS.md / ADR). -->

## Changes

- 

## Evidence

<!-- Paste the result lines, not "tests pass". Every data claim names chart + trading day ("7-8 Sep") + UTC time. -->

| Check | Result |
|---|---|
| `make check` (web Biome + tsc / api gofmt + vet + golangci-lint) | |
| `make test` (vitest / go test -race) | |
| `make contract` (Redocly + types no diff) | |
| `node scripts/verify-fixtures.mjs` | |
| e2e / screenshots (light + dark) when UI changed | |

## Checklist ([CHECKLIST.md](../CHECKLIST.md))

- [ ] No secret, password or `.env` content; env variables named only (R4)
- [ ] No machine-specific absolute path, no VM host baked into code (R17)
- [ ] Nothing in this PR writes to the VM or any database (R16); deploy steps are user-run instructions
- [ ] Every sst record still renders (nothing hidden); tokens verbatim (no CSS case transforms)
- [ ] Contract changed first when an API shape changed
- [ ] Docs updated (PROGRESS, DECISIONS/ADR, runbook) where the change affects them
- [ ] No Claude attribution in commits (R1)
