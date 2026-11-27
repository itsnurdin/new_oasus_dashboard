# F-080 - VM market tables store local wall-clock time; only `sst` is UTC

- **Date:** 2026-11-27
- **Found by:** session DASHV2-P1 (new_oasus_dashboard) during a read-only check (R16)
- **Status:** CONFIRMED with ground-truth SELECTs
- **Scope:** the VM Postgres database `forex`, schema `public`

## Fact
The `time` column of the live market tables is `text` (`YYYY-MM-DD HH:MM:SS`, no offset). It is LOCAL wall-clock time, not UTC.

| Tables | API tz variant | Time basis |
|---|---|---|
| `<platform>_<pair>_result` | `newyork` | New York local time (`America/New_York`, EST/EDT) |
| `<platform>_<pair>_result_utcmin6` | `mexico` | fixed UTC-6 |
| `<platform>_<pair>_result_utcmin3` | `rio` | fixed UTC-3 |

`sst.timestamp` is `timestamptz`, stored in UTC. The pipeline CSV times (System B output) are UTC as well.

## Evidence (2026-11-27 01:22 UTC = 2026-11-26 20:22 EST)
- `fx_btcusd_result` max `time` = `2026-11-26 20:18:00`, 4 minutes behind New York local time.
- `fx_btcusd_result_utcmin6` = `19:18:00`, New York minus 1 h (UTC-6 in winter).
- `poly_btc_result` = `19:03`. Its `_utcmin6` = `18:03` and its `_utcmin3` = `21:03`, consistent with New York UTC-5.
- The commands were read-only: `select max(time) from ...` and `date -u` / `TZ=America/New_York date` on the VM.

## Consequence
- A UI or API must parse a market `time` as wall clock in its variant's zone. Treating it as UTC shifts it by 5 h (4 h in summer) on top of the offset.
- Trading-day logic (17:00 UTC) and PreZone/PostZone must use the derived UTC instant.
- `new_oasus_dashboard` D16 implements this in `web/src/lib/timezone.ts` (2026-11-27).
- Not verified: how the `_utcmin6` / `_utcmin3` tables behave across New York DST. The names say fixed offsets.
