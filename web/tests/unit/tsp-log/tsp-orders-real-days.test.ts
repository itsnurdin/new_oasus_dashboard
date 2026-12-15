import { describe, expect, it } from 'vitest';
import { brokerOrdersOf } from '@/app/(dashboard)/tsp-log/_lib/broker-orders';
import { buildTspLogData, dayTotalsOf } from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import { type SstPoint, windowsOf } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import type { ChartId } from '@/config/charts';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';
import { chartOfSstPair } from '../lib/oracle-fixtures';
import shadowVoidRows from './fixtures/real-shadowvoid-ao-rows.json';
import nov24 from './fixtures/real-sst-2026-11-24.json';
import pbtcDec15 from './fixtures/real-sst-2026-12-15-pbtc-isp.json';

/**
 * D-51 on real days: the pbtc 14-15 Dec iSP day, the three real #shadowVoid AO rows, the eGVA holders of 24 Nov, and
 * the cases the operator named (AC after the dePrio row, a plain #dePrio that must not close an iSP window).
 */
interface FixtureRow {
	readonly id: number;
	readonly timestamp: string;
	readonly pair: string;
	readonly story_action: string | null;
	readonly status: string | null;
	readonly pips: number | null;
	readonly aq_num: number | null;
}
const pointsOf = (rows: readonly FixtureRow[]): SstPoint[] =>
	rows.map((entry) => ({
		id: entry.id,
		chart: chartOfSstPair(entry.pair),
		timestamp: entry.timestamp,
		status: entry.status,
		pips: entry.pips,
		aqNum: entry.aq_num,
		storyAction: entry.story_action,
	}));
const NO_ROWS = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] } as Record<
	ChartId,
	PipelineRow[]
>;
const run = (points: SstPoint[]) => {
	const { windows, anomalies } = windowsOf(points);
	return { windows, anomalies, orders: brokerOrdersOf(points, windows) };
};

describe('pbtc 14-15 Dec 2026 iSP day (operator list, D-51)', () => {
	const points = pointsOf(pbtcDec15.rows as FixtureRow[]);
	const idOf = (action: string) => points.find((p) => p.storyAction === action)?.id ?? -1;

	it('one iSP window 05:21-05:31 closed by the `#dePrio #iSP` of the InV FrA2 AC', () => {
		const { windows, anomalies } = run(points);
		expect(anomalies).toEqual([]);
		expect(windows).toHaveLength(1);
		expect(windows[0]).toMatchObject({
			kind: 'iSP',
			chart: 'pbtc',
			day: '2026-12-15',
			open: '2026-12-15 05:21',
			close: '2026-12-15 05:31',
			closedBy: 'dePrio',
			closeId: idOf('InV FrA2-cMR AC'),
		});
	});

	it('the four InV orders are effective and inverted; AQH and Inversion rows are no order (E2, E8)', () => {
		const { orders } = run(points);
		expect(
			[...orders.decisions.values()].map((d) => [d.label, d.effective, d.inverted]),
		).toEqual([
			['FrA1-cMR AO', true, true],
			['FrA1-cMR AC', true, true],
			['FrA2-cMR AO', true, true],
			['FrA2-cMR AC', true, true],
		]);
		expect(orders.decisions.has(idOf('P-offPre AQH xPip'))).toBe(false);
		expect(orders.decisions.has(idOf('Inversion-P-offPre'))).toBe(false);
		expect(orders.anomalies).toEqual([]);
	});

	it('lists the opener and the 4 orders ("?" without pipeline rows); the Inversion row has no pips and is no order', () => {
		const data = buildTspLogData(
			NO_ROWS,
			createPrezoneIndex([]),
			{ from: '2026-12-15', to: '2026-12-15' },
			points,
		);
		expect(data.rows.map((row) => [row.hhmm, row.brokerOrder])).toEqual([
			['05:21', null],
			['05:21', '?'],
			['05:22', '?'],
			['05:22', '?'],
			['05:31', '?'],
		]);
		expect(data.unjoinedOrders).toBe(4);
		expect(dayTotalsOf(data.rows).map((t) => [t.windowKind, t.windows, t.rows])).toEqual([
			['iSP', 1, 5],
		]);
	});

	it('E6: a plain #dePrio at 05:25 does NOT close the window; without the iSP dePrio it runs to 16:59', () => {
		const plain = {
			id: 900100,
			chart: 'pbtc',
			timestamp: '2026-12-15T05:25:00+00:00',
			status: '#dePrio',
			pips: null,
			aqNum: null,
			storyAction: 'cMCE',
		} as SstPoint;
		const withPlain = run([...points, plain]);
		expect(withPlain.windows[0]).toMatchObject({
			close: '2026-12-15 05:31',
			closedBy: 'dePrio',
		});
		const noCloser = run([...points.filter((p) => p.storyAction !== 'InV FrA2-cMR AC'), plain]);
		expect(noCloser.windows).toHaveLength(1);
		expect(noCloser.windows[0]).toMatchObject({
			close: '2026-12-15 16:59',
			closedBy: 'day-end',
		});
	});

	it('E7: an InV FrA1 AC that sorts after the dePrio row of its minute still closes; an InV AO there is an anomaly', () => {
		const late = (id: number, action: string): SstPoint => ({
			id,
			chart: 'pbtc',
			timestamp: '2026-12-15T05:31:00+00:00',
			status: 'None',
			pips: null,
			aqNum: null,
			storyAction: action,
		});
		const lateAc = late(900101, 'InV FrA3-cMR AC');
		const lateAo = late(900102, 'InV FrA4-cMR AO');
		const { orders } = run([...points, lateAc, lateAo]);
		expect(orders.decisions.get(lateAc.id)).toMatchObject({
			effective: false,
			reason: 'no-ticket',
		});
		expect(orders.decisions.get(lateAo.id)).toMatchObject({
			effective: false,
			reason: 'anomaly',
		});
		expect(orders.anomalies.map((a) => [a.kind, a.id])).toEqual([
			['inv-after-dePrio', lateAo.id],
		]);
		// the real FrA2 AC is the dePrio row itself: effective
		expect(orders.decisions.get(idOfIn(points, 'InV FrA2-cMR AC'))).toMatchObject({
			effective: true,
		});
	});
});

const idOfIn = (points: readonly SstPoint[], action: string): number =>
	points.find((p) => p.storyAction === action)?.id ?? -1;

describe('the real #shadowVoid AO rows (aeth 21 Sep, abtc 30 Oct, fx-btcusd 30 Nov): E1, E11', () => {
	const points = pointsOf(shadowVoidRows.rows as FixtureRow[]);
	const { orders } = run(points);

	it.each(points.map((p) => [p.chart, p.timestamp.slice(0, 16), p.id] as const))(
		'%s %s never opens an order (No order (shadowVoid))',
		(_chart, _minute, id) => {
			expect(orders.decisions.get(id)).toMatchObject({
				effective: false,
				reason: 'shadowVoid',
				inverted: false,
			});
			expect(orders.shadowVoid.has(id)).toBe(true);
			expect(orders.blocked.has(id)).toBe(true);
		},
	);

	it('the TSP Log shows the refusal on a row of its own with no broker pips', () => {
		const withPips = points.map((p) => ({ ...p, pips: 1.5, aqNum: 1.5 }));
		const holder = (chart: ChartId, clock: string, id: number): SstPoint => ({
			id,
			chart,
			timestamp: `${clock}:00+00:00`,
			status: '#tSP-1',
			pips: null,
			aqNum: null,
			storyAction: 'x',
		});
		const data = buildTspLogData(
			NO_ROWS,
			createPrezoneIndex([]),
			{ from: '2026-09-21', to: '2026-09-21' },
			[holder('aeth', '2026-09-21T01:50', 920001), ...withPips.slice(0, 1)],
		);
		const row = data.rows.find((entry) => entry.hhmm === '02:02');
		expect(row).toMatchObject({ brokerOrder: 'No order (shadowVoid)', inverted: false });
	});
});

describe('real 24 Nov 2026 eGVA holders: the chart-state (E5)', () => {
	const points = pointsOf(nov24.rows as FixtureRow[]);
	const holders = points.filter((p) => (p.status ?? '').startsWith('eGVA #tSP'));

	it('the real eGVA holder records are blocked (no Broker pips) and open no window', () => {
		expect(holders.length).toBeGreaterThan(0);
		const { orders, windows } = run(points);
		for (const holder of holders) expect(orders.blocked.has(holder.id)).toBe(true);
		expect(windows.every((w) => !holders.some((h) => h.id === w.openId))).toBe(true);
	});

	it('a FrA AO of the chart after the real holder, before its dePrio, is no order; another chart trades', () => {
		const holder = holders[0];
		if (!holder) throw new Error('no eGVA holder in the fixture');
		const stamp = (minutes: number) => {
			const date = new Date(holder.timestamp.replace('+00:00', 'Z'));
			date.setUTCMinutes(date.getUTCMinutes() + minutes);
			return `${date.toISOString().slice(0, 19)}+00:00`;
		};
		const probe = (id: number, chart: ChartId): SstPoint => ({
			id,
			chart,
			timestamp: stamp(1),
			status: 'None',
			pips: null,
			aqNum: null,
			storyAction: 'FrA9-nMR AO',
		});
		const same = probe(930001, holder.chart);
		const other = probe(930002, holder.chart === 'peth' ? 'pbtc' : 'peth');
		const { orders } = run([...points, same, other]);
		expect(orders.decisions.get(same.id)).toMatchObject({ effective: false, reason: 'egva' });
		expect(orders.decisions.get(other.id)?.reason).not.toBe('egva');
	});
});
