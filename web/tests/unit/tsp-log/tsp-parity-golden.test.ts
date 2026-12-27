import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { brokerOrdersOf } from '@/app/(dashboard)/tsp-log/_lib/broker-orders';
import { type SstPoint, windowsOf } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import { chartOfSstPair } from '../lib/oracle-fixtures';
import shadowVoid from './fixtures/real-shadowvoid-ao-rows.json';
import sep02 from './fixtures/real-sst-2026-09-02.json';
import nov24 from './fixtures/real-sst-2026-11-24.json';
import dec15 from './fixtures/real-sst-2026-12-15-pbtc-isp.json';

/**
 * The parity golden of the windows and the order machine (D-51 E4: the executor derive.py is a Python port of
 * `tsp-windows.ts` + `broker-orders.ts` and must give exactly this output on the same sst rows). The golden is
 * `fixtures/parity-golden.json`; regenerate it only on a decided rule change (then `biome format --write` the file): `UPDATE_PARITY_GOLDEN=1 vitest run
 * tests/unit/tsp-log/tsp-parity-golden.test.ts`. Plus two synthetic day files that pin the rules the real days do not
 * hold (eGVA holder, ledger, anomalies, plain dePrio).
 */
interface Row {
	readonly id: number;
	readonly timestamp: string;
	readonly pair: string;
	readonly story_action: string | null;
	readonly status: string | null;
	readonly pips: number | null;
	readonly aq_num: number | null;
}
const pointsOf = (rows: readonly Row[]): SstPoint[] =>
	rows.map((entry) => ({
		id: entry.id,
		chart: chartOfSstPair(entry.pair),
		timestamp: entry.timestamp,
		status: entry.status,
		pips: entry.pips,
		aqNum: entry.aq_num,
		storyAction: entry.story_action,
	}));

const synthetic = (
	id: number,
	pair: string,
	clock: string,
	status: string,
	action: string,
): Row => ({
	id,
	timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
	pair,
	story_action: action,
	status,
	pips: null,
	aq_num: null,
});

/** Rules the real days do not hold: eGVA holder (D-69), ledger, stale ticket, anomalies, plain dePrio, FHR, tail close. */
const RULES_DAY: readonly Row[] = [
	synthetic(1, 'poly-ethusd', '2026-09-08 01:00', '#tSP-1', 'FSP'),
	synthetic(2, 'poly-ethusd', '2026-09-08 01:10', 'None', 'FrA1-nMR AO'),
	synthetic(3, 'poly-ethusd', '2026-09-08 01:20', 'eGVA #tSP-2', 'Blue-VA1-XPip to eGVA'),
	synthetic(4, 'poly-ethusd', '2026-09-08 01:30', 'None', 'FrA2-nMR AO'),
	synthetic(5, 'poly-ethusd', '2026-09-08 01:40', 'None', 'FrA1-nMR AC | nMRE-Landing'),
	synthetic(6, 'poly-ethusd', '2026-09-08 01:50', 'None', 'InV FrA3-nMR AO'),
	synthetic(7, 'poly-ethusd', '2026-09-08 02:00', '#dePrio', 'cMCE'),
	synthetic(8, 'poly-ethusd', '2026-09-08 02:10', 'None', 'FrA4-nMR AO'),
	synthetic(9, 'poly-ethusd', '2026-09-08 02:20', 'None', 'FHR FrA5-nMR AO'),
	synthetic(10, 'poly-btcusd', '2026-09-08 03:00', '#iSP', 'P-offPre AQH xPip'),
	synthetic(11, 'poly-btcusd', '2026-09-08 03:05', '#dePrio', 'cMCE'),
	synthetic(12, 'poly-btcusd', '2026-09-08 03:10', 'None', 'InV FrA1-cMR AO'),
	synthetic(13, 'poly-btcusd', '2026-09-08 03:20', 'None', 'FrA2-cMR AO'),
	synthetic(14, 'poly-btcusd', '2026-09-08 03:30', '#dePrio #iSP', 'InV FrA1-cMR AC'),
	synthetic(15, 'poly-btcusd', '2026-09-08 03:30', 'None', 'InV FrA6-cMR AO'),
	synthetic(16, 'poly-btcusd', '2026-09-08 03:30', 'None', 'InV FrA7-cMR AC'),
	// D-56: the AO of the stale ticket sits in the execute time (it was 16:50, where no order opens any more).
	synthetic(17, 'amarket-ethusd', '2026-09-08 10:50', '#tSP-1', 'FrA1-nMR AO'),
	synthetic(18, 'amarket-ethusd', '2026-09-08 18:00', 'None', 'FrA1-nMR AC'),
	synthetic(19, 'fx-btcusd', '2026-09-08 04:00', '#tSP-1 #shadowVoid', 'FSP'),
	synthetic(20, 'fx-btcusd', '2026-09-08 04:10', '#shadowVoid', 'FrA1-nMR AO'),
	synthetic(21, 'fx-btcusd', '2026-09-08 04:20', '#shadowVoid', 'FrA1-nMR AC'),
	// F2: an InV AO in a later minute than the closer of its iSP window; F3: a plain AO outside every window; an AC after
	// the window end that closes the ticket of the window's AO.
	synthetic(22, 'poly-btcusd', '2026-09-08 03:40', 'None', 'InV FrA8-cMR AO'),
	synthetic(23, 'amarket-btcusd', '2026-09-08 05:00', '#tSP-1', 'FSP'),
	synthetic(24, 'amarket-btcusd', '2026-09-08 05:10', 'None', 'FrA1-nMR AO'),
	synthetic(25, 'amarket-btcusd', '2026-09-08 05:20', '#dePrio', 'cMCE'),
	synthetic(26, 'amarket-btcusd', '2026-09-08 05:30', 'None', 'FrA1-nMR AC'),
	synthetic(27, 'amarket-btcusd', '2026-09-08 05:40', 'None', 'FrA2-nMR AO'),
];

/**
 * D-56, the execute-time gate and the day cut, written once on the Zone 1 clock and moved by the hours of the zone: the
 * decisions of the three zones are the same. Ids are per zone (100, 200, 300 + n).
 */
const executeRows = (base: number, hours: number): readonly Row[] => {
	const at = (clock: string) =>
		new Date(Date.parse(`${clock.replace(' ', 'T')}:00Z`) + hours * 3_600_000)
			.toISOString()
			.slice(0, 16);
	const rows: readonly (readonly [string, string, string, string])[] = [
		['poly-ethusd', '2026-09-07 17:00', '#tSP-1', 'FSP'], // first minute of the day; the window runs to the day end
		['poly-ethusd', '2026-09-08 00:59', 'None', 'FrA1-nMR AO'], // last Prezone minute
		['poly-ethusd', '2026-09-08 01:00', 'None', 'FrA2-nMR AO'], // first allowed minute
		['poly-ethusd', '2026-09-08 01:05', 'None', 'FrA1-nMR AC'], // its AO opened no ticket
		['poly-ethusd', '2026-09-08 10:00', 'None', 'FrA3-nMR AO'], // never closed on its day
		['poly-ethusd', '2026-09-08 11:00', 'None', 'FrA4-nMR AO'], // last allowed minute
		['poly-ethusd', '2026-09-08 11:01', 'None', 'FrA5-nMR AO'], // one minute later
		['poly-ethusd', '2026-09-08 11:02', '#shadowVoid', 'FrA6-nMR AO'], // the gate is the last check
		['poly-ethusd', '2026-09-08 12:00', 'None', 'FrA2-nMR AC'], // a close in the extra time
		['poly-ethusd', '2026-09-08 16:59', 'None', 'FrA4-nMR AC'], // a close in the last minute of the day
		['poly-ethusd', '2026-09-08 17:00', '#tSP-1', 'FrA3-nMR AC'], // first minute of the next day: stale, new window
		['poly-btcusd', '2026-09-08 12:00', 'None', 'FrA1-nMR AO'], // in no window: the window reason wins
		['amarket-ethusd', '2026-09-08 10:00', '#iSP', 'P-offPre AQH xPip'],
		['amarket-ethusd', '2026-09-08 11:00', 'None', 'InV FrA1-cMR AO'],
		['amarket-ethusd', '2026-09-08 11:01', 'None', 'InV FrA2-cMR AO'],
		['amarket-ethusd', '2026-09-08 11:30', '#dePrio #iSP', 'InV FrA1-cMR AC'],
	];
	return rows.map(([pair, clock, status, action], index) =>
		synthetic(base + index + 1, pair, at(clock), status, action),
	);
};
const EXECUTE_DAYS: Record<string, { readonly zone: string; readonly rows: readonly Row[] }> = {
	'synthetic-execute-zone-1': { zone: 'Zone 1', rows: executeRows(100, 0) },
	'synthetic-execute-zone-2': { zone: 'Zone 2', rows: executeRows(200, 6) },
	'synthetic-execute-zone-3': { zone: 'Zone 3', rows: executeRows(300, 12) },
};

const DAYS: Record<string, readonly Row[]> = {
	'real-sst-2026-09-02.json': sep02.rows as Row[],
	'real-sst-2026-11-24.json': nov24.rows as Row[],
	'real-sst-2026-12-15-pbtc-isp.json': dec15.rows as Row[],
	'real-shadowvoid-ao-rows.json': shadowVoid.rows as Row[],
	'synthetic-rules-day': RULES_DAY,
};

function derive(rows: readonly Row[], zone?: string) {
	const points = pointsOf(rows);
	const { windows, anomalies } = windowsOf(points, zone);
	const orders = brokerOrdersOf(points, windows, undefined, zone);
	const pairOf = (id: number) => rows.find((row) => row.id === id)?.pair ?? '';
	return {
		windows: windows.map((w) => ({
			pair: pairOf(w.openId),
			kind: w.kind,
			day: w.day,
			open: w.open,
			close: w.close,
			closedBy: w.closedBy,
			openId: w.openId,
			closeId: w.closeId,
		})),
		windowAnomalies: anomalies.map((a) => ({ kind: a.kind, id: a.id, minute: a.minute })),
		orderAnomalies: orders.anomalies.map((a) => ({ kind: a.kind, id: a.id, minute: a.minute })),
		decisions: [...orders.decisions.values()]
			.sort((a, b) => a.id - b.id)
			.map((d) => ({
				id: d.id,
				pair: pairOf(d.id),
				phase: d.phase,
				key: d.key,
				inv: d.inv,
				effective: d.effective,
				inverted: d.inverted,
				reason: d.reason,
			})),
		blocked: [...orders.blocked].sort((a, b) => a - b),
		shadowVoid: [...orders.shadowVoid].sort((a, b) => a - b),
	};
}

const GOLDEN = join(__dirname, 'fixtures', 'parity-golden.json');
const computed = Object.fromEntries([
	...Object.entries(DAYS).map(([name, rows]) => [name, derive(rows)]),
	...Object.entries(EXECUTE_DAYS).map(([name, { zone, rows }]) => [name, derive(rows, zone)]),
]);
const INPUT = {
	'synthetic-rules-day': RULES_DAY,
	...Object.fromEntries(Object.entries(EXECUTE_DAYS).map(([name, { rows }]) => [name, rows])),
};
/** Zone per day file; a day that is not named here is Zone 1. */
const ZONES = Object.fromEntries(
	Object.entries(EXECUTE_DAYS).map(([name, { zone }]) => [name, zone]),
);

describe('parity golden of the windows and the order machine (for the Python executor)', () => {
	if (process.env.UPDATE_PARITY_GOLDEN === '1')
		writeFileSync(
			GOLDEN,
			`${JSON.stringify({ note: 'Output of tsp-windows.ts windowsOf + broker-orders.ts brokerOrdersOf (D60 = D-51). The synthetic-rules-day rows are listed in tsp-parity-golden.test.ts (RULES_DAY) and exported below as input. D-56: the synthetic-execute-zone-N rows (EXECUTE_DAYS) belong to the zone named in zones, every other day to Zone 1; an AO outside the real execute time of its zone has reason outside_execute_time (last check), an AC is never gated. D-69: no eGVA chart state, an eGVA holder executes orders.', zones: ZONES, input: INPUT, expected: computed }, null, '\t')}\n`,
		);

	it('matches the golden file on the real days and the synthetic rules day', () => {
		const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as {
			zones: unknown;
			input: unknown;
			expected: unknown;
		};
		expect(computed).toEqual(golden.expected);
		expect(INPUT).toEqual(golden.input);
		expect(ZONES).toEqual(golden.zones);
	});

	it('the synthetic rules day shows every rule of D-51 once', () => {
		const { decisions, orderAnomalies, windows } = derive(RULES_DAY);
		const byId = Object.fromEntries(decisions.map((d) => [d.id, d.reason]));
		expect(byId).toMatchObject({
			2: null, // normal AO in a tSP
			4: null, // D-69: an AO after an eGVA holder is an order
			5: null, // AC (tail close) closes the ticket of id 2
			6: 'inv-outside-isp', // InV AO in a tSP window (E4)
			8: 'outside-window', // the dePrio closed the window: a plain AO outside every window is no order (F3)
			12: null, // InV AO inside the iSP window (plain #dePrio at 03:05 did not close it)
			13: 'anomaly', // FrA without InV inside an iSP window
			14: null, // the iSP dePrio row closes the ticket
			15: 'anomaly', // InV AO after the dePrio row of its minute
			16: 'no-ticket',
			18: 'stale-ticket', // next trading day (18:00 is after 17:00)
			22: 'anomaly', // InV AO in a later minute than the iSP closer (F2)
			24: null,
			26: null, // AC after the window end closes the ticket of id 24 (F2)
			27: 'outside-window', // F3
			20: 'shadowVoid',
			21: 'shadowVoid',
		});
		expect(decisions.some((d) => d.id === 9)).toBe(false); // FHR is no order
		expect(orderAnomalies.map((a) => [a.kind, a.id])).toEqual([
			['plain-in-iSP', 13],
			['inv-after-dePrio', 15],
			['inv-after-dePrio', 22],
		]);
		expect(windows.filter((w) => w.pair === 'poly-btcusd')).toMatchObject([
			{ kind: 'iSP', close: '2026-09-08 03:30', closedBy: 'dePrio' },
		]);
	});
	it.each(Object.entries(EXECUTE_DAYS))(
		'%s: the execute-time gate and the day cut (D-56)',
		(_name, { zone, rows }) => {
			const { decisions, windows } = derive(rows, zone);
			const base = rows[0].id - 1;
			expect(decisions.map((d) => [d.id - base, d.reason])).toEqual([
				[2, 'outside_execute_time'],
				[3, null],
				[4, 'no-ticket'],
				[5, null],
				[6, null],
				[7, 'outside_execute_time'],
				[8, 'shadowVoid'],
				[9, null],
				[10, null],
				[11, 'stale-ticket'],
				[12, 'outside-window'],
				[14, null],
				[15, 'outside_execute_time'],
				[16, null],
			]);
			expect(windows.map((w) => [w.openId - base, w.day, w.closedBy])).toEqual([
				[1, '2026-09-08', 'day-end'],
				[13, '2026-09-08', 'dePrio'],
				[11, '2026-09-09', 'day-end'],
			]);
		},
	);
});
