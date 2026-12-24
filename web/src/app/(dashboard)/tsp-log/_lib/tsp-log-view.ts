import type { ChartId } from '@/config/charts';
import type { PrezoneIndex } from '@/lib/prezone-grey';
import { labelOf, nonDefaultZone, type TradingDay } from '@/lib/trading-day';
import type { PipelineRow } from '@/types/pipeline';
import {
	type BrokerOrders,
	brokerOrdersOf,
	noOrderText,
	type OrderAnomaly,
	type OrderDecision,
} from './broker-orders';
import { invOf, type SideRead } from './inversion';
import { sliceByMinute } from './minute-slice';
import type { OrderLink } from './mt5-orders';
import {
	centisText,
	countedPips,
	type RecordType,
	recordTypeOf,
	sumCentis,
	toCentis,
} from './pips';
import { joinOrders, orderAsRead, orderJoined, sideOfDecision, type Target } from './row-orders';
import { groupBy } from './tsp-log-totals';
import { buildTspData, sortTspRows, type TspRow } from './tsp-view';
import {
	minuteOfPoint,
	type SstPoint,
	type TspWindow,
	type WindowAnomaly,
	type WindowKind,
	windowsOf,
} from './tsp-windows';

export type {
	DayTotal,
	TspLogFilters,
	TspLogItem,
	TspLogKpis,
} from './tsp-log-totals';
export {
	applyTspFilters,
	chartsText,
	dayTotalsOf,
	flatLogItems,
	groupedLogItems,
	groupIspPips,
	groupPipsCentis,
	isLogFiltered,
	logRowsOf,
	totalCounts,
	totalRef,
	totalTitle,
	tspLogKpis,
} from './tsp-log-totals';
export { filterTspRows, groupTspRows, sortTspRows } from './tsp-view';

/**
 * View model of the TSP Log (D58): the transaction rows of the six charts that lie inside a non-eGVA tSP
 * window (`tsp-windows.ts`), each with the sst status and the pips of its minute, plus the sst boundary records
 * that have no pipeline row. The ownership view (own / tail, grey, D41, D45) is the one of `buildTspData`; this
 * module only selects, annotates and totals. Pure, uncapped. Clock values are ET, as stored (D19).
 *
 * Pips: the pips of one row = the sum of the pips of the sst records of the SAME chart in the SAME minute, in
 * integers of 1/100 pip, one count per event: records sharing (aq_num, pips) in the minute count once (operator
 * 2026-12-15, "Satu kali per event"). When several pipeline rows share a chart-minute, the first row SHOWN carries the pips and the
 * others show a dash, so the day total never counts a record twice (`applyTspFilters` re-assigns the carrier after
 * the kind filter and the search, so hiding the first row never drops the pips of the minute).
 *
 * Two window kinds: `tSP` and `iSP` (Inversion window, `tsp-windows.ts`). A row carries its `windowKind`, the side as
 * read (`sideRead`, from the EntryType / ExitType of the pipeline row), the `brokerOrder` and the `inverted` flag.
 * The broker rule is DECIDED (operator D-51, D60; `inversion.ts`, `broker-orders.ts`, `row-orders.ts`): only a Set
 * Story AO / AC record is an order. A pipeline row an order record is joined to shows the Broker order (the side as
 * read, the opposite for an InV action of an iSP window and for the close of its ticket, or `No order (<reason>)`);
 * every other row shows a dash. Pips of an iSP row are INVERTED (D75, operator 2026-12-24): the event of an InV record
 * shows the opposite sign of the stored `sst.pips` (-4.80 is +4.80), because the position is the opposite of the side
 * read; a tSP row is never inverted. `Broker pips` (iSP rows only) follows the ticket of the
 * order and leaves out the events of records that never trade; Total rows are per trading day AND per kind, so the tSP
 * totals are never mixed with iSP pips.
 */
export interface TspLogRow extends TspRow {
	/** `pipeline` = a transaction row of the pipeline; `sst` = built from an sst record that has no pipeline row. */
	readonly origin: 'pipeline' | 'sst';
	/** Trading day of the window, hence of the row's clock (the day cut of the zone, 17:00 in Zone 1). */
	readonly tradingDay: TradingDay;
	readonly windowKey: string;
	/** The window runs to the end of the trading day (no dePrio). */
	readonly windowOpenAtDayEnd: boolean;
	/** Verbatim sst statuses of the chart-minute, without `None`; empty when the minute has no status. */
	readonly statuses: readonly string[];
	/** Whole 1/100 pips shown on this row (the minute's when it carries them; inverted in an iSP, D75), null = a dash. */
	readonly pipsCentis: number | null;
	/**
	 * The pips carrier key: `chart|YYYY-MM-DD HH:MM` of a pipeline row, `sst|chart|minute|aq_num|centis` of an sst-built
	 * row (one event); null for an sst-built row without pips. The first shown row of a key carries the pips.
	 */
	readonly minuteKey: string | null;
	/** Whole 1/100 pips of the chart-minute (inverted in an iSP, D75), whichever row of the minute carries them. */
	readonly minutePipsCentis: number | null;
	/** Kind of the window the row lies in. */
	readonly windowKind: WindowKind;
	/** An effective inverted order (an InV action of an iSP window, or its close) is joined to this row. */
	readonly inverted: boolean;
	/** Side as read (EntryType / ExitType of the pipeline row); `?` = cannot be joined; null = no entry / exit. */
	readonly sideRead: SideRead | null;
	/** D66: the Side (read) text, the action as read (`Open Buy`, `Close Short`); `?` / bare side when no phase. */
	readonly sideAction: string | null;
	/** Broker order text; `?` = unknown; `No order (...)` = refused; null = the row is no order (a dash). */
	readonly brokerOrder: string | null;
	/**
	 * D61: the effective order record (AO / AC) this row is joined to, for the join to the MT5 ledger; null = the row is no
	 * order, or its join is ambiguous or the order is refused (no real order exists then).
	 */
	readonly orderLink?: OrderLink | null;
	/** Broker pips (iSP rows only, null on a tSP row): the inverted pips of the row without the events that never trade. */
	readonly brokerPipsCentis: number | null;
	/** Broker pips of the whole chart-minute (iSP rows only), whichever row of the minute carries them. */
	readonly minuteBrokerPipsCentis: number | null;
	/** D69: the record types of the row's chart-minute (sst story actions), FrA first: the bullets of the Status column. */
	readonly recordTypes?: readonly RecordType[];
}

/** The distinct record types (FrA before xPip) of the sst records of a chart-minute. */
function recordTypesOf(points: readonly SstPoint[]): readonly RecordType[] {
	const found = new Set(points.map((point) => recordTypeOf(point.storyAction)));
	return (['FrA', 'xPip'] as const).filter((type) => found.has(type));
}

export interface TspLogData {
	/** Every listed row, time ascending (chart order, then source position as tie-break). */
	readonly rows: readonly TspLogRow[];
	/** Every window of the range, including the ones with no listed row. */
	readonly windows: readonly TspWindow[];
	/** Every pipeline row listed in the range (transaction or not). */
	readonly pipelineRowCount: number;
	/** Transaction rows of the range (what the TSP Log listed before D58). */
	readonly transactionCount: number;
	/** Transaction rows of the range that lie outside every tSP window (not listed). */
	readonly outsideWindows: number;
	/** Transaction rows whose clock does not parse: they cannot be placed in a window and are listed in neither count. */
	readonly unparsedClockRows: number;
	/** Records that could not open a window because a window of the other kind was open (never silent). */
	readonly anomalies: readonly WindowAnomaly[];
	/** Order records (AO / AC) whose side could not be joined to a pipeline row (also a minute with no row). */
	readonly unjoinedOrders: number;
	/** Order records refused because they do not fit their window (never silent). */
	readonly orderAnomalies: readonly OrderAnomaly[];
}

const CLOCK = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/;
const NONE_STATUS = 'none';

function linkOf(decision: OrderDecision, phase: OrderDecision['phase'] | null): OrderLink | null {
	if (!decision.effective || phase === null) return null;
	return { chart: decision.chart, minute: decision.minute, key: decision.key, phase };
}

const minuteOfRow = (row: TspRow): string | null =>
	row.clock === null ? null : row.clock.slice(0, 16);

function statusesOf(points: readonly SstPoint[]): string[] {
	const seen = new Set<string>();
	for (const point of points) {
		const text = (point.status ?? '').trim();
		if (text !== '' && text.toLowerCase() !== NONE_STATUS) seen.add(text);
	}
	return [...seen];
}

/** `aq_num|centis`: one event of the Set Story inside a chart-minute; a null aq_num is its own value (D58). */
const eventKey = (point: SstPoint, centis: number): string =>
	`${point.aqNum === null ? 'null' : point.aqNum}|${centis}`;

interface MinuteEvent {
	readonly key: string;
	readonly centis: number;
	/** At least one record of the event carries the `InV ` label: it decides the sign of the Pips of an iSP (D75). */
	readonly inv: boolean;
	/** At least one record of the event closes an inverted ticket, or is an InV record that is no order: Broker pips. */
	readonly brokerInv: boolean;
	/** At least one record of the event never trades (no-order decision, eGVA chart state, `#shadowVoid`): D-51 E1, E5, E11. */
	readonly blocked: boolean;
}

/** Broker pips take the inversion of the ticket of an order; a record that is no order takes the one of its label. */
function invertsBrokerPips(point: SstPoint, orders: BrokerOrders): boolean {
	const decision = orders.decisions.get(point.id);
	return decision ? decision.inverted : invOf(point.storyAction) !== null;
}

/**
 * The single place that turns the pips of the records of a minute into events. Operator rule (2026-12-15, "Satu kali
 * per event"): records of one chart-minute that share (aq_num, pips) are one event stored as several rows, so they
 * count once; records without pips never count.
 */
function minuteEvents(points: readonly SstPoint[], orders: BrokerOrders): MinuteEvent[] {
	const events = new Map<string, MinuteEvent>();
	for (const point of points) {
		const counted = countedPips(point);
		if (counted === null) continue;
		const centis = toCentis(counted);
		const key = eventKey(point, centis);
		const seen = events.get(key);
		events.set(key, {
			key,
			centis,
			inv: invOf(point.storyAction) !== null || (seen?.inv ?? false),
			brokerInv: invertsBrokerPips(point, orders) || (seen?.brokerInv ?? false),
			blocked: orders.blocked.has(point.id) || (seen?.blocked ?? false),
		});
	}
	return [...events.values()];
}

/** The pips one event shows: as stored in a tSP; in an iSP the opposite sign for an InV event (D75; `0 - x` keeps +0). */
const shownCentis = (event: MinuteEvent, isp: boolean): number =>
	isp && event.inv ? 0 - event.centis : event.centis;

/** Pips of a minute as shown: one count per event; null when no record has pips. */
const minutePips = (
	points: readonly SstPoint[],
	orders: BrokerOrders,
	isp: boolean,
): number | null => sumCentis(minuteEvents(points, orders).map((event) => shownCentis(event, isp)));

/** The Broker pips of one iSP event: null when it never trades, else the pips in the direction of the ticket. */
const brokerCentis = (event: MinuteEvent): number | null =>
	event.blocked ? null : event.brokerInv ? 0 - event.centis : event.centis;

/** Broker pips of a minute: the same events (iSP only); an event that never trades has none. */
const minuteBrokerPips = (points: readonly SstPoint[], orders: BrokerOrders): number | null =>
	sumCentis(minuteEvents(points, orders).map(brokerCentis));

const windowSuffix = (window: TspWindow): string =>
	` · ${window.kind} window ${window.open.slice(11)}-${window.close.slice(11)} ET${
		window.closedBy === 'day-end'
			? ' (open at day end)'
			: window.closedBy === 'tSP'
				? ' (ended by a tSP window)'
				: ''
	}`;

const INVERTED_NOTE = ' · inverted: broker order = opposite of the read side';
const CLOSE_ONLY_NOTE = ' · close of a ticket opened in this window, after the window end';

function haystackOf(base: string, statuses: readonly string[], pips: number | null): string {
	return `${base} ${statuses.join(' ')} ${pips === null ? '' : centisText(pips)}`.toLowerCase();
}

function pipelineLogRow(
	row: TspRow,
	window: TspWindow,
	points: readonly SstPoint[],
	carriesPips: boolean,
	target: Target | undefined,
	orders: BrokerOrders,
	closeOnly = false,
): TspLogRow {
	const statuses = statusesOf(points);
	const isp = window.kind === 'iSP';
	const minute = minutePips(points, orders, isp);
	const pips = carriesPips ? minute : null;
	const brokerMinute = isp ? minuteBrokerPips(points, orders) : null;
	// D-51 E2: only a row an order record is joined to has a Broker order; every other row shows a dash.
	const order = target ? orderJoined(row, target) : orderAsRead(row);
	return {
		...row,
		origin: 'pipeline',
		tradingDay: window.day,
		windowKey: window.key,
		windowOpenAtDayEnd: window.closedBy === 'day-end',
		statuses,
		recordTypes: recordTypesOf(points),
		pipsCentis: pips,
		minuteKey: `${row.chart}|${minuteOfRow(row) ?? ''}`,
		minutePipsCentis: minute,
		windowKind: window.kind,
		...order,
		orderLink: target && !target.ambiguous ? linkOf(target.decision, target.phase) : null,
		brokerPipsCentis: carriesPips ? brokerMinute : null,
		minuteBrokerPipsCentis: brokerMinute,
		ref: `${row.ref}${windowSuffix(window)}${closeOnly ? CLOSE_ONLY_NOTE : ''}${order.inverted ? INVERTED_NOTE : ''}`,
		// The search finds the minute's pips on every row of the minute (the carrier is chosen after the filter).
		haystack: haystackOf(row.haystack, statuses, minute),
	};
}

/** The side and Broker order of an sst-built row: an order record has no pipeline row here, so its side is `?`. */
function sstOrder(
	point: SstPoint,
	orders: BrokerOrders,
): {
	readonly inverted: boolean;
	readonly sideRead: SideRead | null;
	readonly sideAction: string | null;
	readonly brokerOrder: string | null;
} {
	const decision: OrderDecision | undefined = orders.decisions.get(point.id);
	if (decision)
		return {
			inverted: decision.effective && decision.inverted,
			sideRead: '?',
			sideAction: '?',
			brokerOrder:
				decision.effective || decision.reason === null ? '?' : noOrderText(decision.reason),
		};
	// F7 / E2 wins: a record that is no order shows a dash, even with #shadowVoid (its pips are still no Broker pips).
	return { inverted: false, sideRead: null, sideAction: null, brokerOrder: null };
}

function sstLogRow(
	point: SstPoint,
	minute: string,
	window: TspWindow,
	carriesPips: boolean,
	minutePoints: readonly SstPoint[],
	orders: BrokerOrders,
	closeOnly: boolean,
	zone: string | null | undefined,
): TspLogRow {
	const match = CLOCK.exec(point.timestamp.trim());
	const date = match ? match[1] : '';
	const hhmm = match ? `${match[2]}:${match[3]}` : point.timestamp;
	const time = match ? `${date} ${hhmm}:${match[4] ?? '00'}` : point.timestamp;
	const action = point.storyAction ?? '';
	const statuses = statusesOf([point]);
	const counted = countedPips(point);
	const stored = counted === null ? null : toCentis(counted);
	const isp = window.kind === 'iSP';
	const order = sstOrder(point, orders);
	const decision = orders.decisions.get(point.id);
	const link = decision ? linkOf(decision, decision.phase) : null;
	// One count per event: the event of this record, over the records of its minute (inverted, never trades).
	const eventOf =
		stored === null
			? undefined
			: minuteEvents(minutePoints, orders).find(
					(entry) => entry.key === eventKey(point, stored),
				);
	const event = eventOf ? shownCentis(eventOf, isp) : stored;
	const pips = carriesPips ? event : null;
	const brokerEvent = eventOf ? brokerCentis(eventOf) : null;
	const source: PipelineRow = { id: `sst#${point.id}`, cells: { time, action } };
	return {
		id: source.id,
		chart: point.chart,
		source,
		time,
		hhmm,
		date,
		clock: match ? time : null,
		kind: '',
		grey: false,
		mcId: '',
		mcStart: null,
		mcEnd: null,
		mcClosure: null,
		mcGaps: [],
		mcGapNote: null,
		action,
		entry: '',
		exit: '',
		ref: `${point.chart} · ${labelOf(window.day, zone)} · ${date} ${hhmm} ET · sst record #${point.id}${windowSuffix(window)}${closeOnly ? CLOSE_ONLY_NOTE : ''}${order.inverted ? INVERTED_NOTE : ''}`,
		// After every pipeline row of the chart; the sst id keeps two records of one minute apart.
		position: 1_000_000 + point.id,
		haystack: haystackOf(`${point.chart} ${action} sst record`, statuses, event),
		origin: 'sst',
		tradingDay: window.day,
		windowKey: window.key,
		windowOpenAtDayEnd: window.closedBy === 'day-end',
		statuses,
		recordTypes: recordTypesOf([point]),
		pipsCentis: pips,
		// Records of one event (same chart-minute, aq_num and pips) share a key: the first shown row carries the pips.
		minuteKey:
			stored === null ? null : `sst|${point.chart}|${minute}|${eventKey(point, stored)}`,
		minutePipsCentis: event,
		windowKind: window.kind,
		...order,
		orderLink: link,
		brokerPipsCentis: isp && carriesPips ? brokerEvent : null,
		minuteBrokerPipsCentis: isp ? brokerEvent : null,
	};
}

interface MinutePoint {
	readonly point: SstPoint;
	readonly minute: string;
}

/** Per-chart lookups, built once: rows and sst records sorted by minute so a window is a binary-search slice. */
interface LogIndex {
	readonly pointsByMinute: Map<string, SstPoint[]>;
	readonly pointsByChart: Map<string, MinutePoint[]>;
	readonly rowsByChart: Map<string, TspRow[]>;
	readonly orders: BrokerOrders;
	/** Zone of the records (day names of the refs). */
	readonly zone: string | null | undefined;
	/** Order decisions by `chart|minute`. */
	readonly ordersByMinute: Map<string, OrderDecision[]>;
	/** F2: per window key, the effective ACs that close a ticket opened in the window but lie after its end. */
	readonly closeOnly: ReadonlyMap<string, readonly OrderDecision[]>;
}

function indexOf(
	rows: readonly TspRow[],
	sst: readonly SstPoint[],
	orders: BrokerOrders,
	closeOnly: ReadonlyMap<string, readonly OrderDecision[]>,
	zone: string | null | undefined,
): LogIndex {
	const dated: MinutePoint[] = [];
	for (const point of sst) {
		const minute = minuteOfPoint(point);
		if (minute !== null) dated.push({ point, minute });
	}
	dated.sort((a, b) =>
		a.minute === b.minute ? a.point.id - b.point.id : a.minute < b.minute ? -1 : 1,
	);
	const pointsByMinute = new Map<string, SstPoint[]>();
	for (const { point, minute } of dated) {
		const key = `${point.chart}|${minute}`;
		const bucket = pointsByMinute.get(key);
		if (bucket) bucket.push(point);
		else pointsByMinute.set(key, [point]);
	}
	const ordersByMinute = groupBy(
		[...orders.decisions.values()],
		(decision) => `${decision.chart}|${decision.minute}`,
	);
	return {
		pointsByMinute,
		orders,
		zone,
		ordersByMinute,
		closeOnly,
		pointsByChart: groupBy(dated, (entry) => entry.point.chart),
		// `rows` are time ascending, so each chart bucket is sorted by clock, hence by minute.
		rowsByChart: groupBy(rows, (row) => (row.clock === null ? null : row.chart)),
	};
}

/** What the windows already listed: a row or an sst record is listed once, in the first window that holds it. */
interface Claimed {
	readonly rows: Set<string>;
	readonly points: Set<number>;
	/** Order records already joined (or counted as unjoined) by a window. */
	readonly orders: Set<number>;
	/** Event keys (`chart|minute|aq_num|pips`) whose pips an sst-built row already carries. */
	readonly events: Set<string>;
}

/** An sst-built row of a record; the first row of an event (chart-minute, aq_num, pips) carries its pips. */
function sstRowOf(
	point: SstPoint,
	minute: string,
	window: TspWindow,
	index: LogIndex,
	claimed: Claimed,
	closeOnly: boolean,
): TspLogRow {
	claimed.points.add(point.id);
	const counted = countedPips(point);
	const key =
		counted === null ? null : `${point.chart}|${minute}|${eventKey(point, toCentis(counted))}`;
	const carries = key === null || !claimed.events.has(key);
	if (key !== null) claimed.events.add(key);
	return sstLogRow(
		point,
		minute,
		window,
		carries,
		index.pointsByMinute.get(`${window.chart}|${minute}`) ?? [],
		index.orders,
		closeOnly,
		index.zone,
	);
}

/**
 * F2 (E7): the effective ACs that close a ticket opened in this window but lie in a later minute than the window end
 * (and in no other window of the chart) are listed as close-only rows of this window: the joined pipeline rows of the
 * AC's minute, else an sst-built row. Pushes the rows to `out`; returns how many such records stayed unjoined.
 */
function closeOnlyRows(
	window: TspWindow,
	index: LogIndex,
	claimed: Claimed,
	out: TspLogRow[],
): number {
	let unjoined = 0;
	for (const decision of index.closeOnly.get(window.key) ?? []) {
		if (claimed.orders.has(decision.id)) continue;
		claimed.orders.add(decision.id);
		const minuteRows = sliceByMinute(
			index.rowsByChart.get(window.chart) ?? [],
			(row) => minuteOfRow(row) ?? '',
			decision.minute,
			decision.minute,
		);
		const targets = new Map<string, Target>();
		unjoined += joinOrders(minuteRows, [decision], targets);
		const points = index.pointsByMinute.get(`${window.chart}|${decision.minute}`) ?? [];
		const joined = minuteRows.filter(
			(row) => targets.has(row.id) && !claimed.rows.has(`${row.chart}|${row.id}`),
		);
		if (joined.length === 0) {
			const point = points.find((entry) => entry.id === decision.id);
			if (point && !claimed.points.has(point.id))
				out.push(sstRowOf(point, decision.minute, window, index, claimed, true));
			continue;
		}
		joined.forEach((row, position) => {
			claimed.rows.add(`${row.chart}|${row.id}`);
			out.push(
				pipelineLogRow(
					row,
					window,
					points,
					position === 0,
					targets.get(row.id),
					index.orders,
					true,
				),
			);
		});
	}
	return unjoined;
}

/** The listed rows of one window: its pipeline rows, then the sst-only rows of minutes without a pipeline row. */
function rowsOfWindow(
	window: TspWindow,
	index: LogIndex,
	claimed: Claimed,
): { readonly rows: TspLogRow[]; readonly unjoined: number } {
	const inRange = sliceByMinute(
		index.rowsByChart.get(window.chart) ?? [],
		(row) => minuteOfRow(row) ?? '',
		window.open,
		window.close,
	);
	const minutesWithRow = new Set(inRange.map((row) => minuteOfRow(row) ?? ''));
	const targets = new Map<string, Target>();
	let unjoined = 0;
	for (const minute of minutesWithRow) {
		const decisions = (index.ordersByMinute.get(`${window.chart}|${minute}`) ?? []).filter(
			(decision) => !claimed.orders.has(decision.id),
		);
		if (decisions.length === 0) continue;
		for (const decision of decisions) claimed.orders.add(decision.id);
		const minuteRows = inRange.filter((row) => minuteOfRow(row) === minute);
		unjoined += joinOrders(minuteRows, decisions, targets);
	}
	const out: TspLogRow[] = [];
	const carried = new Set<string>();
	for (const row of inRange) {
		const key = `${row.chart}|${row.id}`;
		if (claimed.rows.has(key)) continue;
		claimed.rows.add(key);
		const minute = minuteOfRow(row) ?? '';
		const points = index.pointsByMinute.get(`${window.chart}|${minute}`) ?? [];
		out.push(
			pipelineLogRow(
				row,
				window,
				points,
				!carried.has(minute),
				targets.get(row.id),
				index.orders,
			),
		);
		carried.add(minute);
	}
	const points = sliceByMinute(
		index.pointsByChart.get(window.chart) ?? [],
		(entry) => entry.minute,
		window.open,
		window.close,
	);
	for (const { point, minute } of points) {
		if (minutesWithRow.has(minute) || claimed.points.has(point.id)) continue;
		// Nothing hidden: a boundary record, or a record with pips, at a minute without a pipeline row is a row too.
		// An order record (AO / AC) of the window is listed whatever its pips: with no pipeline row in its minute its
		// side is `?` and it is counted as unjoined (or shows its `No order (...)` reason).
		const boundary = point.id === window.openId || point.id === window.closeId;
		const isOrder = index.orders.decisions.has(point.id);
		if (!boundary && point.pips === null && !isOrder) continue;
		if (isOrder) unjoined += 1;
		out.push(sstRowOf(point, minute, window, index, claimed, false));
	}
	unjoined += closeOnlyRows(window, index, claimed, out);
	return { rows: out, unjoined };
}

/**
 * The order decisions with the side read of every order record (F1): pass 1 has no sides, the sides are read from the
 * B rows of each record's chart-minute, and when one of them is an FSA the machine runs again with them, so an AO read
 * as FSA opens no ticket (its AC finds none) while an AC read as FSA still closes the ticket of a real AO. D66: the
 * machine runs again whenever a side is known, so every effective AC carries the side of the AO whose ticket it closes
 * (`ticketSide`): the close direction of the Broker order is taken from it, never from the AC row's own read side.
 */
function ordersWithSides(
	sst: readonly SstPoint[],
	windows: readonly TspWindow[],
	rows: readonly TspRow[],
	zone: string | null | undefined,
): BrokerOrders {
	const first = brokerOrdersOf(sst, windows, undefined, zone);
	const byMinute = groupBy(rows, (row) =>
		row.clock === null ? null : `${row.chart}|${minuteOfRow(row)}`,
	);
	const sides = new Map<number, SideRead>();
	for (const decision of first.decisions.values()) {
		const side = sideOfDecision(
			byMinute.get(`${decision.chart}|${decision.minute}`) ?? [],
			decision,
		);
		if (side !== null) sides.set(decision.id, side);
	}
	return sides.size > 0 ? brokerOrdersOf(sst, windows, sides, zone) : first;
}

/** F2: per window key, the effective ACs after the window end whose ticket was opened by an AO of that window. */
function closeOnlyOf(
	orders: BrokerOrders,
	windows: readonly TspWindow[],
): Map<string, OrderDecision[]> {
	const holds = (window: TspWindow, chart: ChartId, minute: string) =>
		window.chart === chart && window.open <= minute && minute <= window.close;
	const byWindow = new Map<string, OrderDecision[]>();
	for (const decision of orders.decisions.values()) {
		const opener =
			decision.openedBy === null ? undefined : orders.decisions.get(decision.openedBy);
		if (!decision.effective || !opener) continue;
		const window = windows.find((entry) => holds(entry, opener.chart, opener.minute));
		if (!window || decision.minute <= window.close) continue;
		if (windows.some((entry) => holds(entry, decision.chart, decision.minute))) continue;
		byWindow.set(window.key, [...(byWindow.get(window.key) ?? []), decision]);
	}
	return byWindow;
}

/** Options of `buildTspLogData`: the zone of the data (default Zone 1: nothing changes). */
export interface TspLogOptions {
	readonly zone?: string | null;
}

/** ` · Zone 2` at the end of a row ref, only for a zone that is not the default (Zone 1 refs stay as they are). */
export function zoneRefSuffix(zone: string | null | undefined): string {
	const active = nonDefaultZone(zone);
	return active === undefined ? '' : ` · ${active}`;
}

export function buildTspLogData(
	byChart: Readonly<Record<ChartId, readonly PipelineRow[]>>,
	prezone: PrezoneIndex,
	range: { readonly from: TradingDay; readonly to: TradingDay },
	sst: readonly SstPoint[],
	options: TspLogOptions = {},
): TspLogData {
	// D41: the carry rows stay hidden (the stored ownership of the TSP Log is unchanged).
	const base = buildTspData(byChart, prezone, range, { zone: options.zone });
	const all = windowsOf(sst, options.zone);
	// The order machine walks every record (the ledger and the eGVA state run across the range), then the rows are cut.
	const orders = ordersWithSides(sst, all.windows, base.rows, options.zone);
	const windows = all.windows.filter(
		(window) => window.day >= range.from && window.day <= range.to,
	);
	const index = indexOf(base.rows, sst, orders, closeOnlyOf(orders, all.windows), options.zone);
	const claimed: Claimed = {
		rows: new Set(),
		points: new Set(),
		orders: new Set(),
		events: new Set(),
	};
	const listed = windows.map((window) => rowsOfWindow(window, index, claimed));
	// A pipeline row may already carry the zone (the Single Story ref of a zone view); every row ends up with it once.
	const refSuffix = zoneRefSuffix(options.zone);
	const rows = listed
		.flatMap((entry) => entry.rows)
		.map((row) =>
			refSuffix === '' || row.ref.includes(refSuffix)
				? row
				: { ...row, ref: `${row.ref}${refSuffix}` },
		);
	const unparsedClockRows = base.rows.filter((row) => row.clock === null).length;
	return {
		rows: sortTspRows(rows, 'asc'),
		windows,
		pipelineRowCount: base.pipelineRowCount,
		transactionCount: base.rows.length,
		outsideWindows: base.rows.length - unparsedClockRows - claimed.rows.size,
		unparsedClockRows,
		anomalies: all.anomalies.filter(
			(entry) => entry.day >= range.from && entry.day <= range.to,
		),
		unjoinedOrders: listed.reduce((sum, entry) => sum + entry.unjoined, 0),
		orderAnomalies: orders.anomalies.filter(
			(entry) => entry.day >= range.from && entry.day <= range.to,
		),
	};
}
