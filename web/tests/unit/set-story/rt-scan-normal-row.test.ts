import { describe, expect, it } from 'vitest';
import { buildSetStoryCsv } from '@/app/(dashboard)/set-story/_lib/csv';
import { rtScanOnZeroSp, type ShownRecord } from '@/app/(dashboard)/set-story/_lib/rt-scan';
import { buildDayView, storedVisibleCharts } from '@/app/(dashboard)/set-story/_lib/view-model';
import { tradingDayOf } from '@/lib/trading-day';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import { REAL_RT_PAIRS, type RealRtPair, recordsOfPair } from '../lib/rt-scan-pairs';

const FAIL = 'fail RT - {RT Scan}';

function stored(
	id: number,
	timestamp: string,
	story: string,
	glossary: string[],
	extra: Partial<SstRecord> = {},
): SstRecord {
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
		...extra,
	};
}

const addedOf = (record: ShownRecord): readonly string[] =>
	(record.displayAdded ?? []).map((at) => record.glossary[at]);

describe('D34: the normal xPip row of an RT Scan pair reads fail RT (user 2026-12-07)', () => {
	it('pbtc 7 Oct 07:08 (trading day 6-7 Oct): the pink row fails, the AQH row passes, then its RTQ', () => {
		const [pink, zero] = recordsOfPair(
			REAL_RT_PAIRS.find(
				(pair) => pair.pair === 'poly-btcusd' && pair.ts.startsWith('2026-10-07 07:08'),
			) as RealRtPair,
			0,
		);
		const out = rtScanOnZeroSp([pink, zero]);
		expect(out[0]).toMatchObject({
			story_action: 'RT pink normal xPip #Set=2',
			status: 'None',
			aq_num: 2.5,
			glossary: [FAIL],
		});
		expect(addedOf(out[0])).toEqual([FAIL]);
		expect(out[1]).toMatchObject({
			story_action: 'nP-0SP AQH xPip',
			glossary: ['pass RT - {RT Scan}', 'fail RTQ - {nonP-0SP.RTQ}'],
		});
		expect(out[1].displayAdded).toBeUndefined();
		expect(tradingDayOf(Date.parse(pink.timestamp))).toBe('2026-10-07');
	});

	it('keeps the non-chain entries of the normal row; the chain entries (btSP, IQ, ...) are moved to the AQH row (D38)', () => {
		const pink = stored(1, '2026-09-02T04:56:00+00:00', 'RT pink normal xPip #Set=1', [
			'pass RT - {RT Scan}',
			'fail btSP - {AQH.btSP-1a}',
			'fail IQ - {IQ}',
		]);
		const zero = stored(2, pink.timestamp, 'nP-0SP AQH xPip', [
			'pass RTQ - {nonP-0SP.RTQ-3or3}',
		]);
		const out = rtScanOnZeroSp([pink, zero]);
		// D38 (2026-12-09): moved, not listed on the normal row; one marker holds the stored text
		expect(out[0].glossary).toEqual([FAIL]);
		expect(out[0].displayMoved).toEqual({
			at: 1,
			entries: ['fail btSP - {AQH.btSP-1a}', 'fail IQ - {IQ}'],
		});
		expect(addedOf(out[0])).toEqual([FAIL]);
		// D37 (2026-12-08): the chain entries of the normal row are also displayed on the AQH row, after its RTQ
		expect(out[1].glossary).toEqual([
			'pass RT - {RT Scan}',
			'pass RTQ - {nonP-0SP.RTQ-3or3}',
			'fail btSP - {AQH.btSP-1a}',
			'fail IQ - {IQ}',
		]);
	});

	it('(b) a stored fail RT: both rows read fail, the normal row copy is a display entry', () => {
		const pink = stored(1, '2026-09-06T03:02:00+00:00', 'RT pink normal xPip #Set=1', [FAIL]);
		const zero = stored(2, pink.timestamp, 'nP-0SP AQH xPip', ['fail RTQ - {nonP-0SP.RTQ}']);
		const out = rtScanOnZeroSp([pink, zero]);
		expect(out[0].glossary).toEqual([FAIL]);
		expect(addedOf(out[0])).toEqual([FAIL]);
		expect(out[1].glossary).toEqual([FAIL, 'fail RTQ - {nonP-0SP.RTQ}']);
	});

	it('(c) Blue VA2: the AQH row already holds the pass, the empty normal row shows fail RT', () => {
		const blue = stored(1, '2026-09-18T02:17:00+00:00', 'RT Blue VA2 normal xPip #Set=1', [], {
			aq_num: 2.1,
		});
		const zero = stored(2, blue.timestamp, 'nP-0SP AQH xPip', [
			'pass RT - {RT Scan}',
			'fail RTQ - {nonP-0SP.RTQ}',
		]);
		const out = rtScanOnZeroSp([blue, zero]);
		expect(out[0].glossary).toEqual([FAIL]);
		expect(addedOf(out[0])).toEqual([FAIL]);
		expect(out[0].aq_num).toBe(2.1);
		expect(out[1]).toBe(zero);
	});

	it('(d) no pair: a lone normal row, 1SP rows, trigger rows and non-RT rows stay as stored', () => {
		const lone = stored(1, '2026-09-01T06:16:00+00:00', 'RT pink normal xPip #Set=1', [
			'pass RT - {RT Scan}',
		]);
		const loneBlue = stored(
			2,
			'2026-09-01T06:20:00+00:00',
			'RT Blue VA2 normal xPip #Set=1',
			[],
		);
		const oneSp = stored(3, '2026-09-01T07:00:00+00:00', 'nP-1SP AQH xPip', [
			'pass RT - {RT Scan}',
			'fail RTQ - {nonP-1SP.RTQ}',
		]);
		const trigger = stored(
			4,
			'2026-09-01T08:00:00+00:00',
			'RT pink normal xPip turn eGVA trigger',
			['pass RT - {RT Scan}'],
		);
		const triggerZero = stored(5, trigger.timestamp, 'nP-0SP AQH xPip', [
			'fail RTQ - {nonP-0SP.RTQ}',
		]);
		const pinkNoZero = stored(6, '2026-09-01T09:00:00+00:00', 'RT pink normal xPip #Set=1', []);
		const zeroOwn = stored(7, pinkNoZero.timestamp, 'nP-0SP AQH xPip', [
			'pass RT - {RT Scan}',
			'fail RTQ - {nonP-0SP.RTQ}',
		]);
		const zeroNoRtq = stored(8, '2026-09-01T10:00:00+00:00', 'nP-0SP AQH xPip', [
			'pass RT - {RT Scan}',
		]);
		const blueNoRtq = stored(9, zeroNoRtq.timestamp, 'RT Blue VA2 normal xPip #Set=1', []);
		const input = [
			lone,
			loneBlue,
			oneSp,
			trigger,
			triggerZero,
			pinkNoZero,
			zeroOwn,
			zeroNoRtq,
			blueNoRtq,
		];
		const out = rtScanOnZeroSp(input);
		const changed = out.filter((record, index) => record !== input[index]);
		// pinkNoZero + zeroOwn is a real (c)-shape pair (empty normal row, own pass on the AQH row).
		expect(changed.map((record) => record.id)).toEqual([6]);
		expect(out[5].glossary).toEqual([FAIL]);
		for (const index of [0, 1, 2, 3, 4, 6, 7, 8]) expect(out[index]).toEqual(input[index]);
	});

	it('does not change the input records and keeps length and order', () => {
		const pair = REAL_RT_PAIRS[0];
		const input = recordsOfPair(pair, 0);
		const snapshot = JSON.stringify(input);
		const out = rtScanOnZeroSp(input);
		expect(JSON.stringify(input)).toBe(snapshot);
		expect(out.map((record) => record.id)).toEqual(input.map((record) => record.id));
	});

	it('covers the 64 real pairs: 36 in Sept, 28 in Oct; every normal row fails, every AQH row holds the pass', () => {
		expect(REAL_RT_PAIRS.filter((pair) => pair.set === 'sept')).toHaveLength(36);
		expect(REAL_RT_PAIRS.filter((pair) => pair.set === 'oct')).toHaveLength(28);
		expect(REAL_RT_PAIRS.filter((pair) => pair.shape === 'aqh-own')).toHaveLength(3);
		REAL_RT_PAIRS.forEach((pair, index) => {
			const input = recordsOfPair(pair, index);
			const [normal, zero] = rtScanOnZeroSp(input);
			const label = `${pair.pair} ${pair.ts}`;
			const storedVerdict = pair.shape === 'moved' ? pair.normal[0] : pair.zero[0];
			// the normal row: the RT Scan entry reads fail, every other stored entry keeps its place, except the chain
			// entries after the RT Scan (D38: moved to the AQH row, listed in displayMoved)
			const rest = pair.normal.filter((entry) => !entry.includes('{RT Scan}'));
			const chainOnly = rest.filter((entry) =>
				/ (?:btSP|atSP|interrupt|IQ|InV) - /.test(entry),
			);
			expect(normal.glossary, label).toEqual([
				FAIL,
				...rest.filter((entry) => !chainOnly.includes(entry)),
			]);
			expect(normal.displayMoved?.entries ?? [], label).toEqual(chainOnly);
			expect(addedOf(normal), label).toEqual([FAIL]);
			expect(normal.story_action, label).toBe(pair.story);
			expect(normal.status, label).toBe(pair.status);
			expect(normal.aq_num, label).toBe(Number(pair.aq));
			// the AQH row: the stored verdict of the candidate, then its RTQ, then (D37) the displayed chain entries
			const zeroRest = pair.zero.filter((entry) => !entry.includes('{RT Scan}'));
			const copies = (zero.displayCopied ?? []).map((at) => zero.glossary[at]);
			expect(zero.glossary, label).toEqual([storedVerdict, ...zeroRest, ...copies]);
			expect(copies, label).toEqual(
				rest.filter((entry) => / (?:btSP|atSP|interrupt|IQ|InV) - /.test(entry)),
			);
			expect(zero.displayAdded, label).toBeUndefined();
		});
	});

	it('the Set Story view shows it, search matches it, the CSV export keeps the stored glossary', () => {
		const pair = REAL_RT_PAIRS.find(
			(entry) => entry.pair === 'poly-btcusd' && entry.ts.startsWith('2026-10-07 07:08'),
		) as RealRtPair;
		const records = recordsOfPair(pair, 0);
		const charts = toSetStoryCharts({
			success: true,
			pairs_count: 1,
			data: [{ pair: 'poly-btcusd', zone: 'Zone 1', status: null, count: 2, records }],
		});
		const filters = { q: '', statuses: [], chart: 'all' as const };
		const input = { charts, day: '2026-10-07', hiddenCharts: [], dir: 'asc' as const };
		const rows =
			buildDayView({ ...input, filters }).sections.find(
				(section) => section.chartLabel === 'pbtc',
			)?.rows ?? [];
		expect(rows.map((row) => row.record.glossary)).toEqual([
			[FAIL],
			['pass RT - {RT Scan}', 'fail RTQ - {nonP-0SP.RTQ}'],
		]);
		const search = buildDayView({ ...input, filters: { ...filters, q: 'RT Scan' } });
		expect(search.merged.map((row) => row.record.id)).toEqual([100_000, 100_001]);
		const csv = buildSetStoryCsv(
			storedVisibleCharts(buildDayView({ ...input, filters })),
			'2026-10-07',
		);
		const pinkLine = csv
			.split('\n')
			.find((line) => line.includes('RT pink normal xPip #Set=2'));
		expect(pinkLine).toContain('pass RT - {RT Scan}');
		expect(pinkLine).not.toContain(FAIL);
	});
});
