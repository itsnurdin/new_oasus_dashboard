# setstory/sst

**What it holds.** The Crypto Set Story rows of table `sst` (13 data columns plus `id` and `created_at`), produced by
System C and loaded only through the guarded SQL migrations in `new_main_dashboard/backend/migrations/` (R16). Kind:
adapter. The module owns no table, runs no migration and never writes. Routes under `/api/v1/sst`:

| Route | Body | Source in the FastAPI |
|---|---|---|
| `GET /sst/` (trailing slash) | `{success, count, data[]}`, every column | `sst.py` `get_sst_data` |
| `GET /sst/grouped` | `{success, pairs_count, data[{pair, zone, records[], status, count}]}` | `get_sst_grouped` |
| `GET /sst/winners` | `{success, winners_count, data[...children[...history[]]]}` | `get_sst_winners` |
| `GET /sst/zones` | `{success, zones[{zone, count}]}` | `get_zones` |
| `GET /sst/dates` | `{success, dates[]}` | `get_dates` (optional `zone`, see below) |

**Rules (ported line by line, `service/`).**
- Trading day D of the requested zone on the stored ET wall clock (`internal/zone`, D-56): Zone 1 (and a missing or
  unknown zone) `[D-1 17:00Z, D 17:00Z)`, Zone 2 `[D-1 23:00Z, D 23:00Z)`, Zone 3 `[D 05:00Z, D+1 05:00Z)`
  (`date_filter=2026-09-08` is 7-8 Sep in Zone 1). One- or two-digit
  month and day are accepted, as Python `strptime("%Y-%m-%d")` accepts them.
- Order `timestamp DESC, id DESC` (KP-004); grouped `pair, timestamp DESC, id DESC`.
- Grouped always lists the six charts in gsheet order `poly-ethusd, poly-btcusd, fx-ethusd, fx-btcusd, amarket-ethusd,
  amarket-btcusd` (peth..abtc). A chart without rows: `records: []`, `count: 0`, `status: "None"`, `zone` = the zone
  filter or `""`. A pair outside the six sorts after them in pair order.
- Pair status = status of the newest row whose status is not NULL, `""` or `"None"`.
- "Nothing hide": no row is merged or dropped. Every record of a minute is returned.
- `zone=X` matches `zone = X OR zone = ''` (row id 55 shows under every zone; D10 keeps it in v1). Any string up to 200
  characters is accepted, no enum, no trim, no case folding; an unknown zone answers 200 with an empty result.
- A missing zone on `/`, `/grouped`, `/winners` and `/dates` is Zone 1 plus the legacy empty zone (`service.DefaultZone`),
  never "all zones": Zone 2 rows are served (`serve_sst`), so an unscoped read would leak them into zone-less callers.
  The service resolves it, so the repository always gets a concrete zone. An empty chart of `/grouped` still echoes the
  zone the caller sent (`""` when absent), keeping that body unchanged.
- `GET /sst/dates?zone=X` lists only the dates of the rows of zone X (plus the legacy empty zone), same predicate as the
  rows. Zone 1 lists the stored `date` column (SQL text unchanged); Zone 2 and Zone 3 list trading days computed from
  `timestamp`; an unknown zone answers `dates: []` apart from the legacy zone '' rows.
- Winners keeps the v1 rule (`status LIKE '%Winner%'`, `eGVA`, `isoeGVA`), which no System C status matches (D8).
  Children are sorted in gsheet order (repo `sst.py`; the VM copy did not sort them). `pips` NULL is the integer `0`.

**Max CAP (D25, D26).** Table `sst` gains `max_cap` and `max_cap_cum` by migration 081, and the API may ship before
or after it. The repository asks `information_schema` once (first Records call; the answer is kept for the life of
the process, a failed check is retried) whether both columns exist. If they do, the list and grouped SELECTs add them
and every record carries `max_cap` and `max_cap_cum` as a number or `null` (`0.0` is a real value, V = 0). If they
do not, the keys are absent from the body, so v1 bodies stay byte-identical to the golden fixtures; a consumer reads
absent as null. A table with only one of the two columns counts as absent. After migration 081 restart the API once
to pick the columns up. The winners view never carries them.

**Wire format.** Bodies are written like Starlette `JSONResponse`: compact, no HTML escaping, floats as Python repr
(`12.0`), timestamps as `isoformat()` in UTC (`2026-09-08T02:55:00+00:00`, microseconds only when not zero), dates as
`YYYY-MM-DD`, `glossary` always an array.

**Deliberate differences from v1.** A malformed `date_filter` answers 422 problem+json (v1: 200 with
`success:false` and the Python error text). A database failure answers 503/500 problem+json without the cause (v1: 200
`success:false` with `str(e)`). `/api/v1/sst` without the slash is 404 (v1 redirected with 307).

**How to test.** `go test ./internal/modules/setstory/sst/...` (service rules with a stub repository, SQL text of the
repository, handler bodies byte for byte). Live parity: `internal/wiring/parity_integration_test.go`.
