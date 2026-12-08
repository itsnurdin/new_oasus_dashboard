import { describe, expect, it } from 'vitest';
import { buildSetStoryCsv } from '@/app/(dashboard)/set-story/_lib/csv';
import { rtScanOnZeroSp } from '@/app/(dashboard)/set-story/_lib/rt-scan';
import { buildDayView, storedVisibleCharts } from '@/app/(dashboard)/set-story/_lib/view-model';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';

function rec(id: number, timestamp: string, story: string, glossary: string[]): SstRecord {
	return {
		id,
		timestamp,
		date: timestamp.slice(0, 10),
		story_action: story,
		type: null,
		detection_zone: 'Postzone',
		status: 'None',
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary,
	};
}

// pbtc 2-3 Oct 01:39 ET as stored on the VM (sst 39955 / 39956).
const RT = rec(39955, '2026-10-03T01:39:00+00:00', 'RT pink normal xPip #Set=2', [
	'pass RT - {RT Scan}',
]);
const ZERO_SP = rec(39956, '2026-10-03T01:39:00+00:00', 'nP-0SP AQH xPip', [
	'fail RTQ - {nonP-0SP.RTQ}',
]);

describe('rtScanOnZeroSp (Set Story display: the RT Scan belongs to the 0SP row, user 2026-12-05)', () => {
	it('moves the RT Scan entry of the RT row to the 0SP row of the same chart and minute, before its RTQ', () => {
		const out = rtScanOnZeroSp([RT, ZERO_SP]);
		// D34 (2026-12-07): the RT row then reads fail RT (a display entry), see rt-scan-normal-row.test.ts
		expect(out.map((record) => record.glossary)).toEqual([
			['fail RT - {RT Scan}'],
			['pass RT - {RT Scan}', 'fail RTQ - {nonP-0SP.RTQ}'],
		]);
		expect(out.map((record) => record.story_action)).toEqual([
			RT.story_action,
			ZERO_SP.story_action,
		]);
		expect(RT.glossary).toEqual(['pass RT - {RT Scan}']);
	});

	it('moves the btSP of the RT row to the AQH row (peth 1-2 Sep 04:56, D38)', () => {
		const rt = rec(38318, '2026-09-02T04:56:00+00:00', 'RT pink normal xPip #Set=1', [
			'pass RT - {RT Scan}',
			'pass btSP - {neutral}',
		]);
		const zero = rec(38319, '2026-09-02T04:56:00+00:00', 'nP-0SP AQH xPip', [
			'pass RTQ - {nonP-0SP.RTQ-3or3}',
		]);
		const out = rtScanOnZeroSp([rt, zero]);
		// D38 (2026-12-09): the btSP is moved off the normal row (one marker holds its stored text) ...
		expect(out[0].glossary).toEqual(['fail RT - {RT Scan}']);
		expect(out[0].displayMoved).toEqual({ at: 1, entries: ['pass btSP - {neutral}'] });
		// ... and displayed on the AQH row after its RTQ (D37, rt-scan-chain.test.ts)
		expect(out[1].glossary).toEqual([
			'pass RT - {RT Scan}',
			'pass RTQ - {nonP-0SP.RTQ-3or3}',
			'pass btSP - {neutral}',
		]);
	});

	it('leaves rows alone without a 0SP RTQ sibling in the same minute', () => {
		const vgva = rec(1, '2026-09-01T01:02:00+00:00', 'Blue vGVA xPip', [
			'pass RT - {RT Scan}',
			'pass btSP - {vGVA.btSP-00}',
		]);
		const lone = rec(2, '2026-09-01T06:16:00+00:00', 'RT pink normal xPip #Set=1', [
			'fail RT - {RT Scan}',
		]);
		const laterZero = rec(3, '2026-09-01T06:17:00+00:00', 'nP-0SP AQH xPip', [
			'fail RTQ - {nonP-0SP.RTQ}',
		]);
		const oneSp = rec(4, '2026-09-01T07:00:00+00:00', 'nP-1SP AQH xPip', [
			'pass RT - {RT Scan}',
			'fail RTQ - {nonP-1SP.RTQ}',
		]);
		const input = [vgva, lone, laterZero, oneSp];
		expect(rtScanOnZeroSp(input)).toEqual(input);
	});

	it('does not move when the 0SP row already carries its own RT Scan', () => {
		const zeroWithRt = rec(5, RT.timestamp, 'nP-0SP AQH xPip', [
			'pass RT - {RT Scan}',
			'pass RTQ - {nonP-0SP.RTQ-3or3}',
		]);
		const input = [RT, zeroWithRt];
		expect(rtScanOnZeroSp(input)).toEqual(input);
	});

	it('the Set Story view shows the moved entry; the CSV export keeps the stored glossary', () => {
		const charts = toSetStoryCharts({
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: 'poly-btcusd',
					zone: 'Zone 1',
					status: null,
					count: 2,
					records: [RT, ZERO_SP],
				},
			],
		});
		const filters = { q: '', statuses: [], chart: 'all' as const };
		const view = buildDayView({
			charts,
			day: '2026-10-03',
			filters,
			hiddenCharts: [],
			dir: 'asc',
		});
		const rows = view.sections.find((section) => section.chartLabel === 'pbtc')?.rows ?? [];
		expect(rows.map((row) => row.record.glossary)).toEqual([
			['fail RT - {RT Scan}'],
			['pass RT - {RT Scan}', 'fail RTQ - {nonP-0SP.RTQ}'],
		]);
		const search = buildDayView({
			charts,
			day: '2026-10-03',
			filters: { ...filters, q: 'RT Scan' },
			hiddenCharts: [],
			dir: 'asc',
		});
		expect(search.merged.map((row) => row.record.id)).toEqual([39955, 39956]);
		const csv = buildSetStoryCsv(storedVisibleCharts(view), '2026-10-03');
		const pinkLine = csv
			.split('\n')
			.find((line) => line.includes('RT pink normal xPip #Set=2'));
		expect(pinkLine).toContain('pass RT - {RT Scan}');
		expect(pinkLine).not.toContain('fail RT - {RT Scan}');
	});
});
