# market/quotes

**What it holds.** `GET /api/v1/crypto-test/{timezone}`: the 100 newest rows of six `*_result` tables, which the VM
container `crypto_live` writes every minute. Kind: adapter; the module owns no table and never writes.

**Rules.**
- `timezone` is `newyork`, `mexico` or `rio`, any letter case (v1 lower-cased it); anything else is 400.
- Table variant: `newyork` = base table, `mexico` = `_utcmin6`, `rio` = `_utcmin3`.
- Crypto-test shows forex tables under crypto names, in this key order: `poly_ethusd` = `poly_eurusd_result`,
  `poly_btcusd` = `poly_usdcad_result`, `fx_ethusd` = `metaq_eurusd_result`, `fx_btcusd` = `metaq_usdcad_result`,
  `amarkets_ethusd` = `amarkets_eurusd_result`, `amarkets_btcusd` = `amarkets_usdcad_result` (FastAPI
  `config.get_crypto_test_tables`).
- Table names come only from the allow-list in `repository/` keyed by the `model.Source` and `model.Timezone` enums
  (the FastAPI used f-strings, `data_service.py:42`).
- Projection `time, crossnum, MR, MC_id, EntryType, ExitType, CAST(AQnum AS FLOAT) AS AQnum, aqgtatype, action, route,
  TpPdLnum, TpPdLtime`, `ORDER BY time DESC LIMIT 100`. Keys arrive lower-cased (`mr`, `mc_id`, `aqnum`, ...).
- Cache 120 s per timezone in process (v1: Redis key `crypto_test:{tz}`). A failure is never cached.

**Body.** `{data: {poly_ethusd: [...], ...}, timezone, timestamp, count}`; `timestamp` is naive UTC isoformat.

**Not ported (D9).** `/api/v1/crypto/{tz}` and `/api/v1/forex/{tz}` had no FE consumer. Adding them is one more entry
list in `service/` and the base tables in `repository/`.

**How to test.** `go test ./internal/modules/market/quotes/...`.
