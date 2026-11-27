# Time basis conflict: D19 (ET) vs F-080 / D16 (UTC)

Date: 2026-11-28. Status: UNVERIFIED on the VM. Scope: golden fixtures `contracts/fixtures/v1/sst-list/` (local files).

## Conflict

- F-080 and D16 (2026-11-27) say the `sst` and pipeline times are UTC.
- D19 (2026-11-28, operator) says the clock values are used as-is and labelled "ET" (New York time), with no
  conversion. A trading day starts at 17:00 of that clock.

## Evidence (local, from the fixtures)

Dataset: the 30 per-day files `sst-list/date_filter_2026-09-*.json`, 889 unique records (equals
`INDEX.json` `sstSeptTotal`). Hour = the hour of `timestamp` as stored.

| detection_zone | records | hour histogram (hour: count) |
|---|---|---|
| Prezone | 317 | 0: 41, 18: 25, 19: 55, 20: 47, 21: 46, 22: 59, 23: 44 |
| Postzone | 572 | 1: 79, 2: 44, 3: 58, 4: 48, 5: 37, 6: 68, 7: 50, 8: 33, 9: 31, 10: 39, 11: 29, 12: 17, 13: 12, 14: 16, 15: 6, 16: 5 |

- Prezone rows outside clock 18-00: 0. Postzone rows outside clock 01-16: 0. Hour 17 is empty in both zones.
- The two zones tile the clock day cleanly: Prezone 17:00-00:59, Postzone 01:00-16:59. A UTC clock would put the
  boundary at an arbitrary hour; a boundary at 17:00 matches a New York trading-day roll.
- Outside September the fixtures are not clean: the 2025-05 legacy records contain 11 Postzone rows in clock hours 20-00
  and 1 Prezone row at 05:49 (legacy data, D10; not part of the September oracle).

The evidence shows the clock windows. It does not prove the zone of the clock: a fixed-offset UTC feed would show the
same windows if the source simply used a different 17:00 anchor.

## What the user must verify on the VM (read-only, R16)

Claude did not run any of this. Run it yourself, read-only:

1. Postgres `SELECT` on table `sst` (database `forex`, schema `public`): `SHOW timezone;` and the column type of
   `timestamp` (`timestamp` vs `timestamptz`):
   `SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'sst' AND column_name IN ('timestamp','created_at');`
2. Hour histogram by zone straight from the table, to confirm the fixtures:
   `SELECT detection_zone, EXTRACT(HOUR FROM "timestamp") AS h, count(*) FROM sst WHERE "timestamp" >= '2026-09-01' AND "timestamp" < '2026-10-01' GROUP BY 1, 2 ORDER BY 1, 2;`
3. Compare one record with its source: pick one `sst` row and the matching row in the B / C output for the same chart
   (`new_main_aqset_story`), and note whether the loader wrote the wall clock as-is or converted it.
4. Check the generator's declared time basis in `new_main_aqset_story` and `new_main_crypto` (docs and code, read-only):
   does the Prezone window start at 17:00 in New York time or in UTC?
5. Reply with the result. If the clock is UTC, D19 is amended (labels and the 17:00 anchor change); if ET, D16 / F-080 are
   corrected.

Until the answer arrives, the UI labels sst / pipeline times "ET" (D19) and the claim "ET" stays UNVERIFIED.
