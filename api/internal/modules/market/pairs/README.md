# market/pairs

**What it holds.** `GET /api/v1/pairs/list` (static names) and `GET /api/v1/pairs/{pair_name}/history?limit` (newest
rows of one base `*_result` table). Kind: adapter; owns no table, never writes.

**Rules.**
- The 12 history pairs and their tables are the allow-list of FastAPI `data_service.py:218-231`: `amarkets-btcusd`,
  `amarkets-ethusd`, `poly-btcusd` (`poly_btc_result`), `poly-ethusd` (`poly_eth_result`), `fx-btcusd`, `fx-ethusd`,
  `amarkets-eurusd`, `amarkets-usdcad`, `metaq-eurusd`, `metaq-usdcad`, `poly-eurusd`, `poly-usdcad`. History names spell
  amarkets with an `s`; sst spells it `amarket-*`.
- `pair_name` is lower-cased for the lookup and echoed as sent. Unknown pair: 400 `Invalid pair name: <name>`.
- `limit` 1..1000, default 100; out of range 422, not a number 400.
- Always the base (newyork) table, `ORDER BY time DESC LIMIT ?`. Cache 120 s per `pair:{name}:{limit}`.

**Body.** `{pair, data: [row], timestamp, count}`; rows have lower-cased keys, `aqnum` as a Python float.

**How to test.** `go test ./internal/modules/market/pairs/...`.
