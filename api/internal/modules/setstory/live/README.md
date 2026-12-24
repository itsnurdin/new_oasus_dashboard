# setstory/live

Live-ledger status for two ledgers (one repository / service / handler per ledger, selected by the compile-time
`repository.Ledger` enum, never by request input):

| Route | Ledger | Views | Extra field |
|---|---|---|---|
| `GET /api/v2/sst/live-status` (`getSstLiveStatus`, tag `sst-v2`) | Set Story (P3_031, D-43) | `sst_live_status`, `sst_live_serving` | - |
| `GET /api/v2/pipeline/live-status` (`getPipelineLiveStatus`, tag `pipeline-v2`) | Single Story / Pipeline Data (P3_032, D-48) | `pipeline_live_status`, `pipeline_live_serving` | `data.horizon_td` = the api_v1 pipeline release horizon, read only while serving is on (null otherwise) |

Both answer the same day shape with the same rules below (for the pipeline ledger the counts are pipeline rows and the
switch is `oasus.live_pipeline_serving`, independent of the Set Story switch). The text below describes the Set Story
route; every rule holds for the pipeline route too.

**What it holds.** The status of the live (provisional) Set Story trading days that the per-minute worker `oasus-live`
writes (P3, decision D-43): `GET /api/v2/sst/live-status`. Kind: adapter. The module owns no table, runs no migration
and never writes. Source: the views `oasus_v1.sst_live_status` and `oasus_v1.sst_live_serving` of migration
`P3_031_live_ledger.sql` (`new_main_dashboard/backend/migrations/oasus/sql/`, spec
`../new_main_crypto/docs/workspace/deployment/P3-LIVE-DESIGN.md` section 5.6). The views are named without a schema
and found through the session search_path (`OASUS_POSTGRES__SCHEMA=oasus_v1` -> `oasus_v1,public`), read as role
`oasus_ro`, which has SELECT on them only.

**Route.** `{data: {serving_enabled, days: [...]}, meta: {total, as_of_et, zone}}` (`contracts/openapi.yaml`, operation
`getSstLiveStatus`). A day: `trading_day, run_status, is_final, rows_served, rows_provisional, rows_withdrawn,
last_cycle_at_et, last_closed_minute_et, coverage_complete, coverage, data_age_seconds, outcome, charts, alerts`.

**Zones (D74).** Optional `?zone=` on both routes, exact name of the zone table (`internal/zone`). Missing, empty or `Zone 1`: the
Zone 1 views above, unchanged. `Zone 2` / `Zone 3`: the same columns from `*_live_status_zone` and `*_live_serving_zone`
(migrations P3_038, P3_043), the name bound as the only value. Any other name: 422 naming `zone`. `meta.zone` names the zone of
the answer; the web drops an answer about another zone.

**Rules (`service/`).**
- Answer order: 503 `live ledger not installed` while `to_regclass` finds either view missing (asked per request, so
  applying P3_031 needs no restart) -> serving flag -> days.
- `serving_enabled` = `sst_live_serving.serving_enabled` (the view over `oasus.live_serving.enabled`; an empty view reads false). While it is false `days` is `[]`: the
  view already returns no day then, and the service does not even read it (spec 5.6, ops review O7).
- Days newest first, at most 3 (the view's rule, repeated by `ORDER BY trading_day DESC LIMIT 3`).
- Every instant is RFC 3339 on the ET clock with offset (D-28): `last_cycle_at_et` = `last_cycle_finished_at`,
  `last_closed_minute_et` = `last_cut_utc` minus one minute (the cut is the first minute not included),
  `last_bar_et` = the chart's `last_bar_utc` (naive values are read as UTC; an unreadable value is `null`),
  `meta.as_of_et` = the API clock.
- `data_age_seconds` = API clock minus `last_cycle_finished_at`, whole seconds, never negative. The null fields are
  null only while the view has no cycle for the day.
- `charts` always holds the six charts in gsheet order with their sst pair names; a chart the cycle JSON does not
  report has state `unknown`; a key that is no chart id is not served. `coverage` is `[]` while the day is open
  (`coverage_complete` null), else six entries; a coverage value is either the state text or an object with `state`.
- `state`, `reason`, `outcome` and `alerts` are passed through as stored (tokens verbatim). `alerts` are the worker's
  cycle-level `ALERT <scope>: ...` strings of the newest cycle (every listed day carries the same list); the API never
  adds or strips a prefix.
- `sr_added_below` / `sr_added_above` (D-44, oasus-live v0.1.1+) = the levels the worker added to the chart's SR set by
  its edge pattern, from `live_cycle.charts[c]`; `null` when the cycle does not report them or stores a negative value.
- Stored JSON that does not decode (charts not an object, alerts not an array) is a 500; the cause names the day and
  the column in the log, never in the body.

**Errors.** `application/problem+json`; a database outage 503, a deadline 504, anything else 500 without the cause.

**How to test.** `go test -race -cover ./internal/modules/setstory/live/...` (service rules incl. the horizon,
handler per status for both routes with a fake repository, dto). Real SQL: `go test -tags=integration ./internal/modules/setstory/live/repository/` against a
throwaway Postgres whose database name contains `test` (`OASUS_POSTGRES__*`); the test builds a minimal fixture of the
views of both ledgers and reads them as a role with SELECT on the views only.
