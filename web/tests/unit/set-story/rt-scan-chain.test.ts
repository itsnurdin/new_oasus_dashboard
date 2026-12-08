import { describe, expect, it } from 'vitest';
import { buildSetStoryCsv, csvCell } from '@/app/(dashboard)/set-story/_lib/csv';
import { recordMatches, type VisibleChart } from '@/app/(dashboard)/set-story/_lib/filters';
import { rtScanOnZeroSp, type ShownRecord } from '@/app/(dashboard)/set-story/_lib/rt-scan';
import { computeKpis, computeStats } from '@/app/(dashboard)/set-story/_lib/stats';
import { buildDayView, storedVisibleCharts } from '@/app/(dashboard)/set-story/_lib/view-model';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import type { SetStoryChart } from '@/types/sst';
import { REAL_RT_PAIRS, type RealRtPair, recordsOfPair } from '../lib/rt-scan-pairs';

/**
 * D37 (operator 2026-12-08, D-4b / D-4c): on a split pair (pink `RT ... normal xPip` row + `nP-0SP AQH xPip` row, D34) the
 * chain entries of the pink row after the RT Scan (btSP / atSP / interrupt / IQ / InV, stored order) are DISPLAYED on the
 * AQH row right after its RTQ, and the status of the pair is displayed there as a badge. Display only: stored values
 * (search, status filter, CSV, KPI, TSP counts) do not change. D38 (2026-12-09) amends the pink row from copy to move
 * (rt-scan-moved.test.ts); the AQH side pinned below is unchanged.
 * Lucid block of the pink rows: stage4_singlestory.md group_51 / 5YxYiNszdAbC (the btSP / IQ chain of the pink normal xPip).
 * Real pairs: chain_report TABLE 1 (Sept 10) and TABLE 2 (Oct 10).
 */
const CHAIN = / (?:btSP|atSP|interrupt|IQ|InV) - /;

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

const textsOf = (record: ShownRecord, at: readonly number[] | undefined): string[] =>
	(at ?? []).map((index) => record.glossary[index]);

/** The chain entries a pair's pink row stores after its RT Scan (independent of the implementation). */
function chainOf(pair: RealRtPair): string[] {
	const scanAt = pair.normal.findIndex((entry) => entry.includes('{RT Scan}'));
	return pair.normal.filter((entry, at) => at > scanAt && CHAIN.test(entry));
}

const WITH_CHAIN = REAL_RT_PAIRS.filter((pair) => chainOf(pair).length > 0);

describe('D37: the 64 real pairs (chain_report TABLE 1 + TABLE 2)', () => {
	it('exactly 20 pairs carry a chain entry (Sept 10, Oct 10); status badge pairs are the same 20', () => {
		expect(WITH_CHAIN.filter((pair) => pair.set === 'sept')).toHaveLength(10);
		expect(WITH_CHAIN.filter((pair) => pair.set === 'oct')).toHaveLength(10);
		const withStatus = REAL_RT_PAIRS.filter((pair) => pair.status !== 'None');
		expect(withStatus).toHaveLength(20);
		expect(withStatus.every((pair) => chainOf(pair).length > 0)).toBe(true);
	});

	it('each of the 20: the AQH row reads RT -> RTQ -> the chain entries in stored order; display marks and status are set', () => {
		REAL_RT_PAIRS.forEach((pair, index) => {
			const label = `${pair.pair} ${pair.ts}`;
			const [normal, zero] = rtScanOnZeroSp(recordsOfPair(pair, index));
			const chain = chainOf(pair);
			const verdict = pair.shape === 'moved' ? pair.normal[0] : pair.zero[0];
			const zeroRest = pair.zero.filter((entry) => !entry.includes('{RT Scan}'));
			// real AQH rows hold the RTQ only, so the chain entries come right after it
			expect(zero.glossary, label).toEqual([verdict, ...zeroRest, ...chain]);
			expect(textsOf(zero, zero.displayCopied), label).toEqual(chain);
			expect(zero.displayStatus, label).toBe(
				pair.status === 'None' ? undefined : pair.status,
			);
			expect(zero.displayFrom, label).toBe(chain.length > 0 ? pair.story : undefined);
			// the stored status of the AQH row is untouched
			expect(zero.status, label).toBe('None');
			// D38 (2026-12-09): the pink row lists only its non-chain entries (the chain entries are moved to the AQH
			// row, one marker holds their stored text) and carries no D37 field
			const scanAt = pair.normal.findIndex((entry) => entry.includes('{RT Scan}'));
			const rest = pair.normal.filter(
				(entry, at) => !entry.includes('{RT Scan}') && !(at > scanAt && CHAIN.test(entry)),
			);
			expect(normal.glossary, label).toEqual(['fail RT - {RT Scan}', ...rest]);
			expect(normal.displayMoved?.entries ?? [], label).toEqual(chain);
			expect(normal.status, label).toBe(pair.status);
			expect(normal.displayCopied, label).toBeUndefined();
			expect(normal.displayStatus, label).toBeUndefined();
		});
	});

	it('a pair without chain entry and without status is shown exactly as before D37', () => {
		const plain = REAL_RT_PAIRS.findIndex((pair) => chainOf(pair).length === 0);
		const pair = REAL_RT_PAIRS[plain];
		const [, zero] = rtScanOnZeroSp(recordsOfPair(pair, plain));
		expect(zero.displayCopied).toBeUndefined();
		expect(zero.displayStatus).toBeUndefined();
		expect(zero.displayFrom).toBeUndefined();
	});

	it('peth 6 Sep 04:06 (golden g2-17): RT, RTQ-3or3, then btSP-2 and interrupt, status #tSP-2', () => {
		const pair = REAL_RT_PAIRS.find(
			(entry) =>
				entry.pair === 'poly-ethusd' &&
				entry.ts.startsWith('2026-09-06 04:06') &&
				entry.status === '#tSP-2',
		) as RealRtPair;
		const [, zero] = rtScanOnZeroSp(recordsOfPair(pair, 0));
		expect(zero.glossary).toEqual([
			'pass RT - {RT Scan}',
			'pass RTQ - {nonP-0SP.RTQ-3or3}',
			'pass btSP - {AQH.btSP-2}',
			'pass interrupt - {SVA.3-1regSVA}',
		]);
		expect(zero.displayStatus).toBe('#tSP-2');
	});

	it('abtc 6 Sep 01:21 (golden g2-05): fail btSP and fail IQ are shown, status #isoeGVA', () => {
		const pair = REAL_RT_PAIRS.find(
			(entry) => entry.ts.startsWith('2026-09-06 01:21') && entry.status === '#isoeGVA',
		) as RealRtPair;
		const [, zero] = rtScanOnZeroSp(recordsOfPair(pair, 0));
		expect(zero.glossary.slice(1)).toEqual([
			expect.stringContaining(' RTQ - '),
			'fail btSP - {AQH.btSP-1a}',
			'fail IQ - {InV-Qual.1}',
		]);
		expect(zero.displayStatus).toBe('#isoeGVA');
	});
});

describe('D37: synthetic shapes', () => {
	const T = '2026-10-14T03:46:00+00:00';

	it('fxeth 14 Oct 03:46 after the C fix (AMB-161): pass btSP - {AQH.btSP-2aSVyes} is displayed after the RTQ', () => {
		const pink = stored(
			1,
			T,
			'RT pink normal xPip #Set=1',
			['pass RT - {RT Scan}', 'pass btSP - {AQH.btSP-2aSVyes}'],
			{ status: '#tSP-3', aq_num: 2.1 },
		);
		const zero = stored(2, T, 'nP-0SP AQH xPip', ['pass RTQ - {nonP-0SP.RTQ-3or3}']);
		const out = rtScanOnZeroSp([pink, zero]);
		expect(out[1].glossary).toEqual([
			'pass RT - {RT Scan}',
			'pass RTQ - {nonP-0SP.RTQ-3or3}',
			'pass btSP - {AQH.btSP-2aSVyes}',
		]);
		expect(out[1].displayCopied).toEqual([2]);
		expect(out[1].displayStatus).toBe('#tSP-3');
		// D38: moved off the normal row, one marker holds the stored text
		expect(out[0].glossary).toEqual(['fail RT - {RT Scan}']);
		expect(out[0].displayMoved).toEqual({ at: 1, entries: ['pass btSP - {AQH.btSP-2aSVyes}'] });
	});

	it('copies atSP, interrupt, IQ and InV entries in stored order; other entries stay on the pink row only', () => {
		const pink = stored(1, T, 'RT pink normal xPip #Set=1', [
			'pass RT - {RT Scan}',
			'pass btSP - {AQH.btSP-1a}',
			'pass atSP - {AQH.atSP-1}',
			'{MaxCap +1.2}',
			'fail IQ - {InV-Qual.1}',
			'pass InV - {InV.nonP-1SP.AQH}',
			'pass interrupt - {SVA.3-1regSVA}',
			'pass eGVA - {eGVA.1}',
		]);
		const zero = stored(2, T, 'nP-0SP AQH xPip', [
			'pass Gate - {nonP-0SP.RTQ-2}',
			'fail RTQ - {nonP-0SP.RTQ-2}',
		]);
		const out = rtScanOnZeroSp([pink, zero]);
		expect(out[1].glossary).toEqual([
			'pass RT - {RT Scan}',
			'pass Gate - {nonP-0SP.RTQ-2}',
			'fail RTQ - {nonP-0SP.RTQ-2}',
			'pass btSP - {AQH.btSP-1a}',
			'pass atSP - {AQH.atSP-1}',
			'fail IQ - {InV-Qual.1}',
			'pass InV - {InV.nonP-1SP.AQH}',
			'pass interrupt - {SVA.3-1regSVA}',
		]);
		// D38: MaxCap and eGVA entries stay on the normal row (rt-scan-moved.test.ts pins the moved ones)
		expect(out[0].glossary).toContain('{MaxCap +1.2}');
		expect(out[0].glossary).toContain('pass eGVA - {eGVA.1}');
	});

	it('an entry stored before the RT Scan entry is not a chain entry of the scan', () => {
		const pink = stored(1, T, 'RT pink normal xPip #Set=1', [
			'pass btSP - {before}',
			'pass RT - {RT Scan}',
			'pass btSP - {after}',
		]);
		const zero = stored(2, T, 'nP-0SP AQH xPip', ['pass RTQ - {nonP-0SP.RTQ}']);
		expect(rtScanOnZeroSp([pink, zero])[1].glossary).toEqual([
			'pass RT - {RT Scan}',
			'pass RTQ - {nonP-0SP.RTQ}',
			'pass btSP - {after}',
		]);
	});

	it('Blue VA2 own pair (RT stored on the AQH row): the chain of the Blue row is shown after the AQH RTQ', () => {
		const blue = stored(1, T, 'RT Blue VA2 normal xPip #Set=2', ['fail btSP - {VA2.btSP-1}'], {
			status: '#isoeGVA',
		});
		const zero = stored(2, T, 'nP-0SP AQH xPip', [
			'pass RT - {RT Scan}',
			'fail RTQ - {nonP-0SP.RTQ}',
		]);
		const out = rtScanOnZeroSp([blue, zero]);
		expect(out[1].glossary).toEqual([
			'pass RT - {RT Scan}',
			'fail RTQ - {nonP-0SP.RTQ}',
			'fail btSP - {VA2.btSP-1}',
		]);
		expect(out[1].displayCopied).toEqual([2]);
		expect(out[1].displayStatus).toBe('#isoeGVA');
		// D38: the Blue chain entry is moved off the normal row
		expect(out[0].glossary).toEqual(['fail RT - {RT Scan}']);
		expect(out[0].displayMoved).toEqual({ at: 1, entries: ['fail btSP - {VA2.btSP-1}'] });
	});

	it('an empty Blue VA2 own pair copies nothing and shows no status', () => {
		const blue = stored(1, T, 'RT Blue VA2 normal xPip #Set=2', []);
		const zero = stored(2, T, 'nP-0SP AQH xPip', [
			'pass RT - {RT Scan}',
			'fail RTQ - {nonP-0SP.RTQ}',
		]);
		const out = rtScanOnZeroSp([blue, zero]);
		expect(out[1]).toBe(zero);
	});

	it('an AQH row with its own tokens keeps them: the copies go right after its last RTQ, stored tokens stay in order', () => {
		const pink = stored(
			1,
			T,
			'RT pink normal xPip #Set=1',
			['pass RT - {RT Scan}', 'fail btSP - {AQH.btSP-3}'],
			{
				status: '#tSP-2 #shadowVoid',
			},
		);
		const zero = stored(
			2,
			T,
			'nP-0SP AQH xPip',
			['pass Gate - {nonP-0SP.RTQ-2}', 'fail RTQ - {nonP-0SP.RTQ-2}', 'pass IQ - {own}'],
			{ status: '#shadowVoid' },
		);
		const out = rtScanOnZeroSp([pink, zero]);
		expect(out[1].glossary).toEqual([
			'pass RT - {RT Scan}',
			'pass Gate - {nonP-0SP.RTQ-2}',
			'fail RTQ - {nonP-0SP.RTQ-2}',
			'fail btSP - {AQH.btSP-3}',
			'pass IQ - {own}',
		]);
		expect(out[1].displayCopied).toEqual([3]);
		// the AQH row stores #shadowVoid already: only the token it lacks is displayed
		expect(out[1].displayStatus).toBe('#tSP-2');
		expect(out[1].status).toBe('#shadowVoid');
	});

	it('an AQH row with two Gate/RTQ rounds: the copies go after the LAST RTQ, not the first', () => {
		const pink = stored(1, T, 'RT pink normal xPip #Set=1', [
			'pass RT - {RT Scan}',
			'pass btSP - {AQH.btSP-1a}',
			'fail IQ - {InV-Qual.1}',
		]);
		const zero = stored(2, T, 'nP-0SP AQH xPip', [
			'pass Gate - {nonP-0SP.RTQ-1}',
			'fail RTQ - {nonP-0SP.RTQ-1}',
			'pass Gate - {nonP-0SP.RTQ-2}',
			'fail RTQ - {nonP-0SP.RTQ-2}',
		]);
		const out = rtScanOnZeroSp([pink, zero]);
		expect(out[1].glossary).toEqual([
			'pass RT - {RT Scan}',
			'pass Gate - {nonP-0SP.RTQ-1}',
			'fail RTQ - {nonP-0SP.RTQ-1}',
			'pass Gate - {nonP-0SP.RTQ-2}',
			'fail RTQ - {nonP-0SP.RTQ-2}',
			'pass btSP - {AQH.btSP-1a}',
			'fail IQ - {InV-Qual.1}',
		]);
		expect(out[1].displayCopied).toEqual([5, 6]);
		expect(textsOf(out[1], out[1].displayCopied)).toEqual([
			'pass btSP - {AQH.btSP-1a}',
			'fail IQ - {InV-Qual.1}',
		]);
	});

	it('a status only pair (no chain entry) still shows the status badge on the AQH row', () => {
		const pink = stored(1, T, 'RT pink normal xPip #Set=1', ['pass RT - {RT Scan}'], {
			status: '#iSP',
		});
		const zero = stored(2, T, 'nP-0SP AQH xPip', ['pass RTQ - {nonP-0SP.RTQ}']);
		const out = rtScanOnZeroSp([pink, zero]);
		expect(out[1].displayStatus).toBe('#iSP');
		expect(out[1].displayCopied).toBeUndefined();
		expect(out[1].glossary).toEqual(['pass RT - {RT Scan}', 'pass RTQ - {nonP-0SP.RTQ}']);
	});

	it('does not change the input records, keeps length and order, and leaves non-pairs alone', () => {
		const pink = stored(
			1,
			T,
			'RT pink normal xPip #Set=1',
			['pass RT - {RT Scan}', 'pass btSP - {neutral}'],
			{
				status: '#tSP-1',
			},
		);
		const zero = stored(2, T, 'nP-0SP AQH xPip', ['pass RTQ - {nonP-0SP.RTQ}']);
		const lone = stored(
			3,
			'2026-10-14T05:00:00+00:00',
			'RT pink normal xPip #Set=2',
			['pass RT - {RT Scan}', 'pass btSP - {neutral}'],
			{ status: '#tSP-2' },
		);
		const input = [pink, zero, lone];
		const snapshot = JSON.stringify(input);
		const out = rtScanOnZeroSp(input);
		expect(JSON.stringify(input)).toBe(snapshot);
		expect(out.map((record) => record.id)).toEqual([1, 2, 3]);
		expect(out[2]).toBe(lone);
	});
});

describe('D37: stored values stay stored (search, status filter, CSV, KPI, TSP counts)', () => {
	const T = '2026-10-14T03:46:00+00:00';
	const pink = stored(
		10,
		T,
		'RT pink normal xPip #Set=1',
		['pass RT - {RT Scan}', 'pass btSP - {AQH.btSP-2aSVyes}'],
		{ status: '#tSP-3', aq_num: 2.1 },
	);
	const zero = stored(11, T, 'nP-0SP AQH xPip', ['pass RTQ - {nonP-0SP.RTQ-3or3}']);
	const charts = toSetStoryCharts({
		success: true,
		pairs_count: 1,
		data: [
			{
				pair: 'amarket-ethusd',
				zone: 'Zone 1',
				status: null,
				count: 2,
				records: [pink, zero],
			},
		],
	});
	const base = { charts, day: '2026-10-13', hiddenCharts: [], dir: 'asc' as const };
	const none = { q: '', statuses: [], chart: 'all' as const };
	const idsOf = (filters: Parameters<typeof buildDayView>[0]['filters']): number[] =>
		buildDayView({ ...base, filters }).merged.map((row) => row.record.id);

	it('the page rows carry the display fields', () => {
		const rows = buildDayView({ ...base, filters: none }).merged;
		expect(rows.map((row) => row.record.id)).toEqual([10, 11]);
		expect(rows[1].record.displayStatus).toBe('#tSP-3');
		expect(textsOf(rows[1].record, rows[1].record.displayCopied)).toEqual([
			'pass btSP - {AQH.btSP-2aSVyes}',
		]);
	});

	it('search reads the stored text: the copied entry finds the pink row only, an RTQ search finds the AQH row', () => {
		expect(idsOf({ ...none, q: 'AQH.btSP-2aSVyes' })).toEqual([10]);
		expect(idsOf({ ...none, q: 'btSP' })).toEqual([10]);
		expect(idsOf({ ...none, q: '#tSP-3' })).toEqual([10]);
		expect(idsOf({ ...none, q: 'RTQ-3or3' })).toEqual([11]);
		const shown = rtScanOnZeroSp([pink, zero]);
		expect(recordMatches(shown[1], { ...none, q: 'btSP' })).toBe(false);
		expect(recordMatches(shown[0], { ...none, q: 'btSP' })).toBe(true);
	});

	it('the status filter and "with status" read the stored status: the AQH row never matches #tSP-3', () => {
		expect(idsOf({ ...none, statuses: ['tsp'] })).toEqual([10]);
		expect(idsOf({ ...none, withStatus: true })).toEqual([10]);
		expect(idsOf({ ...none, statuses: ['none'] })).toEqual([11]);
	});

	it('the CSV (built from the page view) keeps the stored glossary and status of both rows', () => {
		const view = buildDayView({ ...base, filters: none });
		// the page view DOES show the copy and the badge, the export must not
		expect(view.merged[1].record.glossary).toContain('pass btSP - {AQH.btSP-2aSVyes}');
		const csv = buildSetStoryCsv(storedVisibleCharts(view), '2026-10-13');
		const zeroLine = csv
			.split('\r\n')
			.find((line) => line.includes('nP-0SP AQH xPip')) as string;
		expect(zeroLine).toContain('pass RTQ - {nonP-0SP.RTQ-3or3}');
		expect(zeroLine).not.toContain('btSP');
		expect(zeroLine).not.toContain('#tSP-3');
		const pinkLine = csv
			.split('\r\n')
			.find((line) => line.includes('RT pink normal xPip')) as string;
		expect(pinkLine).toContain('pass RT - {RT Scan} | pass btSP - {AQH.btSP-2aSVyes}');
		expect(pinkLine).not.toContain('fail RT - {RT Scan}');
		expect(pinkLine).toContain('#tSP-3');
	});

	it('the export keeps the row filter and order and hands out the stored record objects', () => {
		const withRecords = (list: readonly VisibleChart[]) =>
			list.find((item) => item.entry.records.length > 0);
		const storedRecords = withRecords(
			storedVisibleCharts(buildDayView({ ...base, filters: none })),
		)?.entry.records as readonly SstRecord[];
		const expectIds: [typeof none, number[]][] = [
			[none, [10, 11]],
			[{ ...none, q: 'btSP' }, [10]],
			[{ ...none, q: 'RTQ-3or3' }, [11]],
		];
		for (const [filters, ids] of expectIds) {
			const exported = storedVisibleCharts(buildDayView({ ...base, filters }));
			const records = withRecords(exported)?.records ?? [];
			expect(records.map((record) => record.id)).toEqual(ids);
			for (const record of records) {
				expect(record).toBe(storedRecords.find((entry) => entry.id === record.id));
			}
		}
	});

	it('a hidden chart is left out of the export', () => {
		const hidden = buildDayView({ ...base, filters: none, hiddenCharts: ['aeth'] });
		const section = hidden.sections.find((entry) => entry.chartLabel === 'aeth');
		expect(section?.state).toBe('hidden');
		expect(storedVisibleCharts(hidden).some((item) => item.entry.chart?.id === 'aeth')).toBe(
			false,
		);
	});

	it('the status counts and the KPI tiles read the stored records: one tSP, one active row', () => {
		expect(computeStats(charts).byClass.tsp).toBe(1);
		expect(computeStats(charts).byClass.none).toBe(1);
		const kpis = computeKpis(charts, 2, '2026-10-13');
		expect(kpis.total).toBe(2);
		expect(kpis.active).toBe(1);
	});
});

describe('D37: the CSV of the 64 real pairs is the stored text on both rows (page path: buildDayView -> CSV)', () => {
	const wire = (pair: RealRtPair, records: SstRecord[]) => ({
		success: true as const,
		pairs_count: 1,
		data: [{ pair: pair.pair, zone: 'Zone 1', status: null, count: 2, records }],
	});
	const csvOf = (pair: RealRtPair, index: number) => {
		const records = recordsOfPair(pair, index);
		const charts = toSetStoryCharts(wire(pair, records));
		const view = buildDayView({
			charts,
			day: pair.ts.slice(0, 10),
			filters: { q: '', statuses: [], chart: 'all' },
			hiddenCharts: [],
			dir: 'asc',
		});
		const lines = buildSetStoryCsv(storedVisibleCharts(view), pair.ts.slice(0, 10))
			.trimEnd()
			.split('\r\n')
			.slice(1);
		return { view, lines, records };
	};

	it('a Sept pair with chain and status: the page shows the copy and the badge, the CSV does not', () => {
		const index = REAL_RT_PAIRS.findIndex(
			(pair) => pair.set === 'sept' && chainOf(pair).length > 0 && pair.status !== 'None',
		);
		const pair = REAL_RT_PAIRS[index];
		const { view, lines } = csvOf(pair, index);
		const shownZero = view.merged[1].record;
		expect(shownZero.displayCopied).toHaveLength(chainOf(pair).length);
		expect(shownZero.displayStatus).toBe(pair.status);
		expect(lines).toHaveLength(2);
		const [normalLine, zeroLine] = lines;
		expect(normalLine).toContain(csvCell(pair.normal.join(' | ')));
		expect(normalLine).not.toContain('fail RT - {RT Scan}');
		expect(normalLine).toContain(pair.status);
		expect(zeroLine).toContain(csvCell(pair.zero.join(' | ')));
		for (const entry of chainOf(pair)) expect(zeroLine).not.toContain(entry);
		expect(zeroLine).not.toContain(pair.status);
	});

	it('every pair: the CSV equals the one built straight from the stored records (stored glossary and status)', () => {
		REAL_RT_PAIRS.forEach((pair, index) => {
			const { lines, records } = csvOf(pair, index);
			const reference = buildSetStoryCsv(
				[
					{
						entry: toSetStoryCharts(wire(pair, records)).find(
							(chart) => chart.records.length > 0,
						) as SetStoryChart,
						records,
					},
				],
				pair.ts.slice(0, 10),
			)
				.trimEnd()
				.split('\r\n')
				.slice(1);
			expect(lines, pair.ts).toEqual(reference);
			expect(lines[1], pair.ts).toContain(',None,');
		});
	});
});
