# Runbook: parity checks

Parity proves that the new stack shows the same data as the old one, and that it shows MORE where the old frontend
hid records. Every reported difference names the chart, the trading day ("7-8 Sep") and the UTC date + time.

## Level 1: contract fixtures (offline, every CI run)

```bash
node scripts/verify-fixtures.mjs
```

- Every fixture validates against `contracts/openapi.yaml`.
- Sept 2026: per-day list count = data length = grouped Zone 1 sum; grouped = 6 charts in gsheet order;
  total = `snapshot.sstSeptTotal` of `contracts/fixtures/v1/INDEX.json` (a dated snapshot, not an invariant).
- Baseline counts per trading day D (rows; sum 889 at snapshot 2026-11-27, historical only; the fixtures were captured 2026-11-26 and the live `sst` count is to be re-measured; compare old vs new dashboard on the same live API, see [RISKS-AND-BUGS.md](RISKS-AND-BUGS.md) risk 4; source `snapshot.sstSeptPerDay` in `INDEX.json`): 01:17 02:15 03:12 04:27 05:37 06:36 07:14 08:58 09:55 10:37 11:12 12:47
  13:39 14:7 15:23 16:26 17:16 18:16 19:24 20:20 21:37 22:42 23:13 24:42 25:29 26:49 27:53 28:49 29:20 30:17.

## Level 2: Go API vs fixtures (P5, CI)

- Handler tests serve each v1 fixture request against a test database seeded from the same fixtures and compare the
  body with the fixture after `JSON.parse`-style normalisation (key order kept, numbers compared as numbers).
- Volatile fixtures (`INDEX.json` `volatile: true`: health, crypto, forex, crypto-test, pair history) are compared by
  schema only.

## Level 3: live dual-run (P5, read-only, before the flip)

1. For every date in `/api/v1/sst/dates` and every Sept 2026 day: GET `sst/`, `sst/grouped`, `sst/winners` from the
   FastAPI and from the Go API (through `docker exec` of the web container or a read-only tunnel; never publish the API).
2. Pipeline: GET `pipeline/{chart}?date_from=2026-09-01&date_to=2026-09-30&limit=5000` for the six charts.
3. Diff after normalisation. Gate: diff = 0 for all non-volatile bodies.
4. Record the run (date, commit, counts, diff = 0) in `docs/PROGRESS.md`.

## Level 4: UI parity (P2-P4)

- Playwright (stubbed from fixtures): for each Sept day, rendered sub-rows per chart = fixture `count`; sum = `snapshot.sstSeptTotal`.
- Regression anchor: fxeth 7-8 Sep, 2026-09-08 02:55 UTC shows three sub-rows (ids 31976 `FrA1-cMR AC` `None`,
  31977 `cMRE-Landing` `None`, 31978 `regSVA` `#dePrio`).
- Old FE vs new FE: the new FE shows more statuses by design. Generate the list of minutes where same-minute records
  carry different statuses (old FE showed only the first) and get the user's sign-off on that delta list.

## Known data facts (not regressions)

| Fact | Status |
|---|---|
| Pipeline Sept 2026 snapshot (`pipelineSeptTotal`, pbtc 1923 on 2026-11-26) vs documented 11,265 (pbtc 1922) | cause UNVERIFIED; parity is against live data |
| VM pipeline serves 12 columns (no `DomainName`) | VM drift (D15) |
| `/crypto-test/{mexico,rio}` and `/forex/{mexico,rio}` are empty | data side |
| Winners empty for every Sept 2026 day | legacy filter (D8) |
| id 55 `zone=''` leaks into zone filters (May 2025) | kept in v1, excluded in v2 (D10) |
