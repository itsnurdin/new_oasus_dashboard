# pipeline/rows

**What it holds.** The Pipeline Data page source: the six System B Single Story files `{chart}_V5_maincrypto.csv`
(`aeth`, `abtc`, `peth`, `pbtc`, `fxeth`, `fxbtc`) in the read-only folder `OASUS_PIPELINE__ROWS_DIR`. Kind: adapter;
never writes, owns no table. Routes: `GET /api/v1/pipeline/all` and `GET /api/v1/pipeline/{pair}`.

**Live Single Story rows (D-48, release v0.1.30).** Source: views `pipeline_live_serving` (`serving_enabled`,
`horizon_td`) and `pipeline_live_row` of migration P3_032 (`new_main_dashboard/backend/migrations/oasus/sql/`), found
through the session search_path (`oasus_v1,public` on the VM), read as role `oasus_ro` with SELECT only
(`repository/live.go`; parameters: the chart enum and ISO dates only).
- The switch is read ONCE per request (`Service.Live`): `to_regclass` of both views (applying P3_032 needs no restart),
  then the switch and the horizon. Missing views, switch off, no horizon, a nil database (exportopenapi) or an
  unreadable switch (logged at error level with the cause, never sent) = serving off: the CSV answer exactly as v1.
- Serving on: the CSV rows whose trading day (`time + 7 h`, ET clock as stored) is above `horizon_td` are not served
  (the ledger owns those days; a time that does not parse stays: nothing hide), and the live rows of the chart
  (not withdrawn, oldest first, `seq` order inside a minute) are appended. Each live row is projected onto the same
  `columns` (13, or 17 in all-columns mode) with the CSV alias and strip rules from its `cells` (a string as stored,
  null = `""`, another JSON value = its JSON text), then the same `time[:10]` filter, the same stable sort and the cap.
  The response shape does not change.
- A live rows read error while serving is on is an error (503 / 504 / 500): an answer without the live rows would hide
  them.

**Zone parameter (Zone 2 rollout, D-h M4; D-56).** Optional `zone` on both routes (any string up to 200 characters, exact
text, no trim, no case folding; longer is 422). Missing, empty or exactly `Zone 1` is the default path above, byte
identical, and never touches the zone repository. Any other value reads the zone-keyed Single Story rows
(`repository/zone.go`, `service.ZoneRows`):
- Released rows from `oasus.pipeline_v1_row_zone` (the `api_v1` / `api_v1_z2` / `api_v1_z3` channel rows, Zone 3 once
  P3_043 is applied; header and cells as parallel arrays zipped into one cell map; ordered `ts_et, part, row_no`) and
  live rows from `oasus_v1.pipeline_live_row_zone`
  (ordered `ts_et, seq, run_id`; already limited to the trading days above the zone horizon while the zone is served).
  Both view names come from a compile-time allow-list keyed by an internal enum and are schema qualified; the zone, the
  chart and the ISO dates are bound parameters, never part of the SQL text.
- `date_from` / `date_to` are calendar dates in every zone (`time[:10]`, and the same dates as SQL bounds on `ts_et`),
  never trading days of the zone. The web asks for whole calendar dates around its trading days and decides the owner
  day of a Magnetic Cycle from them, so a bound at the zone day cut would hide rows after the cut.
- Same envelope, columns, `time[:10]` filter, stable `time` sort and cap as the default path. The Zone 1 live switch is
  not read for another zone (the views carry their own gate).
- A zone without rows, an unknown zone, a nil database or views that are not installed (P3_038 not applied, SQLSTATE
  42P01, logged at warn level) answer empty data, never the Zone 1 rows.

**Rules (FastAPI `pipeline.py`).**
- File names come only from the chart allow-list in `repository/`; the path is the configured folder plus that name.
- A missing folder or file answers an empty list (v1 logged a warning and returned `[]`).
- Columns: the 13 display columns `time, crossnum, MR, TpPdLnum, TpPdLtime, MC_id, action, route, EntryType, ExitType,
  AQnum, AQGTAtype, DomainName` (D15). `OASUS_PIPELINE__ALL_COLUMNS=true` appends every other header of the first
  existing file in chart order (v1 `PIPELINE_ALL_COLUMNS=1`).
- A display column reads the first alias present in the header (`time`/`Time`, `MR`/`mr`, `AQGTAtype`/`aqgtatype`/
  `AQGtatype`, ...). Values are stripped; a missing column or short row gives `""`.
- Rows without `time` are skipped. `date_from` / `date_to` compare as strings on the first 10 characters of `time`,
  both inclusive; an empty value does not filter but is echoed as `""`, an absent one as `null`.
- Sort by `time` ascending (stable), then cap at `limit` (1..5000, default 500). The poly-ETH file arrives newest first,
  so sorting before the cap keeps the start of the range.
- Parsed files are cached in process and re-read when the modification time or size changes (v1 re-read every file on
  every request: the month-wide `/all` took 5.7-9.3 s).

**How to test.** `go test ./internal/modules/pipeline/rows/...` (real CSV files in a temp folder; the live merge with a
fake live repository in `service/live_test.go`; the zone path with a fake zone repository in `service/zone_test.go`, the
SQL text in `repository/zone_test.go`). Real SQL: `go test -tags=integration ./internal/modules/pipeline/rows/repository/`
against a throwaway Postgres whose database name contains `test` (`OASUS_POSTGRES__*`), on a fixture of the two views.
Expected live numbers for `date_from=2026-09-01&date_to=2026-09-30&limit=5000`: `pipelineSeptTotal` and `pipelineSeptPerChart` in
`contracts/fixtures/v1/INDEX.json` (a dated snapshot, not an invariant; 11,266 rows on 2026-11-26).
