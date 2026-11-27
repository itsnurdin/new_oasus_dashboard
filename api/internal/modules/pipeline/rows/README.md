# pipeline/rows

**What it holds.** The Pipeline Data page source: the six System B Single Story files `{chart}_V5_maincrypto.csv`
(`aeth`, `abtc`, `peth`, `pbtc`, `fxeth`, `fxbtc`) in the read-only folder `OASUS_PIPELINE__ROWS_DIR`. Kind: adapter;
no database, no table, never writes. Routes: `GET /api/v1/pipeline/all` and `GET /api/v1/pipeline/{pair}`.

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

**How to test.** `go test ./internal/modules/pipeline/rows/...` (real CSV files in a temp folder).
Expected live numbers for `date_from=2026-09-01&date_to=2026-09-30&limit=5000`: `pipelineSeptTotal` and `pipelineSeptPerChart` in
`contracts/fixtures/v1/INDEX.json` (a dated snapshot, not an invariant; 11,266 rows on 2026-11-26).
