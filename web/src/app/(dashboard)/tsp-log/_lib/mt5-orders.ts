import { CHART_IDS, type ChartId } from '@/config/charts';
import {
	TSP_LOG_MT5_COMMENT_KEY,
	TSP_LOG_MT5_COMMISSION_KEY,
	TSP_LOG_MT5_EQUITY_KEY,
	TSP_LOG_MT5_FILL_ET_KEY,
	TSP_LOG_MT5_LOT_UNIT_KEY,
	TSP_LOG_MT5_MARGIN_KEY,
	TSP_LOG_MT5_PRICE_CLOSE_KEY,
	TSP_LOG_MT5_PRICE_OPEN_KEY,
	TSP_LOG_MT5_PROFIT_KEY,
	TSP_LOG_MT5_SERVER_TIME_KEY,
	TSP_LOG_MT5_SL_KEY,
	TSP_LOG_MT5_STATUS_KEY,
	TSP_LOG_MT5_SWAP_KEY,
	TSP_LOG_MT5_SYMBOL_KEY,
	TSP_LOG_MT5_TICKET_KEY,
	TSP_LOG_MT5_TP_KEY,
	TSP_LOG_MT5_TYPE_KEY,
	TSP_LOG_MT5_VOLUME_KEY,
} from '@/lib/pipeline-columns';
import { DEFAULT_ZONE_NAME, tradingDayOf } from '@/lib/trading-day';
import type { TradeOrder } from '@/types/trade';
import type { Phase } from './inversion';
import { etFillText, MT5_DASH, mt5Amount, mt5Number, mt5Plain, mt5Ticket } from './mt5-format';

type Zone = string | null | undefined;

/**
 * The real MT5 orders of the demo executor joined to the TSP Log rows (D61). Pure. The ledger is an ADDITIONAL column
 * group: it never replaces the derived Broker order (`broker-orders.ts`) and never feeds Broker pips or the KPIs.
 *
 * Join key: an effective AO order record matches the ledger row with the same (chart, `minute_et`, `position_key`); an
 * effective AC record matches (chart, `close_minute_et`, `position_key`). The idempotency key of the executor needs
 * `aq_num`, which the web does not know, so it is not used. Several ledger rows on one key: the first is shown (filled
 * before unknown before not filled), the rest are listed as unmatched (nothing hidden). A position closed outside the
 * executor's own close (in the terminal, or by the broker: `close_reason` `broker_close`, its stop-loss or by hand, D78) has no
 * normal close join for its AC row: the AC row takes the unclaimed such order of the same chart and key that was opened at or
 * before the AC minute (the latest such open), when the order's close day or open day is the trading day of the AC row (a
 * position opened before the day cut of the zone and closed after it matches). An order a normal close join claimed is never
 * taken, and neither is one that has a later open up to the AC minute: a later AO row of the same position key, or a later
 * ledger order of the same FrA number. Such a close no AC row shows (the signal has not come) is listed with its price and
 * profit: in `brokerExits` when a row shows its entry, else in `unmatched`. Only the fetched window is known (open trading
 * day from one day before the range, `tradeOrdersWindow`): the exit of an older position is not listed on its close day.
 *
 * Broker snapshot (D71): `Lot size unit` shows on both rows; on the AO row `Margin` is `<margin> (<percent>%)` (2 decimals, the margin
 * alone when the percent is unknown, a dash otherwise) and `Total equity` is the starting equity of the trade; on the AC row
 * `Margin` is a dash (a closed position holds no margin) and `Total equity` is the equity at the end of the trade.
 *
 * Role split (no double counting): the AO row shows the entry (times, type, volume, open price, S/L, T/P, comment); the
 * AC row shows the exit (close time, close type, close price, swap, commission, profit, close comment). Swap,
 * Commission and Profit are position totals and sit on the AC row only. One order decision can be joined to several TSP
 * rows. The join keeps the full values on every such row with a group key (chart, minute, key, phase); `carry(rows)` then
 * chooses the carrier over the rows really SHOWN, in the order shown (after the filters and the sort, as the pips carrier
 * does): the first shown row of a group carries the ledger values, the other shown rows point to it. `cellOf` of a join
 * made by `joinMt5Orders` carries over the rows given to it.
 *
 * Open check: the executor's `minute_et` equals the `decision.minute` clock; it is checked at the first real filled order.
 */

/** The effective order record a TSP Log row is joined to (from `broker-orders.ts`; absent = the row is no order). */
export interface OrderLink {
	readonly chart: ChartId;
	/** ET clock `YYYY-MM-DD HH:MM` of the order record (the executor's signal minute). */
	readonly minute: string;
	/** Position key `FrA<n>-<cMR|nMR>`. */
	readonly key: string;
	readonly phase: Phase;
}

export type Mt5Kind =
	| 'filled'
	| 'open'
	| 'terminal'
	| 'not_filled'
	| 'close_pending'
	| 'unknown'
	| 'see_first'
	| 'none'
	| 'truncated'
	| 'out-of-scope'
	| 'pending'
	| 'unavailable'
	| 'too-long'
	| 'not-traded'
	| 'dash';

export interface Mt5Cell {
	readonly kind: Mt5Kind;
	/** Text of the `MT5 status` column. */
	readonly status: string;
	/** Which side of the order the row shows (null when no ledger row is joined). */
	readonly phase: Phase | null;
	readonly order: TradeOrder | null;
	/** Further ledger rows on the same key that are not shown here (they are in `unmatched`). */
	readonly extra: number;
	/** `chart|minute|key|phase` of a cell that holds ledger values: the first shown row of a group carries them. */
	readonly group: string | null;
}

/**
 * What the ledger query says: still loading, failed (503 or other), not asked (range over 365 days) or answered. A
 * truncated answer lacks the LATER rows (the API cuts after the limit): `lastMinute` is the latest `minute_et` it holds.
 */
export type Mt5Source =
	| { readonly state: 'pending' }
	| { readonly state: 'unavailable' }
	| { readonly state: 'too-long' }
	/**
	 * The zone of the view is not traded by the executor (`ZoneSpec.ordersTraded`): no ledger row is
	 * read or joined, whatever the query cache holds (D-g). Every row says so.
	 */
	| { readonly state: 'not-traded'; readonly zone: string }
	| {
			readonly state: 'ready';
			readonly orders: readonly TradeOrder[];
			readonly truncated?: boolean;
			readonly lastMinute?: string | null;
	  };

/** The latest `minute_et` of the rows (null when none has one). ET clock text compares as text. */
export function lastMinuteOf(orders: readonly TradeOrder[]): string | null {
	let last: string | null = null;
	for (const order of orders)
		if (order.minuteEt !== null && (last === null || order.minuteEt > last))
			last = order.minuteEt;
	return last;
}

/**
 * The answered source, with the truncation facts the join needs. Only the orders of `zone` are kept (D72, default Zone 1):
 * the request already asks for one zone, so this is a second safety, and an order of the other zone is neither joined nor
 * listed as unmatched (it belongs to the other page).
 */
export const readySource = (
	orders: readonly TradeOrder[],
	truncated: boolean,
	zone: string = DEFAULT_ZONE_NAME,
): Mt5Source => {
	const own = orders.filter((order) => order.zone === zone);
	return { state: 'ready', orders: own, truncated, lastMinute: lastMinuteOf(own) };
};

export interface Mt5Join {
	/** The MT5 cell of a TSP Log row id; a row that is no order has the dash cell. */
	readonly cellOf: (rowId: string) => Mt5Cell;
	/** Ledger rows no TSP Log row claimed (orphan close, key extras, outside the visible rows). Empty unless `ready`. */
	readonly unmatched: readonly TradeOrder[];
	/**
	 * Ledger rows of the test runs (the `watch-fixture` check, position key `FrA9` + 4 digits, and the connector smoke run,
	 * `smoke-<stamp>-<leg>`): real demo orders at the broker that never had a Set Story row, so no TSP Log row can claim them. Kept out of `unmatched` and not shown in the page (D67).
	 */
	readonly fixtures: readonly TradeOrder[];
	/**
	 * Ledger rows closed outside the executor's close whose entry a row shows but whose exit no AC row shows (the exit signal
	 * has not come yet, or never does). The page lists them.
	 */
	readonly brokerExits: readonly TradeOrder[];
	/**
	 * The same join with the carrier of each order chosen over the given rows in the given order (the rows shown, after the
	 * filters and the sort): the first row of a group keeps the ledger values, the others get `See the first row`.
	 */
	readonly carry: (rows: readonly { readonly id: string }[]) => Mt5Join;
}

/** The part of the user's trading-day range that tells which unclaimed ledger rows are worth a notice. */
export interface Mt5UserRange {
	readonly start: string;
	readonly end: string;
}

/** Charts that can have orders: all six (D64), each executed at amarkets by asset (ETHUSD / BTCUSD). */
const DEMO_CHARTS: ReadonlySet<string> = new Set<ChartId>(CHART_IDS);
const DEMO_MODE = 'demo';

/**
 * Position key of a `watch-fixture` order: `FrA9` + 4 digits, no `-cMR` / `-nMR` suffix (hub `oasus_trade/fixture_key.py`,
 * `FIXTURE_KEY_RE`; a key of the engine always carries the suffix, so the two never collide).
 */
const FIXTURE_KEY_RE = /^FrA9\d{4}$/;

/**
 * Position key of an order of the connector smoke run (`smoke-20261218T073428-buy-close`): a stamp, then the leg. A key of
 * the engine is `<FrA|FSP...>-<cMR|nMR>`, so the two never collide.
 */
const SMOKE_KEY_RE = /^smoke-\d{8}T\d{6}-[a-z-]+$/;

/**
 * True for a DEMO order of a test run (the hardcoded-ingest fixture check or the connector smoke run): a test order, not a
 * signal of the engine, so the page shows it nowhere (D67, D68). A row of another mode with such a key is not hidden here:
 * it stays in `unmatched` with its mode.
 */
export function isFixtureOrder(order: TradeOrder): boolean {
	return (
		order.mode === DEMO_MODE &&
		order.positionKey !== null &&
		(FIXTURE_KEY_RE.test(order.positionKey) || SMOKE_KEY_RE.test(order.positionKey))
	);
}

export const MT5_NO_ORDER = 'No MT5 order';
export const MT5_OUT_OF_SCOPE = 'Not in demo scope';
export const MT5_PENDING = '...';
export const MT5_UNAVAILABLE = 'Unavailable';
export const MT5_NOT_REQUESTED = 'Not requested';
export const MT5_TRUNCATED = 'Not loaded (truncated)';
export const MT5_SEE_FIRST = 'See the first row of this order';
/** CSV text of a row that points to the first row of its order (empty stays for a row that is no order). */
export const MT5_SEE_FIRST_CSV = 'See first row';
export const MT5_TERMINAL_CLOSE = 'Closed in the terminal (not by the executor)';
export const MT5_BROKER_CLOSE = 'Closed at the broker (stop-loss or by hand)';
/** `Comment` of the AC row of a broker close: the ledger holds no broker comment, only the id of its own record. */
export const MT5_BROKER_CLOSE_COMMENT = 'Closed at broker (S/L or manual)';
/** `close_reason` the executor writes for a position the broker closed (hub `oasus_trade/ledger.py`, `REASON_BROKER_CLOSE`). */
const BROKER_CLOSE_REASON = 'broker_close';
/** CSV text of a cell whose ledger answer is missing (loading, failed, not asked): never a status look-alike. */
export const MT5_NOT_LOADED = 'Not loaded';
/** Status text of every row of a zone that is not traded: `Not traded in Zone 9` (the zone verbatim). */
export const MT5_NOT_TRADED_PREFIX = 'Not traded in ';
export const mt5NotTradedText = (zone: string): string => `${MT5_NOT_TRADED_PREFIX}${zone}`;

const cell = (kind: Mt5Kind, status: string): Mt5Cell => ({
	kind,
	status,
	phase: null,
	order: null,
	extra: 0,
	group: null,
});

/** A row that is no order: dashes everywhere. */
export const DASH_CELL: Mt5Cell = cell('dash', MT5_DASH);

/** Tooltip of the status cell per kind: why there is no value (the Broker order column stays valid). */
export function mt5StatusTitle(value: Mt5Cell): string | undefined {
	switch (value.kind) {
		case 'none':
			return 'The demo executor has not sent this order: the MT5 ledger holds no row for it (the order switch may be engaged).';
		case 'truncated':
			return 'The list was cut at the row limit; narrow the date range';
		case 'out-of-scope':
			return 'This chart is not one of the six charts the demo executor trades (ETHUSD, BTCUSD at amarkets).';
		case 'pending':
			return 'The MT5 orders are loading.';
		case 'unavailable':
			return 'The MT5 orders could not be loaded; the derived Broker order column is still valid.';
		case 'too-long':
			return 'Range over 365 days: not requested';
		case 'not-traded':
			return `${value.status}: this zone is not in the zone table; MT5 orders of this zone are not read here.`;
		case 'unknown':
			return 'The ledger does not know whether the broker filled this order (no answer was recorded).';
		case 'close_pending':
			return 'The close is still being retried by the executor.';
		case 'terminal':
			return 'The exit deal was read from the terminal history: a manual close, S/L or T/P.';
		case 'see_first':
			return MT5_SEE_FIRST;
		default:
			return undefined;
	}
}

const withReason = (head: string, status: string | null, reason: string | null): string =>
	`${head}${status ? `: ${status}` : ''}${reason ? ` (${reason})` : ''}`;

const attemptsText = (order: TradeOrder): string =>
	order.closeAttempts > 1 ? ` · ${order.closeAttempts} close attempts` : '';

/** The broker record is itself one of the counted close intents and sends no order: only the others were attempts. */
const failedAttemptsText = (order: TradeOrder): string => {
	const failed = order.closeAttempts - 1;
	return failed < 1 ? '' : ` · after ${failed} failed close attempt${failed === 1 ? '' : 's'}`;
};

/** A close that is still in flight (the executor retries it), not a final failure. */
const CLOSE_IN_FLIGHT: ReadonlySet<string> = new Set(['retry', 'pending', 'sending']);

export const isBrokerClose = (order: TradeOrder): boolean =>
	order.state === 'closed' && order.closeReason === BROKER_CLOSE_REASON;

/** A position that was not closed by the executor's own close order: broker close (D-70) or terminal history. */
export const closedOutside = (order: TradeOrder): boolean =>
	isBrokerClose(order) || (order.state === 'closed' && order.closeSource === 'terminal');

/** The status cell of one ledger row for the role of the row (open = AO, close = AC). */
function filledCell(order: TradeOrder, phase: Phase, extra: number, group: string): Mt5Cell {
	const more = extra > 0 ? ` +${extra}` : '';
	const make = (kind: Mt5Kind, status: string): Mt5Cell => ({
		kind,
		status: `${status}${more}`,
		phase,
		order,
		extra,
		group,
	});
	if (order.state === 'unknown') {
		const shown = phase === 'open' ? order.status : (order.closeStatus ?? order.status);
		return make(
			'unknown',
			`Broker outcome not known to the ledger${shown ? ` (${shown})` : ''}`,
		);
	}
	if (phase === 'open') {
		if (order.state === 'not_filled')
			return make('not_filled', withReason('Not filled', order.status, order.reason));
		return order.state === 'closed' ? make('filled', 'Filled') : make('open', 'Open');
	}
	if (order.state === 'closed') {
		if (!closedOutside(order)) return make('filled', `Filled${attemptsText(order)}`);
		return make(
			'terminal',
			isBrokerClose(order)
				? `${MT5_BROKER_CLOSE}${failedAttemptsText(order)}`
				: `${MT5_TERMINAL_CLOSE}${attemptsText(order)}`,
		);
	}
	if (order.state === 'orphan_close')
		return make(
			'not_filled',
			`${withReason('Orphan close', order.closeStatus, order.closeReason)}${attemptsText(order)}`,
		);
	if (order.closeStatus !== null && CLOSE_IN_FLIGHT.has(order.closeStatus))
		return make(
			'close_pending',
			`${withReason('Close pending', order.closeStatus, order.closeReason)}${attemptsText(order)}`,
		);
	return make(
		'not_filled',
		`${withReason('Close not filled', order.closeStatus, order.closeReason)}${attemptsText(order)}`,
	);
}

const RANK: Record<TradeOrder['state'], number> = {
	closed: 0,
	open: 1,
	unknown: 2,
	not_filled: 3,
	orphan_close: 4,
};

/** Filled before unknown before not filled, then the API order (minute, chart, key, idem key). */
function firstFirst(orders: readonly TradeOrder[]): TradeOrder[] {
	return orders
		.map((order, index) => ({ order, index }))
		.sort((a, b) => RANK[a.order.state] - RANK[b.order.state] || a.index - b.index)
		.map((entry) => entry.order);
}

/** Only a demo-mode row of a demo chart can match a TSP Log row; any other row stays in `unmatched`. */
const joinable = (order: TradeOrder): boolean =>
	order.mode === DEMO_MODE && DEMO_CHARTS.has(order.chart);

/**
 * The ledger position key is the FrA number only (`FrA1`: the connector keeps the part before the first dash), while the TSP Log
 * label carries `FrA1-nMR`. Both sides are compared by that part, so either spelling joins.
 */
const joinKeyOf = (key: string): string => key.split('-')[0] ?? key;

function indexOrders(
	orders: readonly TradeOrder[],
	minuteOf: (order: TradeOrder) => string | null,
): Map<string, TradeOrder[]> {
	const map = new Map<string, TradeOrder[]>();
	for (const order of orders) {
		const minute = minuteOf(order);
		if (!joinable(order) || minute === null || order.positionKey === null) continue;
		const key = `${order.chart}|${minute}|${joinKeyOf(order.positionKey)}`;
		const bucket = map.get(key);
		if (bucket) bucket.push(order);
		else map.set(key, [order]);
	}
	return map;
}

/** Orders closed outside the executor's close (broker, terminal), by chart and key: candidates of an AC row with no normal join. */
function indexOutsideCloses(orders: readonly TradeOrder[]): Map<string, TradeOrder[]> {
	const map = new Map<string, TradeOrder[]>();
	for (const order of orders) {
		if (
			!joinable(order) ||
			!closedOutside(order) ||
			order.minuteEt === null ||
			order.positionKey === null
		)
			continue;
		const key = `${order.chart}|${joinKeyOf(order.positionKey)}`;
		const bucket = map.get(key);
		if (bucket) bucket.push(order);
		else map.set(key, [order]);
	}
	return map;
}

/** The trading day D (`YYYY-MM-DD`) of an ET clock text `YYYY-MM-DD HH:MM` in the zone of the page. */
const dayOfMinute = (minute: string, zone: Zone): string | null =>
	tradingDayOf(`${minute.replace(' ', 'T')}:00Z`, zone);

/** The trading day of the close of an order (the ET wall clock of `close_time_et`, else its close minute), null when it has none. */
function closeDayOf(order: TradeOrder, zone: Zone): string | null {
	if (order.closeTimeEt !== null) return tradingDayOf(`${order.closeTimeEt.slice(0, 19)}Z`, zone);
	return order.closeMinuteEt === null ? null : dayOfMinute(order.closeMinuteEt, zone);
}

/**
 * The open minutes that can stand between a position and an AC row: AO rows by chart and full position key (cMR and nMR
 * are separate tickets), ledger orders (filled or not) by chart and FrA number (the ledger key has no suffix).
 */
function openMinutes(
	linked: readonly LinkedRow[],
	orders: readonly TradeOrder[],
): (link: OrderLink) => readonly string[] {
	const map = new Map<string, string[]>();
	const add = (id: string, minute: string) => {
		const bucket = map.get(id);
		if (bucket) bucket.push(minute);
		else map.set(id, [minute]);
	};
	for (const { link } of linked)
		if (link.phase === 'open') add(`row|${link.chart}|${link.key}`, link.minute);
	for (const order of orders)
		if (joinable(order) && order.minuteEt !== null && order.positionKey !== null)
			add(`ledger|${order.chart}|${joinKeyOf(order.positionKey)}`, order.minuteEt);
	return (link) => [
		...(map.get(`row|${link.chart}|${link.key}`) ?? []),
		...(map.get(`ledger|${link.chart}|${joinKeyOf(link.key)}`) ?? []),
	];
}

/**
 * The order closed outside the executor an AC row with no normal join takes: unclaimed, same chart and key, opened at or
 * before the AC minute (the LATEST such open wins), its close day or open day being the trading day of the AC row, and no
 * later open (`opened`) up to the AC minute (that AC row belongs to the later position).
 */
function outsideCloseFor(
	link: OrderLink,
	candidates: readonly TradeOrder[],
	claimed: ReadonlySet<TradeOrder>,
	opened: readonly string[],
	zone: Zone,
): TradeOrder | null {
	const day = dayOfMinute(link.minute, zone);
	if (day === null) return null;
	let best: TradeOrder | null = null;
	for (const order of candidates) {
		const from = order.minuteEt;
		if (claimed.has(order) || from === null || from > link.minute) continue;
		if (opened.some((minute) => minute > from && minute <= link.minute)) continue;
		if (order.tradingDay !== day && closeDayOf(order, zone) !== day) continue;
		if (best === null || (best.minuteEt !== null && from > best.minuteEt)) best = order;
	}
	return best;
}

interface JoinRow {
	readonly id: string;
	readonly chart: ChartId;
	readonly orderLink?: OrderLink | null;
}

/** The pending / unavailable / too-long cell of a linked row, or null when the ledger answered. */
const placeholder = (source: Mt5Source): Mt5Cell | null =>
	source.state === 'pending'
		? cell('pending', MT5_PENDING)
		: source.state === 'unavailable'
			? cell('unavailable', MT5_UNAVAILABLE)
			: source.state === 'too-long'
				? cell('too-long', MT5_NOT_REQUESTED)
				: null;

/**
 * True when a ledger row of this link could lie in the part the API cut. The API cuts the LATER rows by
 * `coalesce(minute_et, close_minute_et)` (an orphan close sorts at its close minute), so an AO row at or after the last
 * loaded minute, and any AC row (a close can sort anywhere), may have its order in the cut part. This stays conservative.
 */
function maybeCut(link: OrderLink, source: Mt5Source): boolean {
	if (source.state !== 'ready' || !source.truncated) return false;
	if (link.phase === 'close') return true;
	const last = source.lastMinute === undefined ? lastMinuteOf(source.orders) : source.lastMinute;
	return last === null || link.minute >= last;
}

const SEE_FIRST_CELL: Mt5Cell = cell('see_first', MT5_SEE_FIRST);

/** A join whose carriers are chosen over `rows` in their order (see `Mt5Join.carry`). */
function carried(
	base: ReadonlyMap<string, Mt5Cell>,
	unmatched: readonly TradeOrder[],
	fixtures: readonly TradeOrder[],
	brokerExits: readonly TradeOrder[],
	rows: readonly { readonly id: string }[],
): Mt5Join {
	const cells = new Map<string, Mt5Cell>();
	const seen = new Set<string>();
	for (const { id } of rows) {
		const value = base.get(id);
		if (!value) continue;
		if (value.group !== null) {
			if (seen.has(value.group)) {
				cells.set(id, SEE_FIRST_CELL);
				continue;
			}
			seen.add(value.group);
		}
		cells.set(id, value);
	}
	return {
		cellOf: (rowId) => cells.get(rowId) ?? base.get(rowId) ?? DASH_CELL,
		unmatched,
		fixtures,
		brokerExits,
		carry: (next) => carried(base, unmatched, fixtures, brokerExits, next),
	};
}

/** The join of a zone that is not traded: every row, linked or not, carries the same cell; no ledger row is read. */
function notTradedJoin(zone: string): Mt5Join {
	const value = cell('not-traded', mt5NotTradedText(zone));
	const join: Mt5Join = {
		cellOf: () => value,
		unmatched: [],
		fixtures: [],
		brokerExits: [],
		carry: () => join,
	};
	return join;
}

/** True when a ledger row nobody claimed is worth a notice: the user's range holds its trading day or its close day. */
function inUserRange(order: TradeOrder, range: Mt5UserRange | undefined, zone: Zone): boolean {
	if (range === undefined) return true;
	const within = (day: string | null) => day !== null && day >= range.start && day <= range.end;
	return within(order.tradingDay) || within(closeDayOf(order, zone));
}

interface LinkedRow {
	readonly id: string;
	readonly link: OrderLink;
	readonly group: string;
}

/**
 * Joins the effective order records of the TSP Log rows to the ledger rows. Every row with an `orderLink` gets a cell
 * (a ledger match, `No MT5 order` (inside the loaded range only), `Not loaded (truncated)`, `Not in demo scope`, or the
 * loading / unavailable text); every other row has the dash cell. A ledger row no row claimed is in `unmatched`, except an
 * order of the extra day before the user's range (`userRange`) whose close day is outside it. `zone` (default Zone 1) is the
 * zone of the rows: its day cut gives the close day.
 */
export function joinMt5Orders(
	rows: readonly JoinRow[],
	source: Mt5Source,
	userRange?: Mt5UserRange,
	zone?: string | null,
): Mt5Join {
	if (source.state === 'not-traded') return notTradedJoin(source.zone);
	const base = new Map<string, Mt5Cell>();
	const waiting = placeholder(source);
	const orders = source.state === 'ready' ? source.orders : [];
	const opens = indexOrders(orders, (order) => order.minuteEt);
	const closes = indexOrders(orders, (order) => order.closeMinuteEt);
	const outside = indexOutsideCloses(orders);
	const claimed = new Set<TradeOrder>();
	const closeClaimed = new Set<TradeOrder>();
	const linked: LinkedRow[] = [];
	for (const row of rows) {
		const link = row.orderLink;
		if (!link) continue;
		if (waiting) base.set(row.id, waiting);
		else if (!DEMO_CHARTS.has(link.chart))
			base.set(row.id, cell('out-of-scope', MT5_OUT_OF_SCOPE));
		else
			linked.push({
				id: row.id,
				link,
				group: `${link.chart}|${link.minute}|${link.key}|${link.phase}`,
			});
	}
	// Pass 1: the normal join of every group, once per group (the same match on every row of the group).
	const found = new Map<string, TradeOrder[]>();
	for (const { link, group } of linked) {
		if (found.has(group)) continue;
		const index = link.phase === 'open' ? opens : closes;
		const list = firstFirst(
			index.get(`${link.chart}|${link.minute}|${joinKeyOf(link.key)}`) ?? [],
		);
		found.set(group, list);
		const [first] = list;
		if (first) {
			claimed.add(first);
			if (link.phase === 'close') closeClaimed.add(first);
		}
	}
	// Pass 2: an AC group with no normal join takes an order closed outside the executor, never one a normal close join claimed.
	const opened = openMinutes(linked, orders);
	const done = new Set<string>();
	for (const { link, group } of linked) {
		if (done.has(group)) continue;
		done.add(group);
		if (link.phase !== 'close' || (found.get(group) ?? []).length > 0) continue;
		const pick = outsideCloseFor(
			link,
			outside.get(`${link.chart}|${joinKeyOf(link.key)}`) ?? [],
			closeClaimed,
			opened(link),
			zone,
		);
		if (!pick) continue;
		found.set(group, [pick]);
		claimed.add(pick);
		closeClaimed.add(pick);
	}
	for (const { id, link, group } of linked) {
		const [first, ...rest] = found.get(group) ?? [];
		base.set(
			id,
			first
				? filledCell(first, link.phase, rest.length, group)
				: maybeCut(link, source)
					? cell('truncated', MT5_TRUNCATED)
					: cell('none', MT5_NO_ORDER),
		);
	}
	const unclaimed = orders.filter(
		(order) => !claimed.has(order) && inUserRange(order, userRange, zone),
	);
	const fixtures = unclaimed.filter(isFixtureOrder);
	const unmatched = unclaimed.filter((order) => !isFixtureOrder(order));
	const brokerExits = orders.filter(
		(order) =>
			closedOutside(order) &&
			claimed.has(order) &&
			!closeClaimed.has(order) &&
			!isFixtureOrder(order) &&
			inUserRange(order, userRange, zone),
	);
	return carried(base, unmatched, fixtures, brokerExits, rows);
}

type Raw = string | number | null;

/** AO `Margin` text: `25.31 (0.51%)`, the margin alone when the percent is unknown, null (dash) without a margin. */
function marginText(order: TradeOrder): string | null {
	if (order.margin === null || !Number.isFinite(order.margin)) return null;
	const amount = mt5Amount(order.margin);
	const percent = order.marginPctEquity;
	return percent === null || !Number.isFinite(percent)
		? amount
		: `${amount} (${percent.toFixed(2)}%)`;
}

/** The raw values of the MT5 columns for the role of the row; a column the role does not show is null. */
function rawOf(value: Mt5Cell): Record<string, Raw> {
	const order = value.order;
	const empty: Record<string, Raw> = { [TSP_LOG_MT5_STATUS_KEY]: value.status };
	// A never-filled open carries no MT5 value (the API sends none); show status and reason only.
	if (!order || value.phase === null || order.state === 'not_filled') return empty;
	const entry = value.phase === 'open';
	return {
		...empty,
		[TSP_LOG_MT5_SYMBOL_KEY]: order.symbol,
		[TSP_LOG_MT5_TICKET_KEY]: order.ticket,
		[TSP_LOG_MT5_FILL_ET_KEY]: entry ? order.timeEt : order.closeTimeEt,
		[TSP_LOG_MT5_SERVER_TIME_KEY]: entry ? order.timeLabel : order.closeTimeLabel,
		[TSP_LOG_MT5_TYPE_KEY]: entry ? order.type : order.closeType,
		[TSP_LOG_MT5_VOLUME_KEY]: order.volume,
		[TSP_LOG_MT5_PRICE_OPEN_KEY]: entry ? order.priceOpen : null,
		[TSP_LOG_MT5_SL_KEY]: entry ? order.sl : null,
		[TSP_LOG_MT5_TP_KEY]: entry ? order.tp : null,
		[TSP_LOG_MT5_PRICE_CLOSE_KEY]: entry ? null : order.priceCloseOrCurrent,
		[TSP_LOG_MT5_SWAP_KEY]: entry ? null : order.swap,
		[TSP_LOG_MT5_COMMISSION_KEY]: entry ? null : order.commission,
		[TSP_LOG_MT5_PROFIT_KEY]: entry ? null : order.profit,
		[TSP_LOG_MT5_COMMENT_KEY]: entry
			? order.comment
			: isBrokerClose(order)
				? MT5_BROKER_CLOSE_COMMENT
				: order.closeComment,
		[TSP_LOG_MT5_LOT_UNIT_KEY]: order.lotUnit,
		[TSP_LOG_MT5_MARGIN_KEY]: entry ? marginText(order) : null,
		[TSP_LOG_MT5_EQUITY_KEY]: entry ? order.equity : order.equityClose,
	};
}

/** Raw number of a money column (for the sign colour), null when the row shows none. */
export const mt5Money = (value: Mt5Cell, key: string): number | null => {
	const raw = rawOf(value)[key];
	return typeof raw === 'number' ? raw : null;
};

/** CSV text of the status column: empty for a row that is no order, `See first row` for a row that points to the first row of its order. */
function csvStatus(value: Mt5Cell): string {
	switch (value.kind) {
		case 'dash':
			return '';
		case 'see_first':
			return MT5_SEE_FIRST_CSV;
		case 'pending':
		case 'unavailable':
		case 'too-long':
			return MT5_NOT_LOADED;
		default:
			return value.status;
	}
}

/**
 * Text of one MT5 column of a row. `table`: formatted, a dash for no value, `Fill time (ET)` as `YYYY-MM-DD HH:MM:SS ET`.
 * `csv`: values as the API sent them (numbers unformatted, the margin cell as its table text `25.31 (0.51%)`, `Fill time (ET)` the ISO time with offset, `MT5 time (server)`
 * the broker label), empty for no value; `MT5 status` carries the state text in both (`Not loaded` when the ledger answer is missing).
 */
export function mt5Text(value: Mt5Cell, key: string, mode: 'table' | 'csv' = 'table'): string {
	const raw = rawOf(value)[key] ?? null;
	if (key === TSP_LOG_MT5_STATUS_KEY) return mode === 'csv' ? csvStatus(value) : value.status;
	if (raw === null) return mode === 'csv' ? '' : MT5_DASH;
	if (mode === 'csv') return String(raw);
	if (key === TSP_LOG_MT5_FILL_ET_KEY) return etFillText(String(raw)) ?? MT5_DASH;
	if (key === TSP_LOG_MT5_TICKET_KEY) return mt5Ticket(Number(raw));
	if (key === TSP_LOG_MT5_LOT_UNIT_KEY) return mt5Plain(Number(raw));
	if (key === TSP_LOG_MT5_EQUITY_KEY) return mt5Amount(Number(raw));
	return typeof raw === 'number' ? mt5Number(raw) : raw;
}

/** The broker label could not be converted to UTC by the executor: the label shows, the ET time does not. */
export const mt5FillTimeMissing = (value: Mt5Cell): boolean => {
	const raw = rawOf(value);
	return raw[TSP_LOG_MT5_SERVER_TIME_KEY] != null && raw[TSP_LOG_MT5_FILL_ET_KEY] == null;
};
