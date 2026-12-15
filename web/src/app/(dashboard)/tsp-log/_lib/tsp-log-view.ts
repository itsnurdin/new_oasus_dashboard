import { CHART_IDS, type ChartId } from '@/config/charts';
import { storyCharParts } from '@/lib/pipeline-columns';
import type { PrezoneIndex } from '@/lib/prezone-grey';
import { labelOf, type TradingDay } from '@/lib/trading-day';
import type { PipelineRow } from '@/types/pipeline';
import {
	brokerOrderOf,
	invOf,
	NO_ORDER,
	NO_ORDER_EGVA,
	type Phase,
	type SideRead,
	sideOfType,
	storyLabelOf,
} from './inversion';
import { sliceByMinute } from './minute-slice';
import { centisText, sumCentis, toCentis } from './pips';
import {
	buildTspData,
	filterTspRows,
	flatItems,
	groupedItems,
	isFiltered,
	type SortDir,
	sortTspRows,
	type TspFilters,
	type TspGroup,
	type TspItem,
	type TspRow,
} from './tsp-view';
import {
	isEgvaTspHolder,
	minuteOfPoint,
	type SstPoint,
	type TspWindow,
	type WindowAnomaly,
	type WindowKind,
	windowsOf,
} from './tsp-windows';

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
 * The broker rule is the operator's note of 2026-12-15 (UNVERIFIED until confirmed, `inversion.ts`): only an `InV`
 * record inside an iSP window is inverted; every other row, in any window, is as read. `Broker pips` (iSP rows only)
 * is the pips with the sign flipped for the events of InV records; Total rows are per trading day AND per kind, so the
 * tSP totals are never mixed with iSP pips.
 */
export interface TspLogRow extends TspRow {
	/** `pipeline` = a transaction row of the pipeline; `sst` = built from an sst record that has no pipeline row. */
	readonly origin: 'pipeline' | 'sst';
	/** Trading day of the window, hence of the row's clock (17:00 -> 17:00). */
	readonly tradingDay: TradingDay;
	readonly windowKey: string;
	/** The window runs to the end of the trading day (no dePrio). */
	readonly windowOpenAtDayEnd: boolean;
	/** Verbatim sst statuses of the chart-minute, without `None`; empty when the minute has no status. */
	readonly statuses: readonly string[];
	/** Whole 1/100 pips shown on this row (the minute's when it carries them), null = a dash. */
	readonly pipsCentis: number | null;
	/**
	 * The pips carrier key: `chart|YYYY-MM-DD HH:MM` of a pipeline row, `sst|chart|minute|aq_num|centis` of an sst-built
	 * row (one event); null for an sst-built row without pips. The first shown row of a key carries the pips.
	 */
	readonly minuteKey: string | null;
	/** Whole 1/100 pips of the chart-minute, whichever row of the minute carries them. */
	readonly minutePipsCentis: number | null;
	/** Kind of the window the row lies in. */
	readonly windowKind: WindowKind;
	/** An `InV` record of the chart-minute joined to this row inside an iSP window: the broker order is the opposite. */
	readonly inverted: boolean;
	/** Side as read (EntryType / ExitType of the pipeline row); `?` = cannot be joined; null = no entry / exit. */
	readonly sideRead: SideRead | null;
	/** Broker order text (UNVERIFIED rule); `?` = unknown; null = no order applies (no entry / exit). */
	readonly brokerOrder: string | null;
	/** Broker pips (iSP rows only, null on a tSP row): the pips of the row with the InV events' sign flipped. */
	readonly brokerPipsCentis: number | null;
	/** Broker pips of the whole chart-minute (iSP rows only), whichever row of the minute carries them. */
	readonly minuteBrokerPipsCentis: number | null;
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
	/** `InV` records of an iSP window whose side could not be joined to any pipeline row (also a minute with no row). */
	readonly unjoinedInversions: number;
}

const CLOCK = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/;
const NONE_STATUS = 'none';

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
	readonly centis: number;
	/** At least one record of the event is an `InV` record. */
	readonly inv: boolean;
	/** At least one record of the event is an `eGVA #tSP-N` holder record: it never trades (D-50). */
	readonly egva: boolean;
}

/**
 * The single place that turns the pips of the records of a minute into events. Operator rule (2026-12-15, "Satu kali
 * per event"): records of one chart-minute that share (aq_num, pips) are one event stored as several rows, so they
 * count once; records without pips never count. An event is inverted when any of its records is an `InV` record.
 */
function minuteEvents(points: readonly SstPoint[]): MinuteEvent[] {
	const events = new Map<string, MinuteEvent>();
	for (const point of points) {
		if (point.pips === null) continue;
		const centis = toCentis(point.pips);
		const key = eventKey(point, centis);
		const inv = invOf(point.storyAction) !== null;
		const egva = isEgvaTspHolder(point.status);
		const seen = events.get(key);
		events.set(key, {
			centis,
			inv: inv || (seen?.inv ?? false),
			egva: egva || (seen?.egva ?? false),
		});
	}
	return [...events.values()];
}

/** Pips of a minute as read: one count per event; null when no record has pips. */
const minutePips = (points: readonly SstPoint[]): number | null =>
	sumCentis(minuteEvents(points).map((event) => event.centis));

/**
 * Broker pips of a minute: the same events, the sign of an InV event flipped (iSP only; `0 - x` keeps +0). An event of
 * an eGVA holder never trades (D-50), so it has no broker pips at all.
 */
const minuteBrokerPips = (points: readonly SstPoint[]): number | null =>
	sumCentis(
		minuteEvents(points)
			.filter((event) => !event.egva)
			.map((event) => (event.inv ? 0 - event.centis : event.centis)),
	);

const windowSuffix = (window: TspWindow): string =>
	` · ${window.kind} window ${window.open.slice(11)}-${window.close.slice(11)} ET${
		window.closedBy === 'day-end'
			? ' (open at day end)'
			: window.closedBy === 'tSP'
				? ' (ended by a tSP window)'
				: ''
	}`;

const INVERTED_NOTE = ' · inverted: broker order = opposite of the read side (UNVERIFIED rule)';

/** Side, broker order and inversion flag of a row (never a guess: `?` when the side cannot be joined). */
interface RowOrder {
	readonly inverted: boolean;
	readonly sideRead: SideRead | null;
	readonly brokerOrder: string | null;
}

/** An InV record joined to a pipeline row: `phase` from its AO / AC label (null = from the row), `ambiguous` = no unique row. */
interface Target {
	readonly phase: Phase | null;
	readonly ambiguous: boolean;
}

const AS_READ_NONE: RowOrder = { inverted: false, sideRead: null, brokerOrder: null };

/** The order of a row as read: its entry or its exit; both on one row (or an unknown prefix) is `?`. */
function orderAsRead(row: TspRow): RowOrder {
	if (row.entry === '' && row.exit === '') return AS_READ_NONE;
	if (row.entry !== '' && row.exit !== '')
		return { inverted: false, sideRead: '?', brokerOrder: '?' };
	const side = sideOfType(row.entry !== '' ? row.entry : row.exit);
	const phase: Phase = row.entry !== '' ? 'open' : 'close';
	return { inverted: false, sideRead: side, brokerOrder: brokerOrderOf(side, phase, false) };
}

/** The order of a row an InV record is joined to: the opposite of the read side (UNVERIFIED rule). */
function orderInverted(row: TspRow, target: Target): RowOrder {
	const phase: Phase | null =
		target.phase ??
		(row.entry !== '' && row.exit === ''
			? 'open'
			: row.exit !== '' && row.entry === ''
				? 'close'
				: null);
	const field = phase === 'open' ? row.entry : phase === 'close' ? row.exit : '';
	const side: SideRead = target.ambiguous || phase === null ? '?' : (sideOfType(field) ?? '?');
	// A shadow (FSA) is never an order, so it is never an inverted action either.
	return {
		inverted: side !== 'Shadow',
		sideRead: side,
		brokerOrder: brokerOrderOf(side, phase, true),
	};
}

/**
 * The order of a pipeline row. A row joined to an InV record is inverted; any other row is as read, except in a
 * chart-minute that holds an `eGVA #tSP-N` holder record: an eGVA holder never trades (D-50), so a real order of that
 * minute shows `No order (eGVA holder)`. The sst has no link from a record to its row, so the minute is the join
 * (UNVERIFIED, listed in D59); a `?` or a shadow stays as it is.
 */
function orderOfRow(
	row: TspRow,
	target: Target | undefined,
	points: readonly SstPoint[],
): RowOrder {
	if (target) return orderInverted(row, target);
	const order = orderAsRead(row);
	const isOrder =
		order.brokerOrder !== null && order.brokerOrder !== '?' && order.brokerOrder !== NO_ORDER;
	return isOrder && points.some((point) => isEgvaTspHolder(point.status))
		? { ...order, brokerOrder: NO_ORDER_EGVA }
		: order;
}

const labelsOf = (row: TspRow): Set<string> =>
	new Set(storyCharParts(row.source.cells.AQGTAtype ?? '').map(storyLabelOf));

/**
 * Joins the `InV` records of one chart-minute to the pipeline rows of that minute. Per record: the rows whose
 * AQGTAtype holds its label (without `InV `) and whose EntryType (AO) / ExitType (AC) is set; else the unique non-FSA
 * entry / exit of the minute that has NO story label of its own (the AO label can sit on the AQH exit row, whose
 * order row has an empty AQGTAtype, aeth 28 Sep 06:16); a row with a label of its own is another action and is never
 * taken for the InV row. Several unlabelled candidates are all ambiguous (`?`); none = unjoined (the row stays as
 * read). Returns how many records stayed unjoined.
 */
function joinInversions(
	minuteRows: readonly TspRow[],
	invs: readonly { readonly label: string; readonly phase: Phase | null }[],
	targets: Map<string, Target>,
): number {
	let unjoined = 0;
	const add = (row: TspRow, phase: Phase | null, ambiguous: boolean) => {
		const prev = targets.get(row.id);
		targets.set(
			row.id,
			prev
				? {
						phase: prev.phase === phase ? phase : null,
						ambiguous: prev.ambiguous || ambiguous || prev.phase !== phase,
					}
				: { phase, ambiguous },
		);
	};
	for (const inv of invs) {
		const fieldOf = (row: TspRow): string =>
			inv.phase === 'open'
				? row.entry
				: inv.phase === 'close'
					? row.exit
					: row.entry || row.exit;
		const labelled = minuteRows.filter(
			(row) => fieldOf(row) !== '' && labelsOf(row).has(inv.label),
		);
		if (labelled.length > 0) {
			for (const row of labelled) add(row, inv.phase, false);
			continue;
		}
		const candidates =
			inv.phase === null
				? []
				: minuteRows.filter(
						(row) =>
							fieldOf(row) !== '' &&
							sideOfType(fieldOf(row)) !== 'Shadow' &&
							labelsOf(row).size === 0,
					);
		if (candidates.length === 0) unjoined += 1;
		for (const row of candidates) add(row, inv.phase, candidates.length > 1);
	}
	return unjoined;
}

function haystackOf(base: string, statuses: readonly string[], pips: number | null): string {
	return `${base} ${statuses.join(' ')} ${pips === null ? '' : centisText(pips)}`.toLowerCase();
}

function pipelineLogRow(
	row: TspRow,
	window: TspWindow,
	points: readonly SstPoint[],
	carriesPips: boolean,
	target: Target | undefined,
): TspLogRow {
	const statuses = statusesOf(points);
	const minute = minutePips(points);
	const pips = carriesPips ? minute : null;
	const isp = window.kind === 'iSP';
	const brokerMinute = isp ? minuteBrokerPips(points) : null;
	const order = orderOfRow(row, target, points);
	return {
		...row,
		origin: 'pipeline',
		tradingDay: window.day,
		windowKey: window.key,
		windowOpenAtDayEnd: window.closedBy === 'day-end',
		statuses,
		pipsCentis: pips,
		minuteKey: `${row.chart}|${minuteOfRow(row) ?? ''}`,
		minutePipsCentis: minute,
		windowKind: window.kind,
		...order,
		brokerPipsCentis: carriesPips ? brokerMinute : null,
		minuteBrokerPipsCentis: brokerMinute,
		ref: `${row.ref}${windowSuffix(window)}${order.inverted ? INVERTED_NOTE : ''}`,
		// The search finds the minute's pips on every row of the minute (the carrier is chosen after the filter).
		haystack: haystackOf(row.haystack, statuses, minute),
	};
}

function sstLogRow(
	point: SstPoint,
	minute: string,
	window: TspWindow,
	carriesPips: boolean,
	minutePoints: readonly SstPoint[],
): TspLogRow {
	const match = CLOCK.exec(point.timestamp.trim());
	const date = match ? match[1] : '';
	const hhmm = match ? `${match[2]}:${match[3]}` : point.timestamp;
	const time = match ? `${date} ${hhmm}:${match[4] ?? '00'}` : point.timestamp;
	const action = point.storyAction ?? '';
	const statuses = statusesOf([point]);
	const event = point.pips === null ? null : toCentis(point.pips);
	const pips = carriesPips ? event : null;
	const isp = window.kind === 'iSP';
	// An InV record has no pipeline row here: its side cannot be joined, so it shows `?` and never a guess.
	const inverted = isp && invOf(point.storyAction) !== null;
	// The event is inverted when any record of it in the minute is an InV record (one count per event).
	const eventInverted =
		isp &&
		event !== null &&
		minutePoints.some(
			(other) =>
				other.pips !== null &&
				invOf(other.storyAction) !== null &&
				eventKey(other, toCentis(other.pips)) === eventKey(point, event),
		);
	// An eGVA holder event never trades (D-50): no broker pips.
	const eventEgva =
		event !== null &&
		minutePoints.some(
			(other) =>
				other.pips !== null &&
				isEgvaTspHolder(other.status) &&
				eventKey(other, toCentis(other.pips)) === eventKey(point, event),
		);
	const brokerEvent = event === null || eventEgva ? null : eventInverted ? 0 - event : event;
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
		ref: `${point.chart} · ${labelOf(window.day)} · ${date} ${hhmm} ET · sst record #${point.id}${windowSuffix(window)}${inverted ? INVERTED_NOTE : ''}`,
		// After every pipeline row of the chart; the sst id keeps two records of one minute apart.
		position: 1_000_000 + point.id,
		haystack: haystackOf(`${point.chart} ${action} sst record`, statuses, event),
		origin: 'sst',
		tradingDay: window.day,
		windowKey: window.key,
		windowOpenAtDayEnd: window.closedBy === 'day-end',
		statuses,
		pipsCentis: pips,
		// Records of one event (same chart-minute, aq_num and pips) share a key: the first shown row carries the pips.
		minuteKey: event === null ? null : `sst|${point.chart}|${minute}|${eventKey(point, event)}`,
		minutePipsCentis: event,
		windowKind: window.kind,
		inverted,
		sideRead: inverted ? '?' : null,
		brokerOrder: inverted ? '?' : null,
		brokerPipsCentis: isp && carriesPips ? brokerEvent : null,
		minuteBrokerPipsCentis: isp ? brokerEvent : null,
	};
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string | null): Map<string, T[]> {
	const map = new Map<string, T[]>();
	for (const item of items) {
		const key = keyOf(item);
		if (key === null) continue;
		const bucket = map.get(key);
		if (bucket) bucket.push(item);
		else map.set(key, [item]);
	}
	return map;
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
}

function indexOf(rows: readonly TspRow[], sst: readonly SstPoint[]): LogIndex {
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
	return {
		pointsByMinute,
		pointsByChart: groupBy(dated, (entry) => entry.point.chart),
		// `rows` are time ascending, so each chart bucket is sorted by clock, hence by minute.
		rowsByChart: groupBy(rows, (row) => (row.clock === null ? null : row.chart)),
	};
}

/** What the windows already listed: a row or an sst record is listed once, in the first window that holds it. */
interface Claimed {
	readonly rows: Set<string>;
	readonly points: Set<number>;
	/** Event keys (`chart|minute|aq_num|pips`) whose pips an sst-built row already carries. */
	readonly events: Set<string>;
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
	if (window.kind === 'iSP') {
		for (const minute of minutesWithRow) {
			const invs = (index.pointsByMinute.get(`${window.chart}|${minute}`) ?? []).flatMap(
				(point) => {
					const inv = invOf(point.storyAction);
					return inv ? [inv] : [];
				},
			);
			if (invs.length === 0) continue;
			const minuteRows = inRange.filter((row) => minuteOfRow(row) === minute);
			unjoined += joinInversions(minuteRows, invs, targets);
		}
	}
	const out: TspLogRow[] = [];
	const carried = new Set<string>();
	for (const row of inRange) {
		const key = `${row.chart}|${row.id}`;
		if (claimed.rows.has(key)) continue;
		claimed.rows.add(key);
		const minute = minuteOfRow(row) ?? '';
		const points = index.pointsByMinute.get(`${window.chart}|${minute}`) ?? [];
		out.push(pipelineLogRow(row, window, points, !carried.has(minute), targets.get(row.id)));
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
		// An InV record of an iSP window is an order of that window: with no pipeline row in its minute it is listed
		// (side `?`) and counted as unjoined, whatever its pips.
		const boundary = point.id === window.openId || point.id === window.closeId;
		const unjoinedInv = window.kind === 'iSP' && invOf(point.storyAction) !== null;
		if (!boundary && point.pips === null && !unjoinedInv) continue;
		claimed.points.add(point.id);
		if (unjoinedInv) unjoined += 1;
		const key =
			point.pips === null
				? null
				: `${point.chart}|${minute}|${eventKey(point, toCentis(point.pips))}`;
		const carries = key === null || !claimed.events.has(key);
		if (key !== null) claimed.events.add(key);
		out.push(
			sstLogRow(
				point,
				minute,
				window,
				carries,
				index.pointsByMinute.get(`${window.chart}|${minute}`) ?? [],
			),
		);
	}
	return { rows: out, unjoined };
}

export function buildTspLogData(
	byChart: Readonly<Record<ChartId, readonly PipelineRow[]>>,
	prezone: PrezoneIndex,
	range: { readonly from: TradingDay; readonly to: TradingDay },
	sst: readonly SstPoint[],
): TspLogData {
	// D41: the carry rows stay hidden (the stored ownership of the TSP Log is unchanged).
	const base = buildTspData(byChart, prezone, range);
	const all = windowsOf(sst);
	const windows = all.windows.filter(
		(window) => window.day >= range.from && window.day <= range.to,
	);
	const index = indexOf(base.rows, sst);
	const claimed: Claimed = { rows: new Set(), points: new Set(), events: new Set() };
	const listed = windows.map((window) => rowsOfWindow(window, index, claimed));
	const rows = listed.flatMap((entry) => entry.rows);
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
		unjoinedInversions: listed.reduce((sum, entry) => sum + entry.unjoined, 0),
	};
}

/** The shared TSP filters plus the window Kind filter (`all` = both kinds). */
export interface TspLogFilters extends TspFilters {
	readonly windowKind?: WindowKind | 'all';
}

/** True when any filter, including the window Kind filter, narrows the list. */
export const isLogFiltered = (filters: TspLogFilters): boolean =>
	isFiltered(filters) || (filters.windowKind ?? 'all') !== 'all';

/**
 * Filters the rows (window Kind, pair filter, type filter, search), then gives the pips of a chart-minute to the FIRST
 * row of the minute that is still shown, so the Total pips never loses the pips of a minute whose first row was
 * filtered out (type Entry shows the entry row with the minute's pips). The broker pips follow the same carrier.
 * `rows` must be time ascending, as `data.rows` is.
 */
export function applyTspFilters(rows: readonly TspLogRow[], filters: TspLogFilters): TspLogRow[] {
	const carried = new Set<string>();
	const wanted = filters.windowKind ?? 'all';
	const byKind = wanted === 'all' ? rows : rows.filter((row) => row.windowKind === wanted);
	return filterTspRows(byKind, filters).map((row) => {
		if (row.minuteKey === null) return row;
		const first = !carried.has(row.minuteKey);
		carried.add(row.minuteKey);
		const pips = first ? row.minutePipsCentis : null;
		const broker = row.windowKind === 'iSP' && first ? row.minuteBrokerPipsCentis : null;
		return pips === row.pipsCentis && broker === row.brokerPipsCentis
			? row
			: { ...row, pipsCentis: pips, brokerPipsCentis: broker };
	});
}

/** One trading day of the shown rows: what the end-of-day Total pips row says. */
export interface DayTotal {
	readonly day: TradingDay;
	/** One total per trading day AND window kind: the tSP total is never mixed with iSP pips. */
	readonly windowKind: WindowKind;
	/** "7-8 Sep". */
	readonly label: string;
	readonly windows: number;
	readonly rows: number;
	/** Sum of the Pips column of the day's shown rows, 1/100 pip; null when no shown row has pips. */
	readonly pipsCentis: number | null;
	/** Sum of the Broker pips column (iSP only, as read for non-InV events, flipped for InV events); null for a tSP total. */
	readonly brokerPipsCentis: number | null;
	/** Windows of the day that run to the end of the trading day (no dePrio). */
	readonly openAtDayEnd: number;
	/** The charts of the shown rows the sum covers, in chart order. */
	readonly charts: readonly ChartId[];
}

const KIND_ORDER: readonly WindowKind[] = ['tSP', 'iSP'];

/** One total per trading day and window kind that has at least one row, ascending by day, tSP before iSP. */
export function dayTotalsOf(rows: readonly TspLogRow[]): DayTotal[] {
	const byDay = groupBy(rows, (row) => `${row.tradingDay}|${row.windowKind}`);
	return [...byDay.entries()]
		.sort(([a], [b]) => {
			const [dayA = '', kindA = ''] = a.split('|');
			const [dayB = '', kindB = ''] = b.split('|');
			return dayA !== dayB
				? dayA < dayB
					? -1
					: 1
				: KIND_ORDER.indexOf(kindA as WindowKind) - KIND_ORDER.indexOf(kindB as WindowKind);
		})
		.map(([, members]) => {
			const first = members[0];
			const day = first?.tradingDay ?? ('' as TradingDay);
			const windowKind = first?.windowKind ?? 'tSP';
			const windows = new Map<string, boolean>();
			for (const member of members) windows.set(member.windowKey, member.windowOpenAtDayEnd);
			return {
				day,
				windowKind,
				label: labelOf(day),
				windows: windows.size,
				rows: members.length,
				pipsCentis: sumCentis(members.map((member) => member.pipsCentis)),
				brokerPipsCentis:
					windowKind === 'iSP'
						? sumCentis(members.map((member) => member.brokerPipsCentis))
						: null,
				openAtDayEnd: [...windows.values()].filter(Boolean).length,
				charts: CHART_IDS.filter((chart) =>
					members.some((member) => member.chart === chart),
				),
			};
		});
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** "1 window, 2 rows" */
export const totalCounts = (total: DayTotal): string =>
	`${plural(total.windows, 'window')}, ${plural(total.rows, 'row')}`;

/** Text of the Tag column of a Total row: `Total pips` (tSP) or `Total pips (iSP)`. */
export const totalTitle = (total: DayTotal): string =>
	total.windowKind === 'iSP' ? 'Total pips (iSP)' : 'Total pips';

/** "all six charts" or "charts: peth, fxeth": which charts a total covers. */
export const chartsText = (total: DayTotal): string =>
	total.charts.length === CHART_IDS.length
		? 'all six charts'
		: `charts: ${total.charts.join(', ')}`;

/**
 * Title and aria-label of a Total pips row; it names what the number is the sum of: the charts, the day, the shown
 * rows, and that split rows of one event count once (D58, operator 2026-12-15).
 */
export const totalRef = (total: DayTotal): string =>
	`${totalTitle(total)} · ${total.label} (${total.day}) · ${centisText(total.pipsCentis)}${
		total.windowKind === 'iSP'
			? ` as read · Broker pips ${centisText(total.brokerPipsCentis)}`
			: ''
	} · ${chartsText(total)} · sum of the Pips column of the ${plural(total.rows, 'shown row')} of ${plural(total.windows, `${total.windowKind} window`)}, after the pair filter, kind filter and search, times in ET · one count per event (same AQ number and pips in one minute)${
		total.windowKind === 'iSP'
			? ' · Broker pips = the pips with the sign of the InV events flipped (UNVERIFIED rule), never mixed with the tSP total'
			: ''
	}`;

export type TspLogItem =
	| TspItem<TspLogRow>
	| { readonly type: 'total'; readonly key: string; readonly total: DayTotal };

const totalItem = (total: DayTotal): TspLogItem => ({
	type: 'total',
	// The tSP key stays `total|<day>`; the iSP total of the day has its own key.
	key: total.windowKind === 'iSP' ? `total|${total.day}|iSP` : `total|${total.day}`,
	total,
});

/**
 * Flat list: date separators and rows as before, plus one Total pips item per trading day. Ascending, it closes the
 * day's block; descending, it is the first item of the block (the end of the day in time terms). `rows` are in `dir`.
 */
export function flatLogItems(rows: readonly TspLogRow[], dir: SortDir): TspLogItem[] {
	const totals = groupBy(dayTotalsOf(rows), (total) => total.day);
	const items: TspLogItem[] = [];
	let pending: TspLogItem[] = [];
	let currentDay: TradingDay | null = null;
	// tSP total first, then iSP, in time order; descending, the block reads the other way round.
	const closeDay = (day: TradingDay | null) => {
		const dayTotals = day === null ? [] : (totals.get(day) ?? []);
		for (const total of dir === 'asc' ? dayTotals : [...dayTotals].reverse())
			items.push(totalItem(total));
	};
	for (const item of flatItems(rows)) {
		if (item.type === 'sep') {
			pending = [item];
			continue;
		}
		if (item.type === 'row') {
			const day = item.row.tradingDay;
			if (day !== currentDay) {
				if (dir === 'asc') closeDay(currentDay);
				else closeDay(day);
				currentDay = day;
			}
			items.push(...pending);
			pending = [];
		}
		items.push(item);
	}
	if (dir === 'asc') closeDay(currentDay);
	return items;
}

/** Grouped (MC) list: the groups as before, then the same per-day totals in day order (`dir`), always visible. */
export function groupedLogItems(
	groups: readonly TspGroup<TspLogRow>[],
	collapsed: ReadonlySet<string>,
	rows: readonly TspLogRow[],
	dir: SortDir,
): TspLogItem[] {
	const totals = dayTotalsOf(rows);
	if (dir === 'desc') totals.reverse();
	return [...groupedItems(groups, collapsed), ...totals.map(totalItem)];
}

/** Pips subtotal of one MC group (its listed tSP rows; the iSP rows have their own figures). */
export const groupPipsCentis = (group: TspGroup<TspLogRow>): number | null =>
	sumCentis(group.rows.filter((row) => row.windowKind === 'tSP').map((row) => row.pipsCentis));

/** iSP subtotal of one MC group: pips as read and broker pips; null when the group holds no iSP row with pips. */
export function groupIspPips(group: TspGroup<TspLogRow>): {
	readonly rows: number;
	readonly pipsCentis: number | null;
	readonly brokerPipsCentis: number | null;
} | null {
	const isp = group.rows.filter((row) => row.windowKind === 'iSP');
	if (isp.length === 0) return null;
	return {
		rows: isp.length,
		pipsCentis: sumCentis(isp.map((row) => row.pipsCentis)),
		brokerPipsCentis: sumCentis(isp.map((row) => row.brokerPipsCentis)),
	};
}

export interface TspLogKpis {
	readonly filtered: boolean;
	/** Rows after the filters, and before them. */
	readonly shown: number;
	readonly total: number;
	/** Distinct tSP windows among the shown rows, and how many of them run to the end of the trading day. */
	readonly windows: number;
	readonly openAtDayEnd: number;
	/** The same for the iSP windows. */
	readonly ispWindows: number;
	/** The range holds at least one iSP window (shown or not): the texts then name both kinds. */
	readonly hasIspWindows: boolean;
	readonly ispOpenAtDayEnd: number;
	/** Sum of the Pips column of the shown tSP rows, 1/100 pip; null when none has pips (iSP pips are never added). */
	readonly totalPipsCentis: number | null;
	/** Sum of the Pips column of the shown iSP rows (as read) and of their Broker pips; null when none has pips. */
	readonly ispPipsCentis: number | null;
	readonly brokerPipsCentis: number | null;
	/** Shown rows an InV record is joined to (broker order = opposite of the read side). */
	readonly invertedActions: number;
	/** Records that opened no window because a window of the other kind was open; InV records with no joined row. */
	readonly overlapAnomalies: number;
	readonly unjoinedInversions: number;
	/** Trading days that have a Total pips row. */
	readonly days: number;
	/** Transactions of the range, and how many lie outside every tSP window (not listed). */
	readonly transactionCount: number;
	readonly outsideWindows: number;
	/** Transactions whose clock does not parse (in no window, not counted as outside). */
	readonly unparsedClockRows: number;
	readonly last: { readonly time: string; readonly chart: ChartId; readonly ref: string } | null;
}

export function tspLogKpis(
	data: TspLogData,
	shown: readonly TspLogRow[],
	filtered: boolean,
): TspLogKpis {
	const windows = new Map<string, boolean>();
	const ispWindows = new Map<string, boolean>();
	let last: TspLogRow | null = null;
	for (const row of shown) {
		(row.windowKind === 'iSP' ? ispWindows : windows).set(
			row.windowKey,
			row.windowOpenAtDayEnd,
		);
		if (row.clock !== null && (last === null || last.clock === null || row.clock >= last.clock))
			last = row;
	}
	return {
		filtered,
		shown: shown.length,
		total: data.rows.length,
		windows: windows.size,
		openAtDayEnd: [...windows.values()].filter(Boolean).length,
		ispWindows: ispWindows.size,
		hasIspWindows: data.windows.some((window) => window.kind === 'iSP'),
		ispOpenAtDayEnd: [...ispWindows.values()].filter(Boolean).length,
		totalPipsCentis: sumCentis(
			shown.filter((row) => row.windowKind === 'tSP').map((row) => row.pipsCentis),
		),
		ispPipsCentis: sumCentis(
			shown.filter((row) => row.windowKind === 'iSP').map((row) => row.pipsCentis),
		),
		brokerPipsCentis: sumCentis(shown.map((row) => row.brokerPipsCentis)),
		invertedActions: shown.filter((row) => row.inverted).length,
		overlapAnomalies: data.anomalies.length,
		unjoinedInversions: data.unjoinedInversions,
		days: new Set(shown.map((row) => row.tradingDay)).size,
		transactionCount: data.transactionCount,
		outsideWindows: data.outsideWindows,
		unparsedClockRows: data.unparsedClockRows,
		last: last ? { time: last.hhmm, chart: last.chart, ref: last.ref } : null,
	};
}
