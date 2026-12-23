import { describe, expect, it } from 'vitest';
import {
	brokerOrdersOf,
	noOrderText,
	orderLabelOf,
} from '@/app/(dashboard)/tsp-log/_lib/broker-orders';
import { type SstPoint, windowsOf } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import type { ChartId } from '@/config/charts';

/**
 * The order machine of the TSP Log (D60 = operator decisions D-51 E1-E11). Pure. The executor ports it one to one.
 */
let nextId = 1;
function rec(
	chart: ChartId,
	clock: string,
	status: string | null,
	storyAction: string | null = 'x',
	pips: number | null = null,
): SstPoint {
	return {
		id: nextId++,
		chart,
		timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
		status,
		pips,
		aqNum: null,
		storyAction,
	};
}
const T = '2026-09-08';
const run = (points: SstPoint[]) => brokerOrdersOf(points, windowsOf(points).windows);
const reasonOf = (points: SstPoint[], record: SstPoint) =>
	run(points).decisions.get(record.id)?.reason;

describe('orderLabelOf: E2, only FrA<n>-<cMR|nMR> AO / AC is an order', () => {
	it.each([
		['FrA1-nMR AO', { inv: false, key: 'FrA1-nMR', label: 'FrA1-nMR AO', phase: 'open' }],
		['FrA2-cMR AC', { inv: false, key: 'FrA2-cMR', label: 'FrA2-cMR AC', phase: 'close' }],
		['InV FrA1-cMR AO', { inv: true, key: 'FrA1-cMR', label: 'FrA1-cMR AO', phase: 'open' }],
		['InV  FrA3-nMR AC ', { inv: true, key: 'FrA3-nMR', label: 'FrA3-nMR AC', phase: 'close' }],
		// a tail close is ONE close order
		[
			'FrA1-nMR AC | nMRE-Landing',
			{ inv: false, key: 'FrA1-nMR', label: 'FrA1-nMR AC', phase: 'close' },
		],
		[
			'InV FrA1-nMR AC | nMRE-Landing | regSVA',
			{ inv: true, key: 'FrA1-nMR', label: 'FrA1-nMR AC', phase: 'close' },
		],
		// a {tag} is dropped
		[
			'FrA1-nMR AO {FSP range = 14 minutes}',
			{ inv: false, key: 'FrA1-nMR', label: 'FrA1-nMR AO', phase: 'open' },
		],
	])('%j is an order', (storyAction, expected) => {
		expect(orderLabelOf(storyAction)).toEqual(expected);
	});

	it.each([
		['FSP'],
		['P-offPre AQH xPip'],
		['Inversion-P-offPre'],
		['cMCE'],
		['nMRE-Landing'],
		['regSVA'],
		['preAQ'],
		['general-preMCE'],
		['FHR FrA1-nMR AO'],
		['InV FHR FrA1-nMR AO'],
		['FrA1-nMR'],
		['FrA1-xMR AO'],
		['InV MaxCap +1.2p'],
		[''],
		[null],
	])('%j is no order', (storyAction) => {
		expect(orderLabelOf(storyAction)).toBeNull();
	});
});

describe('decisions: a normal order and the ledger', () => {
	it('an AO opens a ticket, the AC of the same chart and key closes it (inside a tSP window)', () => {
		const ao = rec('peth', `${T} 01:10`, 'None', 'FrA1-nMR AO');
		const ac = rec('peth', `${T} 01:50`, 'None', 'FrA1-nMR AC', 2);
		const points = [rec('peth', `${T} 01:00`, '#tSP-1', 'x', 1), ao, ac];
		const { decisions } = run(points);
		expect(decisions.get(ao.id)).toMatchObject({
			effective: true,
			inverted: false,
			phase: 'open',
			reason: null,
			key: 'FrA1-nMR',
		});
		expect(decisions.get(ac.id)).toMatchObject({
			effective: true,
			inverted: false,
			phase: 'close',
		});
	});

	it('an AC with no open ticket is no order; a ticket of another chart or key does not match', () => {
		const ao = rec('peth', `${T} 01:10`, 'None', 'FrA1-nMR AO');
		const other = rec('pbtc', `${T} 01:20`, 'None', 'FrA1-nMR AC');
		const otherKey = rec('peth', `${T} 01:30`, 'None', 'FrA2-nMR AC');
		const points = [rec('peth', `${T} 01:00`, '#tSP-1'), ao, other, otherKey];
		expect(reasonOf(points, other)).toBe('no-ticket');
		expect(reasonOf(points, otherKey)).toBe('no-ticket');
		expect(noOrderText('no-ticket')).toBe('No order (no open ticket)');
	});

	it('a ticket closes once: the second AC of the same key has no ticket', () => {
		const points = [
			rec('peth', `${T} 01:00`, '#tSP-1'),
			rec('peth', `${T} 01:10`, 'None', 'FrA1-nMR AO'),
			rec('peth', `${T} 01:20`, 'None', 'FrA1-nMR AC'),
		];
		const again = rec('peth', `${T} 01:30`, 'None', 'FrA1-nMR AC');
		expect(reasonOf([...points, again], again)).toBe('no-ticket');
	});

	it('split rows of a close (nMRE-Landing, regSVA) and AQH / FSP rows are not orders', () => {
		const split = rec('peth', `${T} 01:20`, 'None', 'nMRE-Landing');
		const points = [
			rec('peth', `${T} 01:00`, '#tSP-1', 'FSP'),
			rec('peth', `${T} 01:10`, 'None', 'FrA1-nMR AO'),
			rec('peth', `${T} 01:20`, 'None', 'FrA1-nMR AC'),
			split,
			rec('peth', `${T} 01:20`, 'None', 'regSVA'),
		];
		expect(run(points).decisions.size).toBe(2);
		expect(run(points).decisions.has(split.id)).toBe(false);
	});

	it('E3: carry-over past 16:59 stays open; the next-day AC is a stale ticket, not sent', () => {
		// D-56: the AO sits in the execute time (it was 16:50, where no order opens any more).
		const ao = rec('peth', '2026-09-08 10:50', 'None', 'FrA1-nMR AO');
		const ac = rec('peth', '2026-09-08 18:00', 'None', 'FrA1-nMR AC');
		const points = [rec('peth', '2026-09-08 10:00', '#tSP-1'), ao, ac];
		expect(reasonOf(points, ac)).toBe('stale-ticket');
		expect(noOrderText('stale-ticket')).toBe('No order (stale ticket)');
	});

	it('E10: a FHR prefixed row is not an order at all', () => {
		const fhr = rec('peth', `${T} 01:10`, 'None', 'FHR FrA1-nMR AO');
		expect(run([rec('peth', `${T} 01:00`, '#tSP-1'), fhr]).decisions.has(fhr.id)).toBe(false);
	});
});

describe('E1 / E11: shadowVoid', () => {
	it('an AO whose status holds #shadowVoid never opens an order and opens no ticket', () => {
		const ao = rec('aeth', `${T} 02:02`, '#shadowVoid', 'FrA1-nMR AO');
		const ac = rec('aeth', `${T} 02:30`, 'None', 'FrA1-nMR AC');
		const points = [rec('aeth', `${T} 02:00`, '#tSP-1'), ao, ac];
		expect(reasonOf(points, ao)).toBe('shadowVoid');
		expect(reasonOf(points, ac)).toBe('no-ticket');
		expect(noOrderText('shadowVoid')).toBe('No order (shadowVoid)');
	});

	it('exception: a #shadowVoid AC still closes an existing ledger ticket of the same chart and key', () => {
		const ao = rec('aeth', `${T} 02:10`, 'None', 'FrA1-nMR AO');
		const ac = rec('aeth', `${T} 02:30`, '#shadowVoid', 'FrA1-nMR AC');
		const points = [rec('aeth', `${T} 02:00`, '#tSP-1'), ao, ac];
		expect(run(points).decisions.get(ac.id)).toMatchObject({ effective: true, reason: null });
	});

	it('a #shadowVoid AC without a ticket is no order (shadowVoid)', () => {
		const ac = rec('aeth', `${T} 02:30`, '#shadowVoid', 'FrA1-nMR AC');
		expect(reasonOf([rec('aeth', `${T} 02:00`, '#tSP-1'), ac], ac)).toBe('shadowVoid');
	});

	it('a #tSP-N #shadowVoid holder keeps its tSP window; its record is flagged shadowVoid', () => {
		const holder = rec('pbtc', `${T} 02:55`, '#tSP-4 #shadowVoid', 'FSP');
		const points = [holder, rec('pbtc', `${T} 04:48`, '#dePrio')];
		const { windows } = windowsOf(points);
		expect(windows.map((entry) => entry.kind)).toEqual(['tSP']);
		const orders = brokerOrdersOf(points, windows);
		expect(orders.shadowVoid.has(holder.id)).toBe(true);
		expect(orders.blocked.has(holder.id)).toBe(true);
	});
});

describe('E5: eGVA chart state', () => {
	const egva = (clock: string) => rec('peth', `${T} ${clock}`, 'eGVA #tSP-2', 'Blue-VA1-XPip', 3);

	it('from an eGVA holder record to the dePrio of the chart no new order opens', () => {
		const ao = rec('peth', `${T} 01:30`, 'None', 'FrA1-nMR AO');
		const points = [rec('peth', `${T} 01:00`, '#tSP-1'), egva('01:20'), ao];
		expect(reasonOf(points, ao)).toBe('egva');
		expect(noOrderText('egva')).toBe('No order (eGVA holder)');
	});

	it('an AC that closes an already-open ledger ticket still closes', () => {
		const ao = rec('peth', `${T} 01:10`, 'None', 'FrA1-nMR AO');
		const ac = rec('peth', `${T} 01:40`, 'None', 'FrA1-nMR AC');
		const points = [rec('peth', `${T} 01:00`, '#tSP-1'), ao, egva('01:20'), ac];
		expect(run(points).decisions.get(ac.id)).toMatchObject({ effective: true });
		expect(run(points).blocked.has(ac.id)).toBe(false);
	});

	it('the chart trades again after its dePrio; the state ends at the trading day end too', () => {
		const before = rec('peth', `${T} 01:30`, 'None', 'FrA1-nMR AO');
		const after = rec('peth', `${T} 02:30`, 'None', 'FrA2-nMR AO');
		const next = rec('peth', '2026-09-09 02:30', 'None', 'FrA3-nMR AO');
		const points = [
			rec('peth', `${T} 01:00`, '#tSP-1'),
			egva('01:20'),
			before,
			rec('peth', `${T} 02:00`, '#dePrio'),
			rec('peth', `${T} 02:10`, '#tSP-2'),
			after,
			rec('peth', '2026-09-09 02:00', '#tSP-1'),
			next,
		];
		expect(reasonOf(points, before)).toBe('egva');
		expect(run(points).decisions.get(after.id)).toMatchObject({ effective: true });
		// the state of the first trading day does not run into the next one
		const lonely = [egva('01:20'), rec('peth', '2026-09-09 02:00', '#tSP-1'), next];
		expect(run(lonely).decisions.get(next.id)).toMatchObject({ effective: true });
	});

	it('is a per-chart state: another chart keeps trading', () => {
		const pbtc = rec('pbtc', `${T} 01:30`, 'None', 'FrA1-nMR AO');
		const points = [rec('pbtc', `${T} 01:00`, '#tSP-1'), egva('01:20'), pbtc];
		expect(run(points).decisions.get(pbtc.id)).toMatchObject({ effective: true });
	});

	it('the pips of the records of the state are blocked (no Broker pips)', () => {
		const holder = egva('01:20');
		const orders = run([holder]);
		expect(orders.blocked.has(holder.id)).toBe(true);
	});
});

describe('E4 / E7 / E10: iSP window rules', () => {
	const open = () => rec('pbtc', `${T} 05:21`, '#iSP', 'P-offPre AQH xPip');

	it('an InV AO inside an iSP window is an inverted order; its InV AC closes the inverted ticket', () => {
		const ao = rec('pbtc', `${T} 05:21`, 'None', 'InV FrA1-cMR AO');
		const ac = rec('pbtc', `${T} 05:22`, 'None', 'InV FrA1-cMR AC', 4);
		const { decisions, anomalies } = run([open(), ao, ac]);
		expect(decisions.get(ao.id)).toMatchObject({ effective: true, inverted: true });
		expect(decisions.get(ac.id)).toMatchObject({ effective: true, inverted: true });
		expect(anomalies).toEqual([]);
	});

	it('E4: an InV AO inside a tSP window is no order (InV outside iSP) and opens no ticket', () => {
		const ao = rec('peth', `${T} 01:30`, 'None', 'InV FrA1-nMR AO');
		const ac = rec('peth', `${T} 01:40`, 'None', 'InV FrA1-nMR AC');
		const points = [
			rec('peth', `${T} 01:00`, '#tSP-1'),
			ao,
			ac,
			rec('peth', `${T} 02:00`, '#dePrio'),
		];
		expect(reasonOf(points, ao)).toBe('inv-outside-isp');
		expect(reasonOf(points, ac)).toBe('no-ticket');
		expect(noOrderText('inv-outside-isp')).toBe('No order (InV outside iSP)');
	});

	it('E10: a FrA AO without InV inside an iSP window is an anomaly, no order, reported', () => {
		const ao = rec('pbtc', `${T} 05:30`, 'None', 'FrA1-cMR AO');
		const { decisions, anomalies } = run([open(), ao]);
		expect(decisions.get(ao.id)).toMatchObject({ effective: false, reason: 'anomaly' });
		expect(anomalies).toEqual([
			{
				kind: 'plain-in-iSP',
				chart: 'pbtc',
				day: T,
				minute: `${T} 05:30`,
				id: ao.id,
			},
		]);
		expect(noOrderText('anomaly')).toBe('No order (anomaly)');
	});

	it('E7: an InV AO that sorts AFTER the dePrio row of its window is an anomaly (no order, reported)', () => {
		const closer = rec('pbtc', `${T} 05:31`, '#dePrio #iSP', 'InV FrA1-cMR AC');
		const late = rec('pbtc', `${T} 05:31`, 'None', 'InV FrA2-cMR AO');
		const points = [open(), rec('pbtc', `${T} 05:25`, 'None', 'InV FrA1-cMR AO'), closer, late];
		const { decisions, anomalies } = run(points);
		expect(decisions.get(late.id)).toMatchObject({ effective: false, reason: 'anomaly' });
		expect(anomalies.map((entry) => [entry.kind, entry.id])).toEqual([
			['inv-after-dePrio', late.id],
		]);
	});

	it('E7: an InV AO in the dePrio minute that sorts BEFORE the dePrio row is a normal inverted order', () => {
		const early = rec('pbtc', `${T} 05:31`, 'None', 'InV FrA2-cMR AO');
		const closer = rec('pbtc', `${T} 05:31`, '#dePrio #iSP', 'InV FrA1-cMR AC');
		const points = [
			open(),
			rec('pbtc', `${T} 05:25`, 'None', 'InV FrA1-cMR AO'),
			early,
			closer,
		];
		const { decisions, anomalies } = run(points);
		expect(decisions.get(early.id)).toMatchObject({ effective: true, inverted: true });
		expect(decisions.get(closer.id)).toMatchObject({ effective: true });
		expect(anomalies).toEqual([]);
	});

	it('E7: the AC that sorts after the dePrio row of its minute still closes the ticket', () => {
		const ao = rec('pbtc', `${T} 05:25`, 'None', 'InV FrA1-cMR AO');
		const closer = rec('pbtc', `${T} 05:31`, '#dePrio #iSP', 'InV FrA2-cMR AC');
		const ac = rec('pbtc', `${T} 05:31`, 'None', 'InV FrA1-cMR AC');
		const { decisions } = run([open(), ao, closer, ac]);
		expect(decisions.get(ac.id)).toMatchObject({ effective: true, inverted: true });
	});

	it('E6: a plain #dePrio does not close the iSP window, so a later InV AO is still an iSP order', () => {
		const ao = rec('pbtc', `${T} 06:00`, 'None', 'InV FrA1-cMR AO');
		const points = [open(), rec('pbtc', `${T} 05:50`, '#dePrio'), ao];
		expect(run(points).decisions.get(ao.id)).toMatchObject({ effective: true, inverted: true });
	});
});

describe('F3: a plain FrA AO outside every window is no order (fail closed)', () => {
	it('is refused with outside-window and opens no ticket; a plain AO inside a tSP window is an order', () => {
		const inside = rec('peth', `${T} 01:30`, 'None', 'FrA1-nMR AO');
		const outside = rec('peth', `${T} 02:30`, 'None', 'FrA2-nMR AO');
		const ac = rec('peth', `${T} 03:00`, 'None', 'FrA2-nMR AC');
		const points = [
			rec('peth', `${T} 01:00`, '#tSP-1'),
			inside,
			rec('peth', `${T} 02:00`, '#dePrio'),
			outside,
			ac,
		];
		expect(run(points).decisions.get(inside.id)).toMatchObject({ effective: true });
		expect(reasonOf(points, outside)).toBe('outside-window');
		expect(reasonOf(points, ac)).toBe('no-ticket');
		expect(noOrderText('outside-window')).toBe('No order (outside window)');
		expect(run(points).blocked.has(outside.id)).toBe(true);
	});

	it('an AO on a chart that has no window at all is refused too', () => {
		const lone = rec('peth', `${T} 01:30`, 'None', 'FrA1-nMR AO');
		expect(reasonOf([lone], lone)).toBe('outside-window');
	});

	it('an AC outside every window still closes an existing ticket', () => {
		const ao = rec('peth', `${T} 01:30`, 'None', 'FrA1-nMR AO');
		const ac = rec('peth', `${T} 02:30`, 'None', 'FrA1-nMR AC');
		const points = [
			rec('peth', `${T} 01:00`, '#tSP-1'),
			ao,
			rec('peth', `${T} 02:00`, '#dePrio'),
			ac,
		];
		expect(run(points).decisions.get(ac.id)).toMatchObject({
			effective: true,
			reason: null,
			openedBy: ao.id,
		});
	});
});

describe('F2: an InV AO after the window closer, in any later minute, is an anomaly', () => {
	const open = () => rec('pbtc', `${T} 05:21`, '#iSP', 'P-offPre AQH xPip');
	const closer = () => rec('pbtc', `${T} 05:31`, '#dePrio #iSP', 'InV FrA1-cMR AC');

	it('is reported as inv-after-dePrio, no order, no ticket', () => {
		const late = rec('pbtc', `${T} 05:45`, 'None', 'InV FrA2-cMR AO');
		const ac = rec('pbtc', `${T} 05:50`, 'None', 'InV FrA2-cMR AC');
		const points = [open(), closer(), late, ac];
		const { decisions, anomalies } = run(points);
		expect(decisions.get(late.id)).toMatchObject({ effective: false, reason: 'anomaly' });
		expect(decisions.get(ac.id)).toMatchObject({ reason: 'no-ticket' });
		expect(anomalies.map((entry) => [entry.kind, entry.id, entry.minute])).toEqual([
			['inv-after-dePrio', late.id, `${T} 05:45`],
		]);
	});

	it('an InV AO of a chart with no earlier iSP closer stays inv-outside-isp (not an anomaly)', () => {
		const ao = rec('pbtc', `${T} 05:45`, 'None', 'InV FrA2-cMR AO');
		const { decisions, anomalies } = run([rec('pbtc', `${T} 05:00`, '#tSP-1'), ao]);
		expect(decisions.get(ao.id)).toMatchObject({ reason: 'inv-outside-isp' });
		expect(anomalies).toEqual([]);
	});

	it('an InV AO of a chart whose iSP window was closed by a tSP window is inv-outside-isp', () => {
		const ao = rec('pbtc', `${T} 06:00`, 'None', 'InV FrA2-cMR AO');
		const points = [
			open(),
			rec('pbtc', `${T} 05:30`, '#tSP-2'),
			rec('pbtc', `${T} 05:40`, '#dePrio'),
			ao,
		];
		expect(reasonOf(points, ao)).toBe('inv-outside-isp');
	});

	it('a new iSP window opened after the closer trades again', () => {
		const again = rec('pbtc', `${T} 06:00`, '#iSP', 'P-offPre AQH xPip');
		const ao = rec('pbtc', `${T} 06:10`, 'None', 'InV FrA2-cMR AO');
		expect(run([open(), closer(), again, ao]).decisions.get(ao.id)).toMatchObject({
			effective: true,
			inverted: true,
		});
	});

	it('another chart or another trading day is not affected', () => {
		const other = rec('peth', `${T} 05:45`, 'None', 'InV FrA2-cMR AO');
		const nextDay = rec('pbtc', '2026-09-09 05:45', 'None', 'InV FrA2-cMR AO');
		const points = [open(), closer(), other, nextDay];
		expect(reasonOf(points, other)).toBe('inv-outside-isp');
		expect(reasonOf(points, nextDay)).toBe('inv-outside-isp');
	});
});

describe('F1: an AO read as FSA opens no ticket (sides from the joined B row)', () => {
	const tsp = () => rec('peth', `${T} 01:00`, '#tSP-1');

	it('an AO read as Shadow is no order (shadow), blocked, opens no ticket; its AC has no ticket', () => {
		const ao = rec('peth', `${T} 01:10`, 'None', 'FrA1-nMR AO');
		const ac = rec('peth', `${T} 01:20`, 'None', 'FrA1-nMR AC');
		const points = [tsp(), ao, ac];
		const orders = brokerOrdersOf(
			points,
			windowsOf(points).windows,
			new Map([[ao.id, 'Shadow']]),
		);
		expect(orders.decisions.get(ao.id)).toMatchObject({ effective: false, reason: 'fsa' });
		expect(orders.decisions.get(ac.id)).toMatchObject({
			effective: false,
			reason: 'no-ticket',
		});
		expect(orders.blocked.has(ao.id)).toBe(true);
		expect(noOrderText('fsa')).toBe('No order (shadow)');
	});

	it('an AC read as Shadow still closes a real ticket and takes the side of the ticket', () => {
		const ao = rec('peth', `${T} 01:10`, 'None', 'FrA1-nMR AO');
		const ac = rec('peth', `${T} 01:20`, 'None', 'FrA1-nMR AC');
		const points = [tsp(), ao, ac];
		const sides = new Map<number, 'Buy' | 'Shadow'>([
			[ao.id, 'Buy'],
			[ac.id, 'Shadow'],
		]);
		const orders = brokerOrdersOf(points, windowsOf(points).windows, sides);
		expect(orders.decisions.get(ac.id)).toMatchObject({
			effective: true,
			openedBy: ao.id,
			ticketSide: 'Buy',
		});
	});

	it('without sides nothing is read as Shadow (the sst alone has no side)', () => {
		const ao = rec('peth', `${T} 01:10`, 'None', 'FrA1-nMR AO');
		expect(reasonOf([tsp(), ao], ao)).toBeNull();
	});
});

describe('blocked (Broker pips)', () => {
	it('a no-order record is blocked; an effective order and a plain record outside any state are not', () => {
		const shadow = rec('peth', `${T} 01:10`, '#shadowVoid', 'FrA1-nMR AO');
		const good = rec('peth', `${T} 01:20`, 'None', 'FrA2-nMR AO');
		const plain = rec('peth', `${T} 01:30`, 'None', 'cMCE', 2);
		const { blocked } = run([rec('peth', `${T} 01:00`, '#tSP-1'), shadow, good, plain]);
		expect(blocked.has(shadow.id)).toBe(true);
		expect(blocked.has(good.id)).toBe(false);
		expect(blocked.has(plain.id)).toBe(false);
	});
});

describe('D-56: an AO opens only in the real execute time of its zone, checked last', () => {
	const D1 = '2026-09-09';
	const cases = [
		// [zone, last Prezone minute, first and last allowed minute, one minute later, AC in the extra time, last minute]
		['Zone 1', `${T} 00:59`, `${T} 01:00`, `${T} 11:00`, `${T} 11:01`, `${T} 16:58`],
		['Zone 2', `${T} 06:59`, `${T} 07:00`, `${T} 17:00`, `${T} 17:01`, `${T} 22:58`],
		['Zone 3', `${T} 12:59`, `${T} 13:00`, `${T} 23:00`, `${T} 23:01`, `${D1} 04:58`],
	] as const;
	const open: Record<string, string> = {
		'Zone 1': '2026-09-07 18:00',
		'Zone 2': `${T} 00:00`,
		'Zone 3': `${T} 06:00`,
	};
	const zoned = (zone: string, points: SstPoint[], sides?: Map<number, 'Shadow'>) =>
		brokerOrdersOf(points, windowsOf(points, zone).windows, sides, zone);

	it.each(cases)(
		'%s: %s no, %s yes, %s yes, %s no; the close at %s is sent',
		(zone, pre, first, last, late, extra) => {
			const holder = rec('peth', open[zone], '#tSP-1');
			const aoPre = rec('peth', pre, 'None', 'FrA1-nMR AO');
			const aoFirst = rec('peth', first, 'None', 'FrA2-nMR AO');
			const aoLast = rec('peth', last, 'None', 'FrA3-nMR AO');
			const aoLate = rec('peth', late, 'None', 'FrA4-nMR AO');
			const acLast = rec('peth', extra, 'None', 'FrA3-nMR AC');
			const acLate = rec('peth', extra, 'None', 'FrA4-nMR AC');
			const points = [holder, aoPre, aoFirst, aoLast, aoLate, acLast, acLate];
			const { decisions, blocked } = zoned(zone, points);
			const reason = (point: SstPoint) => decisions.get(point.id)?.reason;
			expect(reason(aoPre)).toBe('outside_execute_time');
			expect(reason(aoFirst)).toBeNull();
			expect(reason(aoLast)).toBeNull();
			expect(reason(aoLate)).toBe('outside_execute_time');
			expect(blocked.has(aoLate.id)).toBe(true);
			// An AC is never gated: it closes the ticket in the extra time; the refused AO opened none.
			expect(decisions.get(acLast.id)).toMatchObject({
				effective: true,
				openedBy: aoLast.id,
			});
			expect(reason(acLate)).toBe('no-ticket');
		},
	);

	it('the seconds of the clock do not matter: 11:00:59 is still the minute 11:00', () => {
		const holder = rec('peth', `${T} 01:00`, '#tSP-1');
		const ao: SstPoint = {
			...rec('peth', `${T} 11:00`, 'None', 'FrA1-nMR AO'),
			timestamp: `${T}T11:00:59+00:00`,
		};
		expect(reasonOf([holder, ao], ao)).toBeNull();
	});

	it('is the last check: every other reason wins outside the execute time', () => {
		const at = `${T} 12:00`;
		const holder = rec('peth', `${T} 01:00`, '#tSP-1');
		const voided = rec('peth', at, '#shadowVoid', 'FrA1-nMR AO');
		const shadow = rec('peth', at, 'None', 'FrA2-nMR AO');
		const outside = rec('pbtc', at, 'None', 'FrA3-nMR AO');
		const inverted = rec('pbtc', at, 'None', 'InV FrA4-nMR AO');
		const isp = rec('aeth', `${T} 02:00`, '#iSP');
		const plain = rec('aeth', at, 'None', 'FrA5-nMR AO');
		const late = rec('aeth', at, 'None', 'InV FrA6-nMR AO');
		const points = [holder, voided, shadow, outside, inverted, isp, plain, late];
		const { decisions } = zoned('Zone 1', points, new Map([[shadow.id, 'Shadow']]));
		expect(
			[voided, shadow, outside, inverted, plain, late].map(
				(point) => decisions.get(point.id)?.reason,
			),
		).toEqual([
			'shadowVoid',
			'fsa',
			'outside-window',
			'inv-outside-isp',
			'anomaly',
			'outside_execute_time',
		]);
	});

	it('shows "No order (outside execute time)"', () => {
		expect(noOrderText('outside_execute_time')).toBe('No order (outside execute time)');
	});

	it('an unconfigured zone has no window and no order', () => {
		const points = [
			rec('peth', `${T} 02:00`, '#tSP-1'),
			rec('peth', `${T} 03:00`, 'None', 'FrA1-nMR AO'),
		];
		expect(windowsOf(points, 'Zone 9').windows).toEqual([]);
		expect(zoned('Zone 9', points).decisions.size).toBe(0);
	});
});
