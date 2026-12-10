import { describe, expect, it } from 'vitest';
import { buildSetStoryCsv } from '@/app/(dashboard)/set-story/_lib/csv';
import { recordMatches } from '@/app/(dashboard)/set-story/_lib/filters';
import { FAIL_RT_SCAN, rtScanOnZeroSp } from '@/app/(dashboard)/set-story/_lib/rt-scan';
import { buildDayView, storedVisibleCharts } from '@/app/(dashboard)/set-story/_lib/view-model';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import { REAL_RT_PAIRS, recordsOfPair } from '../lib/rt-scan-pairs';

/**
 * D38 (operator 2026-12-09, "kenapa normal xpip masih ada pass btsp"): on a split pair the chain entries that D37 copies to
 * the AQH row (btSP / atSP / interrupt / IQ / InV after the RT Scan entry) are MOVED there for display: the normal xPip
 * row lists only its remaining entries plus ONE `moved` marker where the first moved entry stood. Stored values stay
 * stored: search, CSV, status, TSP counts read the stored record.
 */
const CHAIN = / (?:btSP|atSP|interrupt|IQ|InV) - /;
const T = '2026-10-14T03:46:00+00:00';

function stored(
	id: number,
	story: string,
	glossary: string[],
	extra: Partial<SstRecord> = {},
	timestamp = T,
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

const zeroRow = (glossary: string[] = ['pass RTQ - {nonP-0SP.RTQ-3or3}']) =>
	stored(2, 'nP-0SP AQH xPip', glossary);

describe('D38: the normal xPip row shows a moved marker instead of the chain entries', () => {
	it('fxeth 14 Oct 03:46: fail RT [display] + one marker; the btSP is not a glossary entry of the row', () => {
		const pink = stored(
			1,
			'RT pink normal xPip #Set=1',
			['pass RT - {RT Scan}', 'pass btSP - {AQH.btSP-2aSVyes}'],
			{ status: '#tSP-3', aq_num: 2.1 },
		);
		const out = rtScanOnZeroSp([pink, zeroRow()]);
		expect(out[0].glossary).toEqual([FAIL_RT_SCAN]);
		expect(out[0].displayAdded).toEqual([0]);
		expect(out[0].displayMoved).toEqual({ at: 1, entries: ['pass btSP - {AQH.btSP-2aSVyes}'] });
		// stored fields stay: status, aq_num, story
		expect(out[0].status).toBe('#tSP-3');
		expect(out[0].aq_num).toBe(2.1);
		// the AQH row keeps the D37 copy and the status badge
		expect(out[1].glossary).toEqual([
			'pass RT - {RT Scan}',
			'pass RTQ - {nonP-0SP.RTQ-3or3}',
			'pass btSP - {AQH.btSP-2aSVyes}',
		]);
		expect(out[1].displayCopied).toEqual([2]);
		expect(out[1].displayStatus).toBe('#tSP-3');
		expect(out[1].displayMoved).toBeUndefined();
	});

	it('every chain entry kind moves (btSP, atSP, interrupt, IQ, InV); MaxCap and eGVA entries stay', () => {
		const pink = stored(1, 'RT pink normal xPip #Set=1', [
			'pass RT - {RT Scan}',
			'pass btSP - {AQH.btSP-1a}',
			'pass atSP - {AQH.atSP-1}',
			'{MaxCap +1.2}',
			'fail IQ - {InV-Qual.1}',
			'pass InV - {InV.nonP-1SP.AQH}',
			'pass interrupt - {SVA.3-1regSVA}',
			'pass eGVA - {eGVA.1}',
		]);
		const out = rtScanOnZeroSp([
			pink,
			zeroRow(['pass Gate - {nonP-0SP.RTQ-2}', 'fail RTQ - {nonP-0SP.RTQ-2}']),
		]);
		expect(out[0].glossary).toEqual([FAIL_RT_SCAN, '{MaxCap +1.2}', 'pass eGVA - {eGVA.1}']);
		expect(out[0].displayAdded).toEqual([0]);
		// the marker stands where the FIRST moved entry stood (right after the RT Scan entry)
		expect(out[0].displayMoved).toEqual({
			at: 1,
			entries: [
				'pass btSP - {AQH.btSP-1a}',
				'pass atSP - {AQH.atSP-1}',
				'fail IQ - {InV-Qual.1}',
				'pass InV - {InV.nonP-1SP.AQH}',
				'pass interrupt - {SVA.3-1regSVA}',
			],
		});
		// the AQH copies are exactly the moved entries, in the same order
		const copies = (out[1].displayCopied ?? []).map((at) => out[1].glossary[at]);
		expect(copies).toEqual(out[0].displayMoved?.entries);
	});

	it('the marker stands at the position of the first moved entry when other entries come before it', () => {
		const pink = stored(1, 'RT pink normal xPip #Set=1', [
			'pass eGVA - {eGVA.1}',
			'pass RT - {RT Scan}',
			'{MaxCap +1.2}',
			'pass btSP - {x}',
			'pass eGVA - {eGVA.2}',
			'fail IQ - {y}',
		]);
		const out = rtScanOnZeroSp([pink, zeroRow()]);
		expect(out[0].glossary).toEqual([
			'pass eGVA - {eGVA.1}',
			FAIL_RT_SCAN,
			'{MaxCap +1.2}',
			'pass eGVA - {eGVA.2}',
		]);
		expect(out[0].displayAdded).toEqual([1]);
		expect(out[0].displayMoved).toEqual({
			at: 3,
			entries: ['pass btSP - {x}', 'fail IQ - {y}'],
		});
	});

	it('an entry stored before the RT Scan entry stays on the normal row (not a chain entry of the scan)', () => {
		const pink = stored(1, 'RT pink normal xPip #Set=1', [
			'pass btSP - {before}',
			'pass RT - {RT Scan}',
			'pass btSP - {after}',
		]);
		const out = rtScanOnZeroSp([pink, zeroRow(['pass RTQ - {nonP-0SP.RTQ}'])]);
		expect(out[0].glossary).toEqual(['pass btSP - {before}', FAIL_RT_SCAN]);
		expect(out[0].displayAdded).toEqual([1]);
		expect(out[0].displayMoved).toEqual({ at: 2, entries: ['pass btSP - {after}'] });
	});

	it('Blue VA2 own pair (RT stored on the AQH row): all chain entries move, fail RT leads', () => {
		const blue = stored(1, 'RT Blue VA2 normal xPip #Set=2', ['fail btSP - {VA2.btSP-1}'], {
			status: '#isoeGVA',
		});
		const zero = zeroRow(['pass RT - {RT Scan}', 'fail RTQ - {nonP-0SP.RTQ}']);
		const out = rtScanOnZeroSp([blue, zero]);
		expect(out[0].glossary).toEqual([FAIL_RT_SCAN]);
		expect(out[0].displayAdded).toEqual([0]);
		expect(out[0].displayMoved).toEqual({ at: 1, entries: ['fail btSP - {VA2.btSP-1}'] });
		expect(out[0].status).toBe('#isoeGVA');
		expect(out[1].displayCopied).toEqual([2]);
		expect(out[1].displayStatus).toBe('#isoeGVA');
	});

	it('a pair without a chain entry is byte-identical to D34/D37: no displayMoved key at all', () => {
		const pink = stored(
			1,
			'RT pink normal xPip #Set=1',
			['pass RT - {RT Scan}', '{MaxCap +1.2}'],
			{
				status: '#iSP',
			},
		);
		const out = rtScanOnZeroSp([pink, zeroRow()]);
		// D42: its status (#iSP) is displayed on the AQH row, so the normal row carries the status-moved flag
		expect(out[0]).toEqual({
			...pink,
			glossary: [FAIL_RT_SCAN, '{MaxCap +1.2}'],
			displayAdded: [0],
			displayStatusMoved: true,
		});
		expect('displayMoved' in out[0]).toBe(false);
		const blue = stored(3, 'RT Blue VA2 normal xPip #Set=2', []);
		const own = rtScanOnZeroSp([
			blue,
			zeroRow(['pass RT - {RT Scan}', 'fail RTQ - {nonP-0SP.RTQ}']),
		]);
		expect(own[0]).toEqual({ ...blue, glossary: [FAIL_RT_SCAN], displayAdded: [0] });
		expect('displayMoved' in own[0]).toBe(false);
	});

	it('does not change the input records; a lone normal row (no pair) keeps every stored entry', () => {
		const pink = stored(1, 'RT pink normal xPip #Set=1', [
			'pass RT - {RT Scan}',
			'pass btSP - {n}',
		]);
		const lone = stored(
			3,
			'RT pink normal xPip #Set=2',
			['pass RT - {RT Scan}', 'pass btSP - {n}'],
			{},
			'2026-10-14T05:00:00+00:00',
		);
		const input = [pink, zeroRow(), lone];
		const snapshot = JSON.stringify(input);
		const out = rtScanOnZeroSp(input);
		expect(JSON.stringify(input)).toBe(snapshot);
		expect(out[2]).toBe(lone);
	});
});

describe('D38: the 64 real pairs', () => {
	it('the normal row keeps its non-chain entries; shown entries + moved entries are the stored entries; the AQH copies equal the moved ones', () => {
		let withChain = 0;
		REAL_RT_PAIRS.forEach((pair, index) => {
			const label = `${pair.pair} ${pair.ts}`;
			const [normal, zero] = rtScanOnZeroSp(recordsOfPair(pair, index));
			const scanAt = pair.normal.findIndex((entry) => entry.includes('{RT Scan}'));
			const chain = pair.normal.filter((entry, at) => at > scanAt && CHAIN.test(entry));
			const rest = pair.normal.filter(
				(entry, at) => !entry.includes('{RT Scan}') && !(at > scanAt && CHAIN.test(entry)),
			);
			expect(normal.glossary, label).toEqual([FAIL_RT_SCAN, ...rest]);
			expect(normal.status, label).toBe(pair.status);
			if (chain.length === 0) {
				expect(normal.displayMoved, label).toBeUndefined();
				return;
			}
			withChain += 1;
			expect(normal.displayMoved?.entries, label).toEqual(chain);
			const copies = (zero.displayCopied ?? []).map((at) => zero.glossary[at]);
			expect(copies, label).toEqual(chain);
			// no visible glossary entry of the normal row is a chain entry
			expect(
				normal.glossary.some((entry) => CHAIN.test(entry)),
				label,
			).toBe(false);
		});
		expect(withChain).toBe(20);
	});
});

describe('D38: stored values stay stored (search, CSV, status filter)', () => {
	const pink = stored(
		10,
		'RT pink normal xPip #Set=1',
		['pass RT - {RT Scan}', 'pass btSP - {AQH.btSP-2aSVyes}'],
		{ status: '#tSP-3', aq_num: 2.1 },
	);
	const zero = stored(11, 'nP-0SP AQH xPip', ['pass RTQ - {nonP-0SP.RTQ-3or3}']);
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

	it('search for a moved token still finds the pair: the normal row (stored text), not the AQH copy', () => {
		expect(idsOf({ ...none, q: 'AQH.btSP-2aSVyes' })).toEqual([10]);
		expect(idsOf({ ...none, q: 'btSP' })).toEqual([10]);
		const shown = rtScanOnZeroSp([pink, zero]);
		expect(recordMatches(shown[0], { ...none, q: 'pass btSP - {AQH' })).toBe(true);
		expect(recordMatches(shown[1], { ...none, q: 'btSP' })).toBe(false);
		expect(idsOf({ ...none, q: 'RTQ-3or3' })).toEqual([11]);
	});

	it('the status filter and the CSV read the stored record: the stored btSP and status stay on the normal row', () => {
		expect(idsOf({ ...none, statuses: ['tsp'] })).toEqual([10]);
		const view = buildDayView({ ...base, filters: none });
		// the page row hides the entry (moved), the export does not
		expect(view.merged[0].record.glossary).not.toContain('pass btSP - {AQH.btSP-2aSVyes}');
		const csv = buildSetStoryCsv(storedVisibleCharts(view), '2026-10-13');
		const pinkLine = csv
			.split('\r\n')
			.find((line) => line.includes('RT pink normal xPip')) as string;
		expect(pinkLine).toContain('pass RT - {RT Scan} | pass btSP - {AQH.btSP-2aSVyes}');
		expect(pinkLine).not.toContain('fail RT - {RT Scan}');
		expect(pinkLine).toContain('#tSP-3');
		const zeroLine = csv
			.split('\r\n')
			.find((line) => line.includes('nP-0SP AQH xPip')) as string;
		expect(zeroLine).not.toContain('btSP');
	});
});
