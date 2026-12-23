# Context: domain glossary

Use these exact terms in code, UI copy, tests and docs. The _Avoid_ column lists terms that cause confusion.
Authoritative rules for Set Story rows: hub `.claude/rules/sst-set-story.md` (mirrored in every OASUS repo).

## Charts and pairs

| Term | Meaning | Avoid |
|---|---|---|
| **chart** | One of six price feeds, always shown in this order: `peth`, `pbtc`, `fxeth`, `fxbtc`, `aeth`, `abtc` | "pair" in UI copy, "symbol" |
| **chart id** | The short id above. Pipeline keys use it directly | |
| **sst pair** | Pair name stored in `sst.pair` (table `sst`, database `forex`, schema `public`) | |
| **history pair** | Pair name of `/api/v1/pairs/{pair}/history` | |
| **venue** | Polygon (`p`), fx MT5 (`fx`), amarkets MT5 (`a`) | "broker" |

Naming map (single source in code: `web/src/config/charts.ts`, `api` module constants):

| chart id | sst pair | history pair | *_result table | crypto snapshot key |
|---|---|---|---|---|
| `peth` | `poly-ethusd` | `poly-ethusd` | `poly_eth_result` | `poly_ethusd` |
| `pbtc` | `poly-btcusd` | `poly-btcusd` | `poly_btc_result` | `poly_btcusd` |
| `fxeth` | `fx-ethusd` | `fx-ethusd` | `fx_ethusd_result` | `fx_ethusd` |
| `fxbtc` | `fx-btcusd` | `fx-btcusd` | `fx_btcusd_result` | `fx_btcusd` |
| `aeth` | `amarket-ethusd` | `amarkets-ethusd` | `amarkets_ethusd_result` | `amarkets_ethusd` |
| `abtc` | `amarket-btcusd` | `amarkets-btcusd` | `amarkets_btcusd_result` | `amarkets_btcusd` |

Forex history pairs (no chart id): `amarkets-eurusd`, `amarkets-usdcad`, `metaq-eurusd`, `metaq-usdcad`,
`poly-eurusd`, `poly-usdcad`. Crypto Test shows forex tables under crypto keys (`poly_ethusd` <- `poly_eurusd_result`,
`poly_btcusd` <- `poly_usdcad_result`, `fx_ethusd` <- `metaq_eurusd_result`, `fx_btcusd` <- `metaq_usdcad_result`,
`amarkets_ethusd` <- `amarkets_eurusd_result`, `amarkets_btcusd` <- `amarkets_usdcad_result`).

## Time

| Term | Meaning | Avoid |
|---|---|---|
| **trading day D** | The UTC window `[D-1 17:00Z, D 17:00Z)`, half-open | "date" for the window |
| **trading-day label** | "D-1 to D" written `7-8 Sep` (for D = 2026-09-08); across a month end `31 Aug-1 Sep` | "8 Sep" alone |
| **PreZone** | 17:00-00:59 UTC of a trading day | the old 13:00-17:00 New York rule |
| **PostZone** | 01:00-16:59 UTC of a trading day | |
| **Zone 2 window** | D73 (workspace D-56): the Zone 2 day runs 23:00 (D-1) -> 23:00 (D) ET. PreZone 23:00-06:59, PostZone 07:00-22:59 (real execute 07:00-17:00, extra time after it). No dead window. The trading day keeps its name `D-1 to D` | a Zone 2 day ending at 17:00 |
| **Zone 3 window** | D73: 05:00 (D) -> 05:00 (D+1) ET. PreZone 05:00-12:59, PostZone 13:00-04:59 (real execute 13:00-23:00) | - |
| **Real execute time** | D73: the part of PostZone in which a new order may open: Zone 1 01:00-11:00, Zone 2 07:00-17:00, Zone 3 13:00-23:00 ET, both ends inclusive. A close is never held back. The rest of PostZone is extra time | the whole PostZone |
| **calendar date** | `sst.date`; listed by `/api/v1/sst/dates`. Not a trading day | |
| **display timezone** | `newyork` (`America/New_York`, EST UTC-5 / EDT UTC-4), `mexico` (fixed UTC-6, table suffix `_utcmin6`), `rio` (fixed UTC-3, `_utcmin3`); selects the table variant. Market-data `time` is that zone's local wall clock (not UTC); the UI shows it verbatim with the zone label plus the derived UTC. Set Story and Pipeline always show UTC | |

Every row the UI shows names the chart, the trading-day label and the date + time in UTC, e.g.
`fxeth · 7-8 Sep · 2026-09-08 02:55 UTC`.

## Set Story (table `sst`, database `forex`, schema `public`)

| Term | Meaning |
|---|---|
| **sst record** | One row of table `sst`: `timestamp, date, pair, story_action, type, zone, detection_zone, status, pips, aq_num, aq_type, action, glossary` (+ `id`, `created_at`). Never merged, never dropped ("nothing hide") |
| **minute group** | All records of one chart with the same UTC minute. The UI shows one row per minute with one sub-row per record |
| **story_action** | The label, e.g. `1SP cMCE #Set=3`, `RT pink normal xPip #Set=2`, `regSVA`, `InV FrA1-nMR AO`. Rendered verbatim |
| **`#Set=N`** | Nth occurrence of a Set action in the trading day across all six charts |
| **`#setjoin=N`** | Token C writes after `#Set=N` on a row that joins a Set (N >= 1, printed on every such row, D47); rendered verbatim as a Set-family pill |
| **zone** | `Zone 1` (1160 rows) or `Zone 2` (stored text, D62). One legacy row (id 55, May 2025) has `zone = ''` |
| **detection_zone** | `Prezone` / `Postzone` as stored |
| **status** | Short token: `#tSP-N`, `eGVA #tSP-N`, `#iSP`, `#dePrio`, `#dePrio #iSP`, `#isoeGVA`, `#isoeGVA #dePrio`, `#shadowVoid` (printed on every row of a chart that holds a ShadowVoid, may combine with other tokens), `None`. Older rows hold legacy values (`iWinner-1`, `#iso-egva`, free text): shown with a "legacy" marker, never rewritten |
| **pair status** | Status of the latest record of a chart whose status is not `None` |
| **glossary** | Array of outcome tokens, grammar `<pass\|fail> <ACTION> - {tag}`; plain `{MaxCap +V}` / `{InV MaxCap +Vp}`; void step `valid void - {..}` / `invalid void - {..}`. Always an array |
| **ACTION** (glossary) | `RTQ`, `btSP`, `atSP`, `RT`, `IQ`, `InV`, `interrupt`, `eGVA`, `FrA`, `Gate`, `void` |
| **pips / aq_num** | Decimals or null. Null is shown as `—`, never `0` |
| **split pair** | A `RT pink normal xPip` (or `RT Blue VA2 normal xPip`) row and the `nP-0SP AQH xPip` row (with an RTQ entry) of the same chart and minute, where exactly one of the two stores the `{RT Scan}` entry (D32, D34; 64 in Sept + Oct 2026). The AQH row shows the real RT Scan verdict; the normal row reads `fail RT`. D37 / D38: the AQH row also displays, marked `display`, the chain entries of the normal row after its RT Scan (btSP / atSP / interrupt / IQ / InV) and its status badge (`#tSP-N`, `#isoeGVA`, ...); the normal row no longer lists those entries (D38 MOVE: one `moved` marker holds their stored text) and keeps its status. The stored rows, status and CSV stay as they are |
| **display pill** | The small `display` pill after a value that a display rule shows but the stored record does not hold (D34 `fail RT`, D37 copied chain entries and status badge); the same pill with the word `data gap` (D39) marks an MC or a Set Story row that touches a documented hole of the candle archive; the same pill with the word `moved` (D38) stands on the normal row where its chain entries were. The value stays verbatim; the rule and the stored text are in the pill `title` |
| **winners** | Legacy Type 1 view (`/api/v1/sst/winners`); matches no Sept 2026 row (decision D8) |

## Pipeline

| Term | Meaning |
|---|---|
| **pipeline row** | One row of `{chart}_V5_maincrypto.csv` (System B output). All values are strings |
| **display columns** | 12 on the VM today (`time .. AQGTAtype`), 13 in the repo (`+ DomainName`), up to 100 with `PIPELINE_ALL_COLUMNS=1` |
| **date range** | `date_from` / `date_to` compare as strings on `time[:10]`; each chart sorted ASC, then capped by `limit` (max 5000) |
| **adopted row** | A pipeline row whose `MC_id` is empty in the data and that Single Story lists with the MC of its same-minute MCEND row (D35). Shown with the muted marker `~ <MC id>` in its MC_id column (D43; D35 had it in the Tag cell); the stored cells stay as they are |
| **No MC id card** | Single Story fallback card for id-less rows with no same-minute MC close row to be listed with (in Sept + Oct 2026: the 12 last candle snapshot rows of the data files). Not a Magnetic Cycle |
| **owner day** | The trading day a pipeline row is listed in (own / `tail`): every row that carries an MC id (stored or adopted) belongs to the day its MC started, also a row that follows the MC's first MCEND row (D40); the MC starts at its **TpPdL start** (D45); a row without an MC id takes its window day (the 17:00 cut of its clock). A range that holds the owner day lists the row as own or `tail`; a range that holds only its window day does NOT list it (D41: the `carry` listing is hidden, the row moves to its owner day and never disappears; only the Chart page keeps `carry` through an explicit option). A day whose clock window holds such rows says so in one pointer line (`N rows of MC <id> (started <day>) fall in this clock window, listed under <day>`, D41 amendment). An MC that outlives the span a page loads (`calendarSpanOf`) can leave a row on no page; that row gets a fallback day, the last trading day whose page loads it, and is listed there as `tail`. The Single Story header of an MC whose rows follow its MCEND reads `<TpPdL> ET -> <cMCE> ET, last row <time> ET` (D45) |
| **TpPdL start** | The start of a Magnetic Cycle for its owner day and its card span (D45): the earlier of its first row and its TpPdLtime (one constant per MC). An MC whose TpPdL formed before 17:00 belongs to that trading day even when its first row lies after 17:00; its rows there read `tail` (`tail · noPZ` in the Prezone clock). A page sees the TpPdL only when its date is loaded (virtual first row). The card span and the Trading day result item read `<TpPdL> ET -> <cMCE> ET` (live: 740 of 790 MCs start at a TpPdL before their first row); the first detection row stays in the title and in a screen-reader note. The TpPdLtime is read only from the rows dated like the MC's first loaded row (C1). The Set Story owner day reads the same TpPdL start (D49) |
| **tail rule (two steps)** | How a pipeline row becomes `tail` and how its tag reads (D48; `ownerDayOfMc`, `detectionPhaseOf`, `tailPlacementOf` in `lib/mc-ownership.ts`; `assignMcOwnership` runs STEP 1 through `ownerDayOfMc`; used by Single Story, TSP Log and the Chart page). STEP 1: read the MC's TpPdLtime; the owner trading day is the trading day of that time (the first row when the MC has none). STEP 2: compare the detection time of the row with the 17:00 that ends the owner day: before it = a normal row of the owner day (Prezone / Postzone as usual); at or after it (the next trading day's clock) = `tail`; in the Prezone clock (17:00-00:59) it reads `tail · noPZ`, from 01:00 `tail · Postzone`. The listing kind and the grey state read these two steps and nothing else; the tag never comes from a generic 'kind is not empty' shortcut |
| **date row** | Single Story row `Wed 28 Oct 2026 ET` at the top of each MC card and at every change of ET calendar date (D46), the Set Story date separator |
| **owner day (sst record)** | The trading day an `sst` record is listed on in the Set Story page and the Single Story recap (D44). A record that System C counted after 17:00 while its MC was still running (fxeth 17 Oct 06:55 `0SP pink cMCE`, MC started 16 Oct 08:38) is listed on the MC's start day; since D49 that is the trading day of the MC's TpPdLtime, the same owner day as the Single Story (fxeth `2cf66c58`: TpPdL 27 Oct 16:47, first row 17:12, so its records 41918 .. 42765 are listed on 26-27 Oct); every doubt keeps the clock day (SAFE RULE, `lib/sst-owner.ts`), also an owner day more than 3 trading days before the clock day (the owner day page never reads that window); a record never moves to a later day. The `#Set` / 0SP / 1SP / #tSP counters stay as stored (counted by C on the clock day) and the record carries the `clock day` pill; the clock window it left shows a pointer line. The stored record, the API and the VM are unchanged. |
| **closed without MCEND** | A Magnetic Cycle with no MCEND row that a later MC of the same chart follows (D36). Single Story and TSP Log show `closed without MCEND, last row YYYY-MM-DD HH:MM ET` (plus `, replaced by <MC id>` when that MC starts within 15 min) instead of `still running`; display only, no row or count changes. An MC with no later MC (month-end cut) stays `still running` |
| **tSP window** | The span the TSP Log lists for one chart on one trading day (D58): from the first sst record whose status holds a `#tSP` token without an eGVA prefix (`#tSP-N`, `#tSP-N #shadowVoid`) to the first later `#dePrio` of the same chart (inclusive), or to 16:59 ET of that trading day when there is none (`open at day end`). An `eGVA #tSP-N` holder opens no window. The Pips column of a row = the sst pips of its chart-minute; the `Total pips` row of a trading day sums the shown rows |
| **iSP window** | The second window kind of the TSP Log (D59): from the first sst record of a chart whose status holds `#iSP` (and no dePrio) to the first later iSP dePrio of the same chart and trading day (`#dePrio #iSP`, legacy `dePrio #n iSP-cC`; a plain `#dePrio` closes the tSP window only, D60 E6; inclusive), or to 16:59 ET (`open at day end`). The tSP windows are the v0.1.32 ones and are never changed by an iSP; the two kinds never overlap: a `#iSP` record inside a tSP window opens nothing, and a tSP window opening inside an open iSP window ends it the minute before (`ended by a tSP window`); both are counted as overlap anomalies. Rows carry the Kind `tSP` or `iSP`; the Total pips rows are separate per kind |
| **Side (read)** | TSP Log column (D59, wording D66): the ACTION as read, `Open Buy` / `Close Buy` / `Open Short` / `Close Short`, or `Shadow`, from the prefix of the pipeline EntryType / ExitType of the row (`BA` / `SA` / `FSA`); `?` when it cannot be joined; a dash when the row has neither entry nor exit. The sst has no side |
| **InV record / inverted** | An sst record whose story_action starts with `InV ` (a Set Story word; B rows never have it). Inside an iSP window its pipeline row (joined by the StoryChar label, else the unique non-FSA entry / exit of the chart-minute that has no story label of its own) is `inverted`; a shadow (FSA) row is never inverted: the broker order is the opposite of the side read. An InV AO outside an iSP window is no order (`No order (InV outside iSP)`, D60 E4) |
| **Broker order** | TSP Log column (D59, rules decided in D60 = operator D-51): only an sst `FrA<n>-<cMR\|nMR> AO` / `AC` record (optional `InV ` prefix and ` \| <tail>`) is an order; a row no order record is joined to shows a dash. The text names the order and the position (D66): `Open SHORT (SELL)`, `Open LONG (BUY)`, `Close SHORT (BUY)`, `Close LONG (SELL)`. tSP = the side as read (read Buy opens `Open LONG (BUY)`, read Short `Open SHORT (SELL)`); an inverted InV open (iSP window) read Buy -> `Open SHORT (SELL)`, read Short -> `Open LONG (BUY)`; its close closes the opened ticket and its direction comes from that ticket (read BA(c) of an inverted ticket -> `Close SHORT (BUY)`, read SA(c) -> `Close LONG (SELL)`). No order, with the reason in the cell: `No order (shadow)` (FSA read), `No order (shadowVoid)` (a `#shadowVoid` record never opens an order; its AC still closes an open ticket), `No order (eGVA holder)` (the chart is in the eGVA state, from an `eGVA #tSP-N` record to its dePrio or the day end; an AC of an open ticket still closes), `No order (InV outside iSP)`, `No order (anomaly)` (InV AO after the dePrio row, FrA AO without InV inside an iSP window), `No order (stale ticket)` (AC of an earlier trading day, the operator closes it by hand), `No order (no open ticket)`, `No order (outside window)` (a plain FrA AO in no window, D60 F3); an AO read as FSA opens no ticket, while an AC read as FSA still closes the ticket of a real AO (D60 F1); an effective AC after the window end is listed as a close-only row of its window (D60 F2); `?` = side not joined. Display only, nothing is sent to a broker; the executor ports the same machine |
| **Broker pips** | TSP Log column (D59, iSP rows only): the Pips of the minute with the sign flipped for the events of InV records (`-pips`), one count per event; the iSP Total row shows it beside the as-read sum and it is never added to the tSP total |

## Systems and repos

| Term | Meaning |
|---|---|
| **System A / B / C** | `new_main_crypto` (cycles, tracker rows), `new_main_aqsingle` (Single Story CSVs), `new_main_aqset_story` (Set Story rows) |
| **old stack** | Compose project `dashboard2` on the VM (React SPA :3000, FastAPI :8000, Redis) |
| **v2 stack** | Compose project `oasus-v2` (this repo: `web`, `api`) |
| **BFF** | The Next.js route handler under `/api` that proxies to the backend |
| **load / migration** | A guarded SQL file that changes table `sst` (user-run, `new_main_dashboard`). This repo never loads data |
