import { describe, expect, it } from 'vitest';
import { toTspLogCsv } from '@/app/(dashboard)/tsp-log/_lib/csv';
import { etFillText, mt5Number, mt5Ticket } from '@/app/(dashboard)/tsp-log/_lib/mt5-format';
import {
	DASH_CELL,
	isFixtureOrder,
	joinMt5Orders,
	MT5_BROKER_CLOSE,
	MT5_BROKER_CLOSE_COMMENT,
	MT5_NO_ORDER,
	MT5_OUT_OF_SCOPE,
	MT5_SEE_FIRST,
	MT5_TERMINAL_CLOSE,
	MT5_TRUNCATED,
	type Mt5Source,
	mt5StatusTitle,
	mt5Text,
	readySource,
} from '@/app/(dashboard)/tsp-log/_lib/mt5-orders';
import {
	applyTspFilters,
	buildTspLogData,
	flatLogItems,
	groupedLogItems,
	groupTspRows,
	sortTspRows,
	type TspLogRow,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import type { SstPoint } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import type { ChartId } from '@/config/charts';
import {
	MT5_TIME_NOTE,
	pipelineColumnsOf,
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
	TSP_LOG_MT5_TYPE_KEY,
	TSP_LOG_MT5_VOLUME_KEY,
} from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { tradeOrderWireSchema } from '@/schemas/trade';
import { tradeOrdersWindow } from '@/services/trade/get-trade-orders';
import { toTradeOrder } from '@/services/trade/mappers';
import type { PipelineRow } from '@/types/pipeline';
import type { TradeOrder } from '@/types/trade';

const EMPTY = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] } as Record<
	ChartId,
	PipelineRow[]
>;

let nextId = 9000;
function sst(
	chart: ChartId,
	clock: string,
	status: string | null,
	storyAction: string | null = 'story',
): SstPoint {
	return {
		id: nextId++,
		chart,
		timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
		status,
		pips: null,
		aqNum: null,
		storyAction,
	};
}

const rowOf = (chart: ChartId, index: number, cells: Record<string, string>): PipelineRow => ({
	id: `${chart}#${index}`,
	cells: { MC_id: 'm1', MR: '1', ...cells },
});

/** A real-shaped ledger row (the smoke order: ETHUSD 0.01 buy 1477.08 -> 1473.98, winter label). */
function wire(over: Record<string, unknown> = {}) {
	return tradeOrderWireSchema.parse({
		chart: 'aeth',
		trading_day: '2026-12-17',
		minute_et: '2026-12-17 10:08',
		close_minute_et: '2026-12-17 10:12',
		position_key: 'FrA1-nMR',
		open_idem_key: 'a'.repeat(64),
		close_idem_key: 'b'.repeat(64),
		mode: 'demo',
		inverted: false,
		logged_side: 'buy',
		status: 'filled',
		close_status: 'filled',
		reason: '',
		close_reason: '',
		state: 'closed',
		close_source: 'ledger',
		close_attempts: 1,
		symbol: 'ETHUSD',
		ticket: 1001,
		time_label: '2026.12.17 17:08:08',
		time_utc: '2026-12-17T15:08:08+00:00',
		time_et: '2026-12-17T10:08:08-05:00',
		type: 'buy',
		volume: 0.01,
		price_open: 1477.08,
		sl: 0,
		tp: 0,
		price_close_or_current: 1473.98,
		swap: 0,
		commission: -0.06,
		profit: -0.31,
		fee: 0,
		comment: 'ot:aaaaaaaaaaaa:o',
		close_type: 'sell',
		close_comment: 'ot:bbbbbbbbbbbb:c',
		close_time_label: '2026.12.17 17:12:30',
		close_time_utc: '2026-12-17T15:12:30+00:00',
		close_time_et: '2026-12-17T10:12:30-05:00',
		deal_ticket_open: 5001,
		deal_ticket_close: 5002,
		updated_at_et: '2026-12-17T10:12:31-05:00',
		lot_unit: 1,
		margin: 25.31,
		equity: 4963.5,
		margin_pct_equity: 0.51,
		equity_close: 4962.88,
		account_margin_open: 25.31,
		...over,
	});
}
const order = (over: Record<string, unknown> = {}): TradeOrder => toTradeOrder(wire(over));
const ready = (...orders: TradeOrder[]): Mt5Source => ({ state: 'ready', orders });

/** aeth tSP window 10:00-10:30 holding an effective FrA1-nMR AO (10:08) and AC (10:12), and a plain row at 10:20. */
function logData() {
	const rows = [
		rowOf('aeth', 0, {
			time: '2026-12-17 10:08:00',
			EntryType: 'BA(o)',
			AQGTAtype: 'FrA1-nMR AO',
			action: 'a',
		}),
		rowOf('aeth', 1, {
			time: '2026-12-17 10:12:00',
			ExitType: 'SA(o)',
			AQGTAtype: 'FrA1-nMR AC',
			action: 'a',
		}),
		rowOf('aeth', 2, { time: '2026-12-17 10:20:00', EntryType: 'BA(c)', action: 'a' }),
	];
	const points = [
		sst('aeth', '2026-12-17 10:00', '#tSP-1'),
		sst('aeth', '2026-12-17 10:08', null, 'FrA1-nMR AO'),
		sst('aeth', '2026-12-17 10:12', null, 'FrA1-nMR AC'),
		sst('aeth', '2026-12-17 10:30', '#dePrio'),
	];
	return buildTspLogData(
		{ ...EMPTY, aeth: rows },
		createPrezoneIndex([]),
		{ from: '2026-12-17', to: '2026-12-17' },
		points,
	);
}
const byTime = (rows: readonly TspLogRow[], hhmm: string): TspLogRow => {
	const row = rows.find((entry) => entry.hhmm === hhmm);
	if (!row) throw new Error(`no row ${hhmm}`);
	return row;
};

describe('format of the MT5 columns', () => {
	it('keeps 2 to 8 decimals, 0 as 0 and a dash for null (never 0)', () => {
		expect(mt5Number(1477.08)).toBe('1477.08');
		expect(mt5Number(0.01)).toBe('0.01');
		expect(mt5Number(-0.06)).toBe('-0.06');
		expect(mt5Number(104188)).toBe('104188.00');
		expect(mt5Number(104210.5)).toBe('104210.50');
		expect(mt5Number(0.12345678)).toBe('0.12345678');
		expect(mt5Number(0)).toBe('0');
		expect(mt5Number(-0)).toBe('0');
		expect(mt5Number(null)).toBe('—');
		expect(mt5Ticket(1001)).toBe('1001');
		expect(mt5Ticket(null)).toBe('—');
	});

	it('shows the API ET time (winter -05:00 and summer -04:00), never the broker label, and nothing when it is not converted', () => {
		// Winter: label 17:08:08 (UTC+2) = 15:08:08 UTC = 10:08:08 ET.
		expect(etFillText('2026-12-17T10:08:08-05:00')).toBe('2026-12-17 10:08:08 ET');
		// Summer: label 17:08:08 (UTC+3) = 14:08:08 UTC = 10:08:08 ET (EDT, -04:00).
		expect(etFillText('2026-07-15T10:08:08-04:00')).toBe('2026-07-15 10:08:08 ET');
		expect(etFillText(null)).toBeNull();
		expect(etFillText('2026.07.15 17:08:08')).toBeNull();
	});

	it('renders the winter and the summer label verbatim in MT5 time (server) beside the ET time', () => {
		const winter = order();
		const summer = order({
			trading_day: '2026-07-15',
			minute_et: '2026-07-15 10:08',
			close_minute_et: '2026-07-15 10:12',
			time_label: '2026.07.15 17:08:08',
			time_utc: '2026-07-15T14:08:08+00:00',
			time_et: '2026-07-15T10:08:08-04:00',
		});
		const cell = (value: TradeOrder) =>
			joinMt5Orders(
				[{ id: 'r', chart: 'aeth', orderLink: link(value) }],
				ready(value),
			).cellOf('r');
		const link = (value: TradeOrder) => ({
			chart: 'aeth' as const,
			minute: value.minuteEt ?? '',
			key: 'FrA1-nMR',
			phase: 'open' as const,
		});
		expect(mt5Text(cell(winter), TSP_LOG_MT5_SERVER_TIME_KEY)).toBe('2026.12.17 17:08:08');
		expect(mt5Text(cell(winter), TSP_LOG_MT5_FILL_ET_KEY)).toBe('2026-12-17 10:08:08 ET');
		expect(mt5Text(cell(summer), TSP_LOG_MT5_SERVER_TIME_KEY)).toBe('2026.07.15 17:08:08');
		expect(mt5Text(cell(summer), TSP_LOG_MT5_FILL_ET_KEY)).toBe('2026-07-15 10:08:08 ET');
		// The CSV keeps the ISO ET time with its offset and the label verbatim.
		expect(mt5Text(cell(summer), TSP_LOG_MT5_FILL_ET_KEY, 'csv')).toBe(
			'2026-07-15T10:08:08-04:00',
		);
		expect(MT5_TIME_NOTE).toContain('Europe/Athens');
		expect(MT5_TIME_NOTE).toContain('Not UTC');
	});
});

describe('the TSP Log row carries the effective order it is joined to', () => {
	const data = logData();
	it('links the AO and AC rows (chart, minute, key, phase) and nothing else', () => {
		expect(byTime(data.rows, '10:08').orderLink).toEqual({
			chart: 'aeth',
			minute: '2026-12-17 10:08',
			key: 'FrA1-nMR',
			phase: 'open',
		});
		expect(byTime(data.rows, '10:12').orderLink).toEqual({
			chart: 'aeth',
			minute: '2026-12-17 10:12',
			key: 'FrA1-nMR',
			phase: 'close',
		});
		expect(byTime(data.rows, '10:20').orderLink ?? null).toBeNull();
	});
});

describe('Zone 2 orders (D72)', () => {
	const data = logData();
	const ao = byTime(data.rows, '10:08');
	const ac = byTime(data.rows, '10:12');
	const one = order({ ticket: 1001, zone: 'Zone 1' });
	// Same chart, minute and FrA number in the other zone (the two zones overlap 01:00-06:59 and 23:00-00:59 ET).
	const two = order({ ticket: 2002, zone: 'Zone 2' });

	it('a Zone 2 order joins the Zone 2 rows by chart, minute and FrA number, exactly like Zone 1', () => {
		const join = joinMt5Orders(data.rows, readySource([two], false, 'Zone 2'));
		const open = join.cellOf(ao.id);
		expect(open.kind).toBe('filled');
		expect(open.order?.ticket).toBe(2002);
		expect(open.order?.zone).toBe('Zone 2');
		expect(mt5Text(open, TSP_LOG_MT5_TICKET_KEY)).toBe('2002');
		expect(join.cellOf(ac.id).kind).toBe('filled');
		expect(join.unmatched).toEqual([]);
	});

	it('the Zone 1 page never shows or lists a Zone 2 order, and the reverse', () => {
		const answer = [one, two];
		const zoneOne = joinMt5Orders(data.rows, readySource(answer, false));
		expect(zoneOne.cellOf(ao.id).order?.ticket).toBe(1001);
		expect(zoneOne.unmatched).toEqual([]);
		const zoneTwo = joinMt5Orders(data.rows, readySource(answer, false, 'Zone 2'));
		expect(zoneTwo.cellOf(ao.id).order?.ticket).toBe(2002);
		expect(zoneTwo.unmatched).toEqual([]);
		// A Zone 2 order alone leaves the Zone 1 rows with no order (never borrowed).
		const alone = joinMt5Orders(data.rows, readySource([two], false));
		expect(alone.cellOf(ao.id).kind).toBe('none');
		expect(alone.unmatched).toEqual([]);
		const reverse = joinMt5Orders(data.rows, readySource([one], false, 'Zone 2'));
		expect(reverse.cellOf(ao.id).kind).toBe('none');
	});

	it('takes the truncation facts from the orders of the zone only', () => {
		const late = order({ minute_et: '2026-12-17 23:59', zone: 'Zone 2' });
		const source = readySource([one, late], true, 'Zone 1');
		expect(source).toMatchObject({
			state: 'ready',
			orders: [one],
			lastMinute: '2026-12-17 10:08',
		});
	});

	it('a row served without the zone key is a Zone 1 order', () => {
		const { zone: _zone, ...legacy } = wire();
		expect(toTradeOrder(tradeOrderWireSchema.parse(legacy)).zone).toBe('Zone 1');
	});

	it('says in the tooltip that an unknown zone is not in the zone table', () => {
		const text = mt5StatusTitle({
			kind: 'not-traded',
			status: 'Not traded in Zone 9',
			phase: null,
			order: null,
			extra: 0,
			group: null,
		});
		expect(text).toContain('not in the zone table');
		expect(text).toContain('Zone 9');
	});
});

describe('joinMt5Orders', () => {
	const data = logData();
	const ao = byTime(data.rows, '10:08');
	const ac = byTime(data.rows, '10:12');
	const plain = byTime(data.rows, '10:20');

	it('shows the entry on the AO row and the exit and totals on the AC row (no double counting)', () => {
		const join = joinMt5Orders(data.rows, ready(order()));
		const open = join.cellOf(ao.id);
		expect(open.kind).toBe('filled');
		expect(mt5Text(open, TSP_LOG_MT5_STATUS_KEY)).toBe('Filled');
		expect(mt5Text(open, TSP_LOG_MT5_TICKET_KEY)).toBe('1001');
		expect(mt5Text(open, TSP_LOG_MT5_TYPE_KEY)).toBe('buy');
		expect(mt5Text(open, TSP_LOG_MT5_VOLUME_KEY)).toBe('0.01');
		expect(mt5Text(open, TSP_LOG_MT5_PRICE_OPEN_KEY)).toBe('1477.08');
		expect(mt5Text(open, TSP_LOG_MT5_SL_KEY)).toBe('0');
		expect(mt5Text(open, TSP_LOG_MT5_COMMENT_KEY)).toBe('ot:aaaaaaaaaaaa:o');
		for (const key of [
			TSP_LOG_MT5_PRICE_CLOSE_KEY,
			TSP_LOG_MT5_COMMISSION_KEY,
			TSP_LOG_MT5_PROFIT_KEY,
		])
			expect(mt5Text(open, key)).toBe('—');

		const close = join.cellOf(ac.id);
		expect(close.kind).toBe('filled');
		expect(mt5Text(close, TSP_LOG_MT5_TYPE_KEY)).toBe('sell');
		expect(mt5Text(close, TSP_LOG_MT5_PRICE_CLOSE_KEY)).toBe('1473.98');
		expect(mt5Text(close, TSP_LOG_MT5_COMMISSION_KEY)).toBe('-0.06');
		expect(mt5Text(close, TSP_LOG_MT5_PROFIT_KEY)).toBe('-0.31');
		expect(mt5Text(close, TSP_LOG_MT5_FILL_ET_KEY)).toBe('2026-12-17 10:12:30 ET');
		expect(mt5Text(close, TSP_LOG_MT5_COMMENT_KEY)).toBe('ot:bbbbbbbbbbbb:c');
		expect(mt5Text(close, TSP_LOG_MT5_PRICE_OPEN_KEY)).toBe('—');
		expect(join.unmatched).toEqual([]);
	});

	it('a row that is no order has the dash cell, whatever the ledger holds', () => {
		const join = joinMt5Orders(data.rows, ready(order()));
		expect(join.cellOf(plain.id)).toBe(DASH_CELL);
		expect(mt5Text(join.cellOf(plain.id), TSP_LOG_MT5_STATUS_KEY)).toBe('—');
	});

	it('an effective record with no ledger row says No MT5 order (empty ledger, nothing hidden)', () => {
		const join = joinMt5Orders(data.rows, ready());
		for (const row of [ao, ac]) {
			expect(join.cellOf(row.id).kind).toBe('none');
			expect(mt5Text(join.cellOf(row.id), TSP_LOG_MT5_STATUS_KEY)).toBe(MT5_NO_ORDER);
			expect(mt5Text(join.cellOf(row.id), TSP_LOG_MT5_TICKET_KEY)).toBe('—');
		}
	});

	it('a never-filled open shows Not filled with its status and reason and no MT5 values', () => {
		const join = joinMt5Orders(
			data.rows,
			ready(
				order({
					status: 'rejected_guard',
					reason: 'kill_switch',
					state: 'not_filled',
					close_minute_et: null,
					close_idem_key: null,
					close_status: null,
					close_reason: null,
					ticket: null,
					time_label: null,
					time_utc: null,
					time_et: null,
					volume: null,
					price_open: null,
					swap: null,
					commission: null,
					profit: null,
					price_close_or_current: null,
				}),
			),
		);
		const open = join.cellOf(ao.id);
		expect(open.kind).toBe('not_filled');
		expect(mt5Text(open, TSP_LOG_MT5_STATUS_KEY)).toBe(
			'Not filled: rejected_guard (kill_switch)',
		);
		expect(mt5Text(open, TSP_LOG_MT5_VOLUME_KEY)).toBe('—');
		expect(mt5Text(open, TSP_LOG_MT5_PRICE_OPEN_KEY)).toBe('—');
		// The close row finds no close key: No MT5 order.
		expect(join.cellOf(ac.id).kind).toBe('none');
	});

	it('an open position shows Open on the AO row and the close retry on the AC row; totals stay dashes', () => {
		const join = joinMt5Orders(
			data.rows,
			ready(
				order({
					state: 'open',
					close_source: null,
					close_status: 'retry',
					close_reason: 'no_tick',
					close_type: null,
					close_comment: null,
					deal_ticket_close: null,
					price_close_or_current: null,
					swap: null,
					profit: null,
					close_time_label: null,
					close_time_utc: null,
					close_time_et: null,
				}),
			),
		);
		expect(mt5Text(join.cellOf(ao.id), TSP_LOG_MT5_STATUS_KEY)).toBe('Open');
		expect(mt5Text(join.cellOf(ac.id), TSP_LOG_MT5_STATUS_KEY)).toBe(
			'Close pending: retry (no_tick)',
		);
		expect(join.cellOf(ac.id).kind).toBe('close_pending');
		expect(mt5Text(join.cellOf(ac.id), TSP_LOG_MT5_PROFIT_KEY)).toBe('—');
		// A close intent that never reached the broker has no side or comment: dashes, the status and reason above.
		expect(mt5Text(join.cellOf(ac.id), TSP_LOG_MT5_TYPE_KEY)).toBe('—');
		expect(mt5Text(join.cellOf(ac.id), TSP_LOG_MT5_COMMENT_KEY)).toBe('—');
		// The entry deal's commission is already known (a position total), not 0.
		expect(mt5Text(join.cellOf(ac.id), TSP_LOG_MT5_COMMISSION_KEY)).toBe('-0.06');
	});

	it('a final close failure stays Close not filled and counts the close attempts', () => {
		const join = joinMt5Orders(
			data.rows,
			ready(
				order({
					state: 'open',
					close_source: null,
					close_attempts: 2,
					close_status: 'failed',
					close_reason: 'order_check',
					close_type: null,
					close_comment: null,
					price_close_or_current: null,
					swap: null,
					profit: null,
					fee: null,
				}),
			),
		);
		expect(join.cellOf(ac.id).kind).toBe('not_filled');
		expect(mt5Text(join.cellOf(ac.id), TSP_LOG_MT5_STATUS_KEY)).toBe(
			'Close not filled: failed (order_check) · 2 close attempts',
		);
		const filled = joinMt5Orders(data.rows, ready(order({ close_attempts: 3 })));
		expect(mt5Text(filled.cellOf(ac.id), TSP_LOG_MT5_STATUS_KEY)).toBe(
			'Filled · 3 close attempts',
		);
		// One attempt says nothing extra.
		const single = joinMt5Orders(data.rows, ready(order()));
		expect(mt5Text(single.cellOf(ac.id), TSP_LOG_MT5_STATUS_KEY)).toBe('Filled');
	});

	it('an unknown order says the ledger does not know the broker outcome, with its status', () => {
		const unknown = order({
			state: 'unknown',
			close_source: null,
			close_attempts: 0,
			status: 'unresolved',
			close_minute_et: null,
			close_idem_key: null,
			close_status: null,
			close_reason: null,
			swap: null,
			commission: null,
			profit: null,
			fee: null,
			price_close_or_current: null,
		});
		const join = joinMt5Orders(data.rows, ready(unknown));
		const open = join.cellOf(ao.id);
		expect(open.kind).toBe('unknown');
		expect(mt5Text(open, TSP_LOG_MT5_STATUS_KEY)).toBe(
			'Broker outcome not known to the ledger (unresolved)',
		);
		expect(mt5StatusTitle(open)).toContain('does not know');
	});

	it('a position closed in the terminal (no close intent) shows its exit on the AC row, flagged as not by the executor', () => {
		const terminal = order({
			close_source: 'terminal',
			close_attempts: 0,
			close_minute_et: null,
			close_idem_key: null,
			close_status: null,
			close_reason: null,
			close_type: null,
			close_comment: null,
		});
		const join = joinMt5Orders(data.rows, ready(terminal));
		const close = join.cellOf(ac.id);
		expect(close.kind).toBe('terminal');
		expect(mt5Text(close, TSP_LOG_MT5_STATUS_KEY)).toBe(MT5_TERMINAL_CLOSE);
		expect(mt5Text(close, TSP_LOG_MT5_PROFIT_KEY)).toBe('-0.31');
		expect(mt5Text(close, TSP_LOG_MT5_FILL_ET_KEY)).toBe('2026-12-17 10:12:30 ET');
		expect(mt5Text(join.cellOf(ao.id), TSP_LOG_MT5_STATUS_KEY)).toBe('Filled');
		expect(join.unmatched).toEqual([]);
		// Another trading day (open day and close day) with the same key never takes it.
		const otherDay = {
			...terminal,
			tradingDay: '2026-12-16',
			closeTimeEt: '2026-12-16T10:12:30-05:00',
		};
		expect(joinMt5Orders(data.rows, ready(otherDay)).cellOf(ac.id).kind).toBe('none');
	});

	it('null commission, profit and swap render a dash, never 0; a not filled open shows no MT5 value', () => {
		const open = order({
			state: 'open',
			close_source: null,
			close_status: 'retry',
			commission: null,
			swap: null,
			profit: null,
			fee: null,
			price_close_or_current: null,
		});
		const cell = joinMt5Orders(data.rows, ready(open)).cellOf(ac.id);
		for (const key of [
			TSP_LOG_MT5_COMMISSION_KEY,
			TSP_LOG_MT5_PROFIT_KEY,
			TSP_LOG_MT5_SWAP_KEY,
		]) {
			expect(mt5Text(cell, key)).toBe('—');
			expect(mt5Text(cell, key, 'csv')).toBe('');
		}
		const never = order({
			state: 'not_filled',
			close_source: null,
			close_attempts: 0,
			status: 'rejected_guard',
			reason: 'kill_switch',
			close_minute_et: null,
			close_idem_key: null,
			close_status: null,
			close_reason: null,
			symbol: null,
			type: null,
			comment: null,
			ticket: null,
			time_label: null,
			time_utc: null,
			time_et: null,
			volume: null,
			price_open: null,
			sl: null,
			tp: null,
			price_close_or_current: null,
			swap: null,
			commission: null,
			profit: null,
			fee: null,
		});
		const notFilled = joinMt5Orders(data.rows, ready(never)).cellOf(ao.id);
		for (const key of [
			TSP_LOG_MT5_SYMBOL_KEY,
			TSP_LOG_MT5_TYPE_KEY,
			TSP_LOG_MT5_COMMENT_KEY,
			TSP_LOG_MT5_VOLUME_KEY,
			TSP_LOG_MT5_PRICE_OPEN_KEY,
		])
			expect(mt5Text(notFilled, key)).toBe('—');
	});

	it('an orphan close matches the AC row of its minute and key; a stray ledger row is unmatched', () => {
		const orphan = order({
			state: 'orphan_close',
			minute_et: null,
			open_idem_key: null,
			status: null,
			reason: null,
			close_status: 'unresolved',
			close_reason: 'ticket_unknown',
			ticket: null,
		});
		const stray = order({
			minute_et: '2026-12-17 14:00',
			close_minute_et: null,
			position_key: 'FrA4-cMR',
		});
		const join = joinMt5Orders(data.rows, ready(orphan, stray));
		expect(mt5Text(join.cellOf(ac.id), TSP_LOG_MT5_STATUS_KEY)).toBe(
			'Orphan close: unresolved (ticket_unknown)',
		);
		expect(join.cellOf(ao.id).kind).toBe('none');
		expect(join.unmatched).toEqual([stray]);
	});

	it('two ledger rows on one key: the filled one first, +1 on the cell, the other listed as unmatched', () => {
		const failed = order({
			state: 'not_filled',
			status: 'failed',
			reason: 'no_connection',
			open_idem_key: 'c'.repeat(64),
		});
		const filled = order();
		const join = joinMt5Orders(data.rows, ready(failed, filled));
		const open = join.cellOf(ao.id);
		expect(open.order).toBe(filled);
		expect(open.extra).toBe(1);
		expect(mt5Text(open, TSP_LOG_MT5_STATUS_KEY)).toBe('Filled +1');
		expect(join.unmatched).toEqual([failed]);
	});

	it('a watch-fixture order (key FrA9 + 4 digits) is split off as a test order, not as unmatched', () => {
		const fixture = order({
			chart: 'fxeth',
			position_key: 'FrA90539',
			minute_et: '2026-12-17 08:59',
			close_minute_et: '2026-12-17 09:00',
		});
		const stray = order({
			minute_et: '2026-12-17 14:00',
			close_minute_et: null,
			position_key: 'FrA4-cMR',
		});
		const join = joinMt5Orders(data.rows, ready(fixture, stray));
		expect(join.fixtures).toEqual([fixture]);
		expect(join.unmatched).toEqual([stray]);
		// the carried join (after a filter or sort) keeps both lists
		const carried = join.carry(data.rows);
		expect(carried.fixtures).toEqual([fixture]);
		expect(carried.unmatched).toEqual([stray]);
	});

	it('a fixture-key order of another mode is not a test order: it stays in the warning with its mode', () => {
		const dry = order({ position_key: 'FrA90539', mode: 'dry' });
		expect(isFixtureOrder(dry)).toBe(false);
		const join = joinMt5Orders(data.rows, ready(dry));
		expect(join.fixtures).toEqual([]);
		expect(join.unmatched).toEqual([dry]);
	});

	it('an order that a TSP Log row claims stays in its cell and in neither list', () => {
		const claimed = order();
		const join = joinMt5Orders(data.rows, ready(claimed));
		expect(join.cellOf(ao.id).order).toBe(claimed);
		expect(join.fixtures).toEqual([]);
		expect(join.unmatched).toEqual([]);
	});

	it('only the exact fixture key is a test order: an engine key with a suffix or another digit count is not', () => {
		const keyed = (key: string | null) => order({ position_key: key });
		expect(isFixtureOrder(keyed('FrA90539'))).toBe(true);
		expect(isFixtureOrder(keyed('FrA90000'))).toBe(true);
		for (const key of [
			'FrA9-cMR',
			'FrA90539-nMR',
			'FrA9053',
			'FrA905390',
			'FrA80539',
			'fra90539',
			'XFrA90539',
			null,
		])
			expect(isFixtureOrder(keyed(key))).toBe(false);
	});

	it('a connector smoke order is a test order too: out of both lists, a lookalike key is not', () => {
		const keyed = (key: string | null) => order({ position_key: key });
		expect(isFixtureOrder(keyed('smoke-20261218T073428-buy-close'))).toBe(true);
		expect(isFixtureOrder(keyed('smoke-20261218T073428-inverted-open'))).toBe(true);
		expect(isFixtureOrder(keyed('smoke-20261218T073428-sell-close'))).toBe(true);
		for (const key of [
			'smoke-',
			'smoke-2026-buy-close',
			'XSMOKE-20261218T073428-buy',
			'FrA1-cMR',
		])
			expect(isFixtureOrder(keyed(key))).toBe(false);
		const smokeOrder = order({ position_key: 'smoke-20261218T073428-buy-close' });
		const join = joinMt5Orders(data.rows, ready(smokeOrder));
		expect(join.fixtures).toEqual([smokeOrder]);
		expect(join.unmatched).toEqual([]);
	});

	it('a fixture order outside the range of the user stays out of both lists', () => {
		const fixture = order({
			position_key: 'FrA90539',
			trading_day: '2026-12-10',
			minute_et: '2026-12-10 08:59',
			close_minute_et: '2026-12-10 09:00',
		});
		const join = joinMt5Orders(data.rows, ready(fixture), {
			start: '2026-12-20',
			end: '2026-12-20',
		});
		expect(join.fixtures).toEqual([]);
		expect(join.unmatched).toEqual([]);
	});

	it('a record of a chart id the executor does not trade says Not in demo scope', () => {
		const stray = 'zzz' as unknown as ChartId;
		const join = joinMt5Orders(
			[
				{
					id: 'zzz#1',
					chart: stray,
					orderLink: {
						chart: stray,
						minute: '2026-12-17 10:08',
						key: 'FrA1-nMR',
						phase: 'open',
					},
				},
			],
			ready(),
		);
		expect(mt5Text(join.cellOf('zzz#1'), TSP_LOG_MT5_STATUS_KEY)).toBe(MT5_OUT_OF_SCOPE);
	});

	it.each([
		['peth', 'ETHUSD'],
		['pbtc', 'BTCUSD'],
		['fxeth', 'ETHUSD'],
		['fxbtc', 'BTCUSD'],
		['aeth', 'ETHUSD'],
		['abtc', 'BTCUSD'],
	] as const)(
		'the chart %s joins its demo order (executed at amarkets as %s)',
		(chart, symbol) => {
			const filled = order({ chart, symbol });
			const join = joinMt5Orders(
				[
					{
						id: `${chart}#1`,
						chart,
						orderLink: {
							chart,
							minute: '2026-12-17 10:08',
							key: 'FrA1-nMR',
							phase: 'open',
						},
					},
				],
				ready(filled),
			);
			const cellOfRow = join.cellOf(`${chart}#1`);
			expect(cellOfRow.order).toBe(filled);
			expect(mt5Text(cellOfRow, TSP_LOG_MT5_STATUS_KEY)).not.toBe(MT5_OUT_OF_SCOPE);
			expect(join.unmatched).toEqual([]);
		},
	);

	it('shows ... while loading and Unavailable when the query failed; the unmatched list stays empty', () => {
		const pending = joinMt5Orders(data.rows, { state: 'pending' });
		expect(mt5Text(pending.cellOf(ao.id), TSP_LOG_MT5_STATUS_KEY)).toBe('...');
		expect(mt5Text(pending.cellOf(plain.id), TSP_LOG_MT5_STATUS_KEY)).toBe('—');
		const failed = joinMt5Orders(data.rows, { state: 'unavailable' });
		expect(mt5Text(failed.cellOf(ao.id), TSP_LOG_MT5_STATUS_KEY)).toBe('Unavailable');
		expect(failed.unmatched).toEqual([]);
		const long = joinMt5Orders(data.rows, { state: 'too-long' });
		// The too long range was never asked for: its text says so (it is not a failure) and the tooltip agrees.
		expect(mt5Text(long.cellOf(ao.id), TSP_LOG_MT5_STATUS_KEY)).toBe('Not requested');
		expect(mt5StatusTitle(long.cellOf(ao.id))).toBe('Range over 365 days: not requested');
		expect(mt5StatusTitle(failed.cellOf(ao.id))).toContain('could not be loaded');
	});

	it('a truncated list: a row at or after the last loaded minute is Not loaded, never No MT5 order', () => {
		// Loaded: one order at 09:00 (cut after it). The AO at 10:08 and the AC at 10:12 are after the cut.
		const early = order({
			minute_et: '2026-12-17 09:00',
			close_minute_et: '2026-12-17 09:05',
			open_idem_key: 'd'.repeat(64),
			close_idem_key: 'e'.repeat(64),
		});
		const cut = joinMt5Orders(data.rows, readySource([early], true));
		for (const row of [ao, ac]) {
			expect(cut.cellOf(row.id).kind).toBe('truncated');
			expect(mt5Text(cut.cellOf(row.id), TSP_LOG_MT5_STATUS_KEY)).toBe(MT5_TRUNCATED);
			expect(mt5Text(cut.cellOf(row.id), TSP_LOG_MT5_STATUS_KEY, 'csv')).toBe(MT5_TRUNCATED);
		}
		expect(mt5StatusTitle(cut.cellOf(ao.id))).toBe(
			'The list was cut at the row limit; narrow the date range',
		);
		// A row before the last loaded minute is inside the loaded range: a real No MT5 order.
		const late = order({
			minute_et: '2026-12-17 11:00',
			close_minute_et: null,
			position_key: 'FrA9-cMR',
			open_idem_key: 'f'.repeat(64),
			close_idem_key: null,
		});
		const inside = joinMt5Orders(data.rows, readySource([late], true));
		expect(inside.cellOf(ao.id).kind).toBe('none');
		// Not truncated: the old meaning stays.
		expect(joinMt5Orders(data.rows, readySource([early], false)).cellOf(ao.id).kind).toBe(
			'none',
		);
		// A match found in the loaded part still wins.
		expect(joinMt5Orders(data.rows, readySource([order()], true)).cellOf(ao.id).kind).toBe(
			'filled',
		);
	});

	it('one order joined to several rows: only the first row carries the ledger values', () => {
		const link = {
			chart: 'aeth' as const,
			minute: '2026-12-17 10:12',
			key: 'FrA1-nMR',
			phase: 'close' as const,
		};
		const rows = [
			{ id: 'first', chart: 'aeth' as const, orderLink: link },
			{ id: 'second', chart: 'aeth' as const, orderLink: link },
			{ id: 'third', chart: 'aeth' as const, orderLink: link },
		];
		const join = joinMt5Orders(rows, ready(order()));
		expect(join.cellOf('first').kind).toBe('filled');
		expect(mt5Text(join.cellOf('first'), TSP_LOG_MT5_PROFIT_KEY)).toBe('-0.31');
		for (const id of ['second', 'third']) {
			const cell = join.cellOf(id);
			expect(cell.kind).toBe('see_first');
			expect(cell.status).toBe(MT5_SEE_FIRST);
			expect(cell.order).toBeNull();
			expect(mt5Text(cell, TSP_LOG_MT5_PROFIT_KEY)).toBe('—');
			// The CSV says it points to the first row; empty stays for a row that is no order.
			expect(mt5Text(cell, TSP_LOG_MT5_STATUS_KEY, 'csv')).toBe('See first row');
		}
		expect(join.unmatched).toEqual([]);
		// A different phase of the same order is its own group.
		const both = joinMt5Orders(
			[
				...rows,
				{
					id: 'open',
					chart: 'aeth' as const,
					orderLink: { ...link, minute: '2026-12-17 10:08', phase: 'open' as const },
				},
			],
			ready(order()),
		);
		expect(both.cellOf('open').kind).toBe('filled');
	});

	it('a ledger row of an unknown chart or another mode is listed as unmatched, never joined', () => {
		const peth = order({ chart: 'peth' });
		const live = order({ mode: 'live', open_idem_key: 'c'.repeat(64) });
		const join = joinMt5Orders(data.rows, ready(peth, live));
		expect(join.cellOf(ao.id).kind).toBe('none');
		expect(join.unmatched).toEqual([peth, live]);
	});
});

describe('CSV of the MT5 columns', () => {
	const data = logData();
	const columns = pipelineColumnsOf(['time', 'MC_id', 'action'], {
		variant: 'tsp-log',
		mt5: true,
	});
	const items = flatLogItems(data.rows, 'asc');
	const parse = (csv: string) => csv.trim().split('\r\n');
	/** Splits one CSV line (RFC 4180 quotes). */
	const cells = (line: string): string[] => {
		const out: string[] = [];
		let current = '';
		let quoted = false;
		for (let at = 0; at < line.length; at++) {
			const char = line[at];
			if (quoted && char === '"' && line[at + 1] === '"') {
				current += '"';
				at++;
			} else if (char === '"') quoted = !quoted;
			else if (char === ',' && !quoted) {
				out.push(current);
				current = '';
			} else current += char;
		}
		return [...out, current];
	};

	it('adds the 14 MT5 columns after Broker order with the same header labels (D70: no Ticket, MT5 status, S/L, Swap; Lot size unit, Margin, Total equity added)', () => {
		const [header] = parse(
			toTspLogCsv(columns, items, joinMt5Orders(data.rows, ready(order()))),
		);
		const names = cells(header ?? '');
		const at = names.indexOf('Broker order');
		expect(names.slice(at + 1, at + 15)).toEqual([
			'Symbol',
			'Fill time (ET)',
			'MT5 time (server, Europe/Athens)',
			'Type',
			'Volume',
			'Lot size unit',
			'Price (open)',
			'T/P',
			'Price (close/current)',
			'Commission',
			'Profit',
			'Margin',
			'Total equity',
			'Comment',
		]);
		for (const removed of ['Ticket', 'MT5 status', 'S/L', 'Swap', 'Broker pips'])
			expect(names).not.toContain(removed);
	});

	it('carries the ledger values on the order rows, and empty cells for a non-order row and the totals', () => {
		const csv = parse(toTspLogCsv(columns, items, joinMt5Orders(data.rows, ready(order()))));
		const names = cells(csv[0] ?? '');
		const symbol = names.indexOf('Symbol');
		const time = names.indexOf('MT5 time (server, Europe/Athens)');
		const fill = names.indexOf('Fill time (ET)');
		const profit = names.indexOf('Profit');
		const rows = csv.slice(1).map((line) => cells(line));
		const open = rows.find((cells) => cells[2] === '2026-12-17 10:08:00') ?? [];
		expect(open[symbol]).toBe('ETHUSD');
		expect(open[time]).toBe('2026.12.17 17:08:08');
		expect(open[fill]).toBe('2026-12-17T10:08:08-05:00');
		const close = rows.find((cells) => cells[2] === '2026-12-17 10:12:00') ?? [];
		expect(close[profit]).toBe('-0.31');
		const plain = rows.find((cells) => cells[2] === '2026-12-17 10:20:00') ?? [];
		expect(plain[symbol]).toBe('');
		const total = rows.find((cells) => cells[0]?.startsWith('Total')) ?? [];
		expect(total[symbol]).toBe('');
		// D71: the broker snapshot fills the three columns; the CSV carries plain numbers (the margin cell is text).
		expect(open[names.indexOf('Lot size unit')]).toBe('1');
		expect(open[names.indexOf('Margin')]).toBe('25.31 (0.51%)');
		expect(open[names.indexOf('Total equity')]).toBe('4963.5');
		expect(close[names.indexOf('Lot size unit')]).toBe('1');
		expect(close[names.indexOf('Margin')]).toBe('');
		expect(close[names.indexOf('Total equity')]).toBe('4962.88');
		expect(plain[names.indexOf('Total equity')]).toBe('');
	});

	// D70: the MT5 status column is gone, so no state text reaches the CSV. The state stays in the cell model (the join
	// still computes it); the CSV of such a row has every MT5 cell empty. Unit-level model assertions below.
	it('a missing ledger answer (loading, failure, too long range) is state "Not loaded" in the model and leaves every MT5 CSV cell empty', () => {
		const ao = byTime(data.rows, '10:08');
		const mt5Columns = [
			'Symbol',
			'Fill time (ET)',
			'MT5 time (server, Europe/Athens)',
			'Type',
			'Volume',
			'Lot size unit',
			'Price (open)',
			'T/P',
			'Price (close/current)',
			'Commission',
			'Profit',
			'Margin',
			'Total equity',
			'Comment',
		];
		for (const source of [
			{ state: 'pending' },
			{ state: 'unavailable' },
			{ state: 'too-long' },
		] as const) {
			const join = joinMt5Orders(data.rows, source);
			expect(mt5Text(join.cellOf(ao.id), TSP_LOG_MT5_STATUS_KEY, 'csv')).toBe('Not loaded');
			const csv = parse(toTspLogCsv(columns, items, join));
			const names = cells(csv[0] ?? '');
			const open =
				csv.map((line) => cells(line)).find((row) => row[2] === '2026-12-17 10:08:00') ??
				[];
			expect(open.length).toBe(names.length);
			for (const name of mt5Columns) expect(open[names.indexOf(name)]).toBe('');
			expect(csv.join('\n')).not.toContain('Not loaded');
		}
		const early = order({ minute_et: '2026-12-17 09:00', close_minute_et: '2026-12-17 09:05' });
		const cut = joinMt5Orders(data.rows, readySource([early], true));
		expect(cut.cellOf(ao.id).kind).toBe('truncated');
		expect(mt5Text(cut.cellOf(ao.id), TSP_LOG_MT5_STATUS_KEY, 'csv')).toBe(
			'Not loaded (truncated)',
		);
	});

	it('an effective record without a ledger row is state "No MT5 order" in the model (not in the CSV, D70); a formula comment is guarded', () => {
		const ao = byTime(data.rows, '10:08');
		const none = joinMt5Orders(data.rows, ready());
		expect(none.cellOf(ao.id).kind).toBe('none');
		expect(mt5Text(none.cellOf(ao.id), TSP_LOG_MT5_STATUS_KEY, 'csv')).toBe('No MT5 order');
		expect(parse(toTspLogCsv(columns, items, none)).join('\n')).not.toContain('No MT5 order');
		const formula = parse(
			toTspLogCsv(
				columns,
				items,
				joinMt5Orders(data.rows, ready(order({ comment: '=1+1' }))),
			),
		);
		expect(formula.join('\n')).toContain("'=1+1");
	});
});

/** A row of the TSP Log that is joined to the same order decision as `row` (several rows of one order). */
const twinOf = (
	row: TspLogRow,
	id: string,
	hhmm: string,
	over: Partial<TspLogRow> = {},
): TspLogRow => ({
	...row,
	id,
	hhmm,
	time: `${row.date} ${hhmm}:00`,
	clock: `${row.date} ${hhmm}:00`,
	position: row.position + 100,
	entry: '',
	exit: 'SA(o)',
	haystack: `${row.haystack} zebra`,
	...over,
});

describe('the carrier of an order several rows share is chosen over the rows shown (W1)', () => {
	const data = logData();
	const ao = byTime(data.rows, '10:08');
	const ac = byTime(data.rows, '10:12');
	const plain = byTime(data.rows, '10:20');
	const b = twinOf(ao, 'twin-b', '10:09', { mcId: 'm2' });
	const c = twinOf(ao, 'twin-c', '10:10');
	const rows = sortTspRows([ao, b, c, ac, plain], 'asc');
	const join = joinMt5Orders(rows, ready(order()));
	const filters = { kind: 'all' as const, q: '', hidden: [] as ChartId[] };
	const columns = pipelineColumnsOf(['time', 'MC_id', 'action'], {
		variant: 'tsp-log',
		mt5: true,
	});

	it('keeps the full values on every row until the shown rows are known', () => {
		for (const row of [ao, b, c]) expect(join.carry([row]).cellOf(row.id).kind).toBe('filled');
	});

	it('unfiltered: the first row carries, the others point to it', () => {
		const shown = join.carry(sortTspRows(applyTspFilters(rows, filters), 'asc'));
		expect(shown.cellOf(ao.id).kind).toBe('filled');
		for (const row of [b, c]) expect(shown.cellOf(row.id).kind).toBe('see_first');
	});

	it('a search that hides the first row moves the values to the first shown row (table and CSV)', () => {
		const filtered = sortTspRows(applyTspFilters(rows, { ...filters, q: 'zebra' }), 'asc');
		expect(filtered.map((row) => row.id)).toEqual(['twin-b', 'twin-c']);
		const shown = join.carry(filtered);
		expect(shown.cellOf('twin-b').kind).toBe('filled');
		expect(mt5Text(shown.cellOf('twin-b'), TSP_LOG_MT5_TICKET_KEY)).toBe('1001');
		expect(shown.cellOf('twin-c').kind).toBe('see_first');
		const lines = toTspLogCsv(columns, flatLogItems(filtered, 'asc'), join)
			.trim()
			.split('\r\n');
		const header = lines[0]?.split(',') ?? [];
		const symbol = header.indexOf('Symbol');
		const body = lines.slice(1).map((line) => line.split(','));
		// The twin rows share the source cells of the entry row; the rows of the file follow the shown order.
		// D70: no Ticket / MT5 status column, so the carrier is the row that holds the Symbol.
		const [first = [], second = []] = body;
		expect(first[symbol]).toBe('ETHUSD');
		expect(second[symbol]).toBe('');
		expect(mt5Text(shown.cellOf('twin-c'), TSP_LOG_MT5_STATUS_KEY, 'csv')).toBe(
			'See first row',
		);
	});

	it('a Type filter that hides the first row does the same (the entry row is out, two exit rows stay)', () => {
		const filtered = sortTspRows(applyTspFilters(rows, { ...filters, kind: 'exit' }), 'asc');
		expect(filtered.some((row) => row.id === ao.id)).toBe(false);
		const shown = join.carry(filtered);
		expect(shown.cellOf('twin-b').kind).toBe('filled');
		expect(shown.cellOf('twin-c').kind).toBe('see_first');
		// The AC group of the same order is its own group: its only row carries.
		expect(shown.cellOf(ac.id).kind).toBe('filled');
	});

	it('time descending: the first row in the order shown carries', () => {
		const desc = sortTspRows(applyTspFilters(rows, { ...filters, q: 'zebra' }), 'desc');
		expect(desc.map((row) => row.id)).toEqual(['twin-c', 'twin-b']);
		const shown = join.carry(desc);
		expect(shown.cellOf('twin-c').kind).toBe('filled');
		expect(shown.cellOf('twin-b').kind).toBe('see_first');
		const csv = toTspLogCsv(columns, flatLogItems(desc, 'desc'), join);
		const [header = '', ...body] = csv.trim().split('\r\n');
		const names = header.split(',');
		const symbol = names.indexOf('Symbol');
		// The twin rows share the Time cell of the entry row, so the order of the lines tells them apart: twin-c is
		// first in the descending order and carries the Symbol; twin-b points to it and has no Symbol cell.
		const [first = [], second = []] = body
			.filter((line) => !line.startsWith('Total pips'))
			.map((line) => line.split(','));
		expect(first[symbol]).toBe('ETHUSD');
		expect(second[symbol]).toBe('');
	});

	it('Grouped by MC: the carrier is the first row of the grouped list, and a collapsed group hands the values on', () => {
		const shownRows = sortTspRows(applyTspFilters(rows, filters), 'asc');
		const groups = groupTspRows(shownRows);
		// Groups in first-appearance order: m1 = ao, c, ac, plain; m2 = b.
		const open = groupedLogItems(groups, new Set(), shownRows, 'asc');
		const opened = join.carry(open.flatMap((item) => (item.type === 'row' ? [item.row] : [])));
		expect(opened.cellOf(ao.id).kind).toBe('filled');
		expect(opened.cellOf('twin-b').kind).toBe('see_first');
		expect(opened.cellOf('twin-c').kind).toBe('see_first');
		const collapsed = groupedLogItems(
			groups,
			new Set([groups[0]?.key ?? '']),
			shownRows,
			'asc',
		);
		const folded = join.carry(
			collapsed.flatMap((item) => (item.type === 'row' ? [item.row] : [])),
		);
		expect(folded.cellOf('twin-b').kind).toBe('filled');
		// The CSV of the grouped list uses the same assignment over its own rows.
		const csv = toTspLogCsv(columns, collapsed, join);
		// D70: one carrier row = one Symbol cell in the file.
		expect(csv.match(/ETHUSD/g)?.length).toBe(1);
		expect(mt5Text(folded.cellOf('twin-b'), TSP_LOG_MT5_STATUS_KEY)).toBe('Filled');
	});

	it('a row that no filter hides keeps `cellOf` of the join over the rows it was made with', () => {
		expect(join.cellOf(ao.id).kind).toBe('filled');
		expect(join.cellOf(b.id).kind).toBe('see_first');
	});
});

describe('the ledger window starts one day before the range (W2)', () => {
	const closeLink = {
		chart: 'aeth' as const,
		minute: '2026-12-16 17:05',
		key: 'FrA1-nMR',
		phase: 'close' as const,
	};
	// AO 2026-12-16 16:50 ET (trading day 2026-12-16), AC 2026-12-16 17:05 ET (trading day 2026-12-17).
	const crossing = order({
		trading_day: '2026-12-16',
		minute_et: '2026-12-16 16:50',
		close_minute_et: '2026-12-16 17:05',
		time_et: '2026-12-16T16:50:08-05:00',
		close_time_et: '2026-12-16T17:05:30-05:00',
	});
	const range = { start: '2026-12-17', end: '2026-12-17' };

	it('asks from the day before the range and refuses a range over 365 trading days', () => {
		expect(tradeOrdersWindow(range)).toEqual({ from: '2026-12-16', to: '2026-12-17' });
		const year = { start: '2025-12-17', end: '2026-12-16' };
		expect(tradeOrdersWindow(year)).toEqual({ from: '2025-12-16', to: '2026-12-16' });
		// 365 trading days: to - from of the request is 365, what the API accepts.
		expect(tradeOrdersWindow({ start: '2025-12-18', end: '2026-12-17' })).toEqual({
			from: '2025-12-17',
			to: '2026-12-17',
		});
		expect(tradeOrdersWindow({ start: '2025-12-17', end: '2026-12-17' })).toBeNull();
	});

	it('the AC row of the first requested trading day shows the order opened before the roll', () => {
		const join = joinMt5Orders(
			[{ id: 'ac', chart: 'aeth', orderLink: closeLink }],
			ready(crossing),
			range,
		);
		const value = join.cellOf('ac');
		expect(value.kind).toBe('filled');
		expect(mt5Text(value, TSP_LOG_MT5_PROFIT_KEY)).toBe('-0.31');
		expect(join.unmatched).toEqual([]);
	});

	it('an extra-day order no row claims is not unmatched unless it closed inside the range', () => {
		const stray = order({
			trading_day: '2026-12-16',
			minute_et: '2026-12-16 10:00',
			close_minute_et: '2026-12-16 10:05',
			position_key: 'FrA7-nMR',
			open_idem_key: 'd'.repeat(64),
			close_idem_key: 'e'.repeat(64),
			time_et: '2026-12-16T10:00:08-05:00',
			close_time_et: '2026-12-16T10:05:30-05:00',
		});
		const closesInside = order({
			trading_day: '2026-12-16',
			minute_et: '2026-12-16 16:40',
			close_minute_et: '2026-12-16 17:10',
			position_key: 'FrA8-nMR',
			open_idem_key: 'f'.repeat(64),
			close_idem_key: 'c'.repeat(64),
			time_et: '2026-12-16T16:40:08-05:00',
			close_time_et: '2026-12-16T17:10:30-05:00',
		});
		const inRange = order({
			trading_day: '2026-12-17',
			minute_et: '2026-12-17 09:00',
			close_minute_et: '2026-12-17 09:05',
			position_key: 'FrA9-nMR',
			open_idem_key: '1'.repeat(64),
			close_idem_key: '2'.repeat(64),
		});
		const join = joinMt5Orders([], ready(stray, closesInside, inRange), range);
		expect(join.unmatched).toEqual([closesInside, inRange]);
		// Without the user range every unclaimed order is listed (the old behaviour).
		expect(joinMt5Orders([], ready(stray, closesInside, inRange)).unmatched).toHaveLength(3);
	});
});

describe('the terminal close fallback compares times and claims once (W3)', () => {
	const asTerminal = (over: Record<string, unknown>): TradeOrder =>
		order({
			state: 'closed',
			close_source: 'terminal',
			close_attempts: 0,
			close_minute_et: null,
			close_idem_key: null,
			close_status: null,
			close_reason: null,
			close_type: null,
			close_comment: null,
			...over,
		});
	const link = (minute: string) => ({
		chart: 'aeth' as const,
		minute,
		key: 'FrA1-nMR',
		phase: 'close' as const,
	});
	// Probe B: two positions of one chart and key closed by the terminal, one AC row at 12:30.
	const p1 = asTerminal({
		minute_et: '2026-12-17 10:08',
		open_idem_key: '1'.repeat(64),
		time_et: '2026-12-17T10:08:08-05:00',
		close_time_et: '2026-12-17T10:12:30-05:00',
		profit: -0.31,
	});
	const p2 = asTerminal({
		minute_et: '2026-12-17 12:00',
		open_idem_key: '2'.repeat(64),
		time_et: '2026-12-17T12:00:08-05:00',
		close_time_et: '2026-12-17T12:20:30-05:00',
		close_time_label: '2026.12.17 19:20:30',
		profit: 5.55,
	});

	it('probe B: the AC row at 12:30 takes the latest open (P2); P1 stays unmatched', () => {
		const join = joinMt5Orders(
			[{ id: 'ac', chart: 'aeth', orderLink: link('2026-12-17 12:30') }],
			ready(p1, p2),
		);
		const value = join.cellOf('ac');
		expect(value.kind).toBe('terminal');
		expect(value.order).toBe(p2);
		expect(mt5Text(value, TSP_LOG_MT5_PROFIT_KEY)).toBe('5.55');
		expect(join.unmatched).toEqual([p1]);
	});

	it('never takes an order opened after the AC minute', () => {
		const join = joinMt5Orders(
			[{ id: 'ac', chart: 'aeth', orderLink: link('2026-12-17 11:00') }],
			ready(p2),
		);
		expect(join.cellOf('ac').kind).toBe('none');
	});

	it('probe A: opened before the roll (16:50), closed by the terminal after it, AC 17:05 matches', () => {
		const crossing = asTerminal({
			trading_day: '2026-12-16',
			minute_et: '2026-12-16 16:50',
			open_idem_key: '3'.repeat(64),
			time_et: '2026-12-16T16:50:08-05:00',
			close_time_et: '2026-12-16T17:05:40-05:00',
		});
		const join = joinMt5Orders(
			[{ id: 'ac', chart: 'aeth', orderLink: link('2026-12-16 17:05') }],
			ready(crossing),
		);
		expect(join.cellOf('ac').order).toBe(crossing);
		expect(join.unmatched).toEqual([]);
	});

	it('another trading day never matches (open day and close day both differ)', () => {
		const join = joinMt5Orders(
			[{ id: 'ac', chart: 'aeth', orderLink: link('2026-12-18 12:30') }],
			ready(p1, p2),
		);
		expect(join.cellOf('ac').kind).toBe('none');
		expect(join.unmatched).toEqual([p1, p2]);
	});

	it('never claims an order a normal close join already claimed', () => {
		// A terminal-closed position whose failed close intent has its own minute: the AC row of that minute is the normal join.
		const withIntent = asTerminal({
			minute_et: '2026-12-17 10:08',
			open_idem_key: '4'.repeat(64),
			close_minute_et: '2026-12-17 10:12',
			close_idem_key: '5'.repeat(64),
			close_status: 'failed',
			close_attempts: 1,
		});
		const join = joinMt5Orders(
			[
				{ id: 'late', chart: 'aeth', orderLink: link('2026-12-17 12:30') },
				{ id: 'normal', chart: 'aeth', orderLink: link('2026-12-17 10:12') },
			],
			ready(withIntent),
		);
		expect(join.cellOf('normal').order).toBe(withIntent);
		expect(join.cellOf('late').kind).toBe('none');
	});
});

describe('broker snapshot columns: Lot size unit, Margin, Total equity (D71)', () => {
	const data = logData();
	const ao = byTime(data.rows, '10:08');
	const ac = byTime(data.rows, '10:12');
	const cellsWith = (over: Record<string, unknown> = {}) => {
		const join = joinMt5Orders(data.rows, ready(order(over)));
		return { open: join.cellOf(ao.id), close: join.cellOf(ac.id) };
	};

	it('the open row shows the lot size unit, the margin with its percent of equity and the starting equity', () => {
		const { open } = cellsWith();
		expect(mt5Text(open, TSP_LOG_MT5_LOT_UNIT_KEY)).toBe('1');
		expect(mt5Text(open, TSP_LOG_MT5_MARGIN_KEY)).toBe('25.31 (0.51%)');
		expect(mt5Text(open, TSP_LOG_MT5_EQUITY_KEY)).toBe('4963.50');
		expect(mt5Text(open, TSP_LOG_MT5_MARGIN_KEY, 'csv')).toBe('25.31 (0.51%)');
		expect(mt5Text(open, TSP_LOG_MT5_EQUITY_KEY, 'csv')).toBe('4963.5');
	});

	it('the close row shows the lot size unit, a dash for the margin and the equity at the end of the trade', () => {
		const { close } = cellsWith();
		expect(mt5Text(close, TSP_LOG_MT5_LOT_UNIT_KEY)).toBe('1');
		expect(mt5Text(close, TSP_LOG_MT5_MARGIN_KEY)).toBe('—');
		expect(mt5Text(close, TSP_LOG_MT5_MARGIN_KEY, 'csv')).toBe('');
		expect(mt5Text(close, TSP_LOG_MT5_EQUITY_KEY)).toBe('4962.88');
		expect(mt5Text(close, TSP_LOG_MT5_EQUITY_KEY, 'csv')).toBe('4962.88');
	});

	it('rounds the margin and the percent to 2 decimals and keeps a big contract size whole', () => {
		const { open } = cellsWith({ lot_unit: 100000, margin: 25.314, margin_pct_equity: 0.0296 });
		expect(mt5Text(open, TSP_LOG_MT5_LOT_UNIT_KEY)).toBe('100000');
		expect(mt5Text(open, TSP_LOG_MT5_MARGIN_KEY)).toBe('25.31 (0.03%)');
		expect(mt5Text(cellsWith({ lot_unit: 0.1 }).open, TSP_LOG_MT5_LOT_UNIT_KEY)).toBe('0.1');
	});

	it('partial data: margin alone when the percent is unknown, a dash when only the percent is known or neither is', () => {
		expect(mt5Text(cellsWith({ margin_pct_equity: null }).open, TSP_LOG_MT5_MARGIN_KEY)).toBe(
			'25.31',
		);
		expect(
			mt5Text(cellsWith({ margin_pct_equity: null }).open, TSP_LOG_MT5_MARGIN_KEY, 'csv'),
		).toBe('25.31');
		expect(mt5Text(cellsWith({ margin: null }).open, TSP_LOG_MT5_MARGIN_KEY)).toBe('—');
		const neither = cellsWith({ margin: null, margin_pct_equity: null }).open;
		expect(mt5Text(neither, TSP_LOG_MT5_MARGIN_KEY)).toBe('—');
		expect(mt5Text(neither, TSP_LOG_MT5_MARGIN_KEY, 'csv')).toBe('');
		// The equity and the lot size unit are independent of the margin.
		expect(mt5Text(neither, TSP_LOG_MT5_EQUITY_KEY)).toBe('4963.50');
	});

	it('missing data is a dash and never 0; a recorded 0 stays a value', () => {
		const none = cellsWith({
			lot_unit: null,
			margin: null,
			equity: null,
			margin_pct_equity: null,
			equity_close: null,
			account_margin_open: null,
		});
		for (const value of [none.open, none.close])
			for (const key of [
				TSP_LOG_MT5_LOT_UNIT_KEY,
				TSP_LOG_MT5_MARGIN_KEY,
				TSP_LOG_MT5_EQUITY_KEY,
			]) {
				expect(mt5Text(value, key)).toBe('—');
				expect(mt5Text(value, key, 'csv')).toBe('');
			}
		// An open position has no end equity yet: the close row of a still open order is a dash.
		const stillOpen = cellsWith({ state: 'open', equity_close: null });
		expect(mt5Text(stillOpen.open, TSP_LOG_MT5_EQUITY_KEY)).toBe('4963.50');
		expect(mt5Text(stillOpen.close, TSP_LOG_MT5_EQUITY_KEY)).toBe('—');
		expect(mt5Text(cellsWith({ equity_close: 0 }).close, TSP_LOG_MT5_EQUITY_KEY)).toBe('0.00');
	});

	it('a never-filled order carries no snapshot value even if the view holds one', () => {
		const { open } = cellsWith({ state: 'not_filled', status: 'rejected', equity: 5000 });
		for (const key of [
			TSP_LOG_MT5_LOT_UNIT_KEY,
			TSP_LOG_MT5_MARGIN_KEY,
			TSP_LOG_MT5_EQUITY_KEY,
		])
			expect(mt5Text(open, key)).toBe('—');
	});

	it('a row with no joined order keeps the dash cell for the three columns', () => {
		const join = joinMt5Orders(data.rows, ready());
		const plain = join.cellOf(byTime(data.rows, '10:20').id);
		for (const key of [
			TSP_LOG_MT5_LOT_UNIT_KEY,
			TSP_LOG_MT5_MARGIN_KEY,
			TSP_LOG_MT5_EQUITY_KEY,
		])
			expect(mt5Text(plain, key)).toBe('—');
	});
});

describe('the ledger position key is the FrA number only (connector: key before the first dash)', () => {
	it('joins a ledger row keyed `FrA1` to the TSP Log rows `FrA1-nMR AO` and `FrA1-nMR AC`', () => {
		const data = logData();
		const ao = byTime(data.rows, '10:08');
		const ac = byTime(data.rows, '10:12');
		const joined = joinMt5Orders(
			[
				{ id: 'ao', chart: 'aeth', orderLink: ao.orderLink },
				{ id: 'ac', chart: 'aeth', orderLink: ac.orderLink },
			],
			ready(order({ position_key: 'FrA1' })),
		);
		expect(mt5Text(joined.cellOf('ao'), TSP_LOG_MT5_MARGIN_KEY)).toBe('25.31 (0.51%)');
		expect(mt5Text(joined.cellOf('ac'), TSP_LOG_MT5_EQUITY_KEY)).toBe('4962.88');
		expect(joined.unmatched).toHaveLength(0);
	});
});

describe('a position the broker closed (its stop-loss or by hand, D-70)', () => {
	const stopped = (over: Record<string, unknown> = {}): TradeOrder =>
		order({
			close_reason: 'broker_close',
			close_minute_et: '2026-12-17 10:11',
			close_time_et: '2026-12-17T10:11:05-05:00',
			price_close_or_current: 1447.08,
			profit: -345.1,
			equity_close: null,
			...over,
		});
	const link = (minute: string, phase: 'open' | 'close' = 'close') => ({
		chart: 'aeth' as const,
		minute,
		key: 'FrA1-nMR',
		phase,
	});
	const row = (id: string, minute: string, phase: 'open' | 'close' = 'close') => ({
		id,
		chart: 'aeth' as const,
		orderLink: link(minute, phase),
	});
	const data = logData();
	const ao = byTime(data.rows, '10:08');
	const ac = byTime(data.rows, '10:12');

	it('shows the exit on the AC row although the signal minute differs, and says the broker closed it', () => {
		const join = joinMt5Orders(data.rows, ready(stopped()));
		const close = join.cellOf(ac.id);
		expect(close.kind).toBe('terminal');
		expect(mt5Text(close, TSP_LOG_MT5_STATUS_KEY)).toBe(MT5_BROKER_CLOSE);
		expect(mt5Text(close, TSP_LOG_MT5_COMMENT_KEY)).toBe(MT5_BROKER_CLOSE_COMMENT);
		expect(mt5Text(close, TSP_LOG_MT5_COMMENT_KEY, 'csv')).toBe(MT5_BROKER_CLOSE_COMMENT);
		expect(mt5Text(close, TSP_LOG_MT5_PRICE_CLOSE_KEY)).toBe('1447.08');
		expect(mt5Text(close, TSP_LOG_MT5_PROFIT_KEY)).toBe('-345.10');
		expect(mt5Text(close, TSP_LOG_MT5_FILL_ET_KEY)).toBe('2026-12-17 10:11:05 ET');
		const open = join.cellOf(ao.id);
		expect(mt5Text(open, TSP_LOG_MT5_STATUS_KEY)).toBe('Filled');
		expect(mt5Text(open, TSP_LOG_MT5_COMMENT_KEY)).toBe('ot:aaaaaaaaaaaa:o');
		expect(join.unmatched).toEqual([]);
		expect(join.brokerExits).toEqual([]);
	});

	it('says the broker closed it also when the close minute equals the AC minute', () => {
		const join = joinMt5Orders(
			data.rows,
			ready(stopped({ close_minute_et: '2026-12-17 10:12' })),
		);
		const close = join.cellOf(ac.id);
		expect(close.kind).toBe('terminal');
		expect(mt5Text(close, TSP_LOG_MT5_STATUS_KEY)).toBe(MT5_BROKER_CLOSE);
	});

	it('a close of the executor keeps its own comment and status', () => {
		const join = joinMt5Orders(data.rows, ready(order()));
		const close = join.cellOf(ac.id);
		expect(close.kind).toBe('filled');
		expect(mt5Text(close, TSP_LOG_MT5_COMMENT_KEY)).toBe('ot:bbbbbbbbbbbb:c');
		expect(join.brokerExits).toEqual([]);
	});

	it('with no AC row yet, lists the exit so it is not hidden', () => {
		const gone = stopped();
		const join = joinMt5Orders([row('ao', '2026-12-17 10:08', 'open')], ready(gone));
		expect(mt5Text(join.cellOf('ao'), TSP_LOG_MT5_STATUS_KEY)).toBe('Filled');
		expect(join.brokerExits).toEqual([gone]);
		expect(join.unmatched).toEqual([]);
		expect(join.carry([{ id: 'ao' }]).brokerExits).toEqual([gone]);
	});

	it('lists a terminal-closed position with no AC row the same way', () => {
		const gone = stopped({ close_source: 'terminal', close_reason: null });
		const join = joinMt5Orders([row('ao', '2026-12-17 10:08', 'open')], ready(gone));
		expect(join.brokerExits).toEqual([gone]);
	});

	it('an order no row shows stays unmatched only, never in both lists', () => {
		const gone = stopped();
		const join = joinMt5Orders([], ready(gone));
		expect(join.unmatched).toEqual([gone]);
		expect(join.brokerExits).toEqual([]);
	});

	it('leaves out of the list an exit outside the range of the user', () => {
		const join = joinMt5Orders([row('ao', '2026-12-17 10:08', 'open')], ready(stopped()), {
			start: '2026-12-20',
			end: '2026-12-21',
		});
		expect(join.brokerExits).toEqual([]);
	});

	it('never gives the exit to the AC row of a later position (a later AO row of the same key)', () => {
		const gone = stopped();
		const join = joinMt5Orders(
			[
				row('ao1', '2026-12-17 10:08', 'open'),
				row('ao2', '2026-12-17 11:00', 'open'),
				row('ac2', '2026-12-17 11:30'),
			],
			ready(gone),
		);
		expect(join.cellOf('ac2').kind).toBe('none');
		expect(join.brokerExits).toEqual([gone]);
	});

	it('never gives the exit to the AC row of a later ledger order that did not fill', () => {
		const gone = stopped();
		const refused = order({
			minute_et: '2026-12-17 11:00',
			open_idem_key: '3'.repeat(64),
			close_idem_key: null,
			close_minute_et: null,
			close_source: null,
			close_status: null,
			close_reason: null,
			state: 'not_filled',
			status: 'rejected_guard',
			reason: 'margin_cap',
		});
		const join = joinMt5Orders([row('ac2', '2026-12-17 11:30')], ready(gone, refused));
		expect(join.cellOf('ac2').kind).toBe('none');
	});

	it('gives each AC row its own exit when both positions were closed by the broker', () => {
		const first = stopped();
		const second = stopped({
			minute_et: '2026-12-17 11:00',
			open_idem_key: '4'.repeat(64),
			close_minute_et: '2026-12-17 11:10',
			close_time_et: '2026-12-17T11:10:05-05:00',
			profit: -12,
		});
		const join = joinMt5Orders(
			[row('ac1', '2026-12-17 10:30'), row('ac2', '2026-12-17 11:30')],
			ready(first, second),
		);
		expect(join.cellOf('ac1').order).toBe(first);
		expect(join.cellOf('ac2').order).toBe(second);
		expect(join.brokerExits).toEqual([]);
	});

	it('a later AO row of the OTHER suffix that never became a position does not take the exit away', () => {
		const gone = stopped();
		const join = joinMt5Orders(
			[
				row('ao1', '2026-12-17 10:08', 'open'),
				{
					id: 'ao2',
					chart: 'aeth' as const,
					orderLink: { ...link('2026-12-17 10:30', 'open'), key: 'FrA1-cMR' },
				},
				row('ac1', '2026-12-17 11:30'),
			],
			ready(gone),
		);
		expect(join.cellOf('ac1').order).toBe(gone);
		expect(join.brokerExits).toEqual([]);
	});

	it('does not count the broker record itself as a close attempt', () => {
		const status = (attempts: number) => {
			const join = joinMt5Orders(data.rows, ready(stopped({ close_attempts: attempts })));
			return mt5Text(join.cellOf(ac.id), TSP_LOG_MT5_STATUS_KEY);
		};
		expect(status(1)).toBe(MT5_BROKER_CLOSE);
		expect(status(2)).toBe(`${MT5_BROKER_CLOSE} · after 1 failed close attempt`);
		expect(status(4)).toBe(`${MT5_BROKER_CLOSE} · after 3 failed close attempts`);
	});

	it('a zone that is not traded lists no exit', () => {
		const join = joinMt5Orders(data.rows, { state: 'not-traded', zone: 'Zone 9' });
		expect(join.brokerExits).toEqual([]);
	});
});
