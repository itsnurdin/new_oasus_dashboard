import { describe, expect, it } from 'vitest';
import {
	buildDayView,
	contextRefOf,
	dateSeparatorsNeeded,
	type FlatRecord,
	withDateSeparators,
} from '@/app/(dashboard)/set-story/_lib/view-model';
import type { ChartId } from '@/config/charts';
import { type SstRecord, sstGroupedSchema } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import { groupedDayFixtures, hasFixtures, readFixture } from './fixtures';

const NONE = { q: '', statuses: [], chart: 'all' as const };

function rec(id: number, timestamp: string, extra: Partial<SstRecord> = {}): SstRecord {
	return {
		id,
		timestamp,
		date: timestamp.slice(0, 10),
		story_action: `action-${id}`,
		type: null,
		detection_zone: null,
		status: 'None',
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary: [],
		...extra,
	};
}

describe('contextRefOf', () => {
	it('names chart, trading day and full ET date + time', () => {
		const ref = contextRefOf('fxeth', '2026-09-08', rec(1, '2026-09-08T02:55:00+00:00'));
		expect(ref.text).toBe('fxeth · 7-8 Sep · 2026-09-08 02:55 ET');
		expect(ref).toMatchObject({ chart: 'fxeth', day: '2026-09-08', time: '02:55' });
	});

	it('derives the trading day from the clock, not from the page day (17:00 rolls it)', () => {
		const ref = contextRefOf('peth', '2026-09-08', rec(1, '2026-09-08T17:00:00+00:00'));
		expect(ref.day).toBe('2026-09-09');
		expect(ref.text).toBe('peth · 8-9 Sep · 2026-09-08 17:00 ET');
	});

	it('keeps an unparseable time raw with a marker and falls back to the page day', () => {
		const ref = contextRefOf('peth', '2026-09-08', rec(1, 'garbage'));
		expect(ref.text).toBe('peth · 7-8 Sep · garbage (unparsed time)');
		expect(ref.day).toBe('2026-09-08');
	});
});

describe('contextRefOf zone (D-g, only a non-default zone is named)', () => {
	const ts = '2026-09-08T02:55:00+00:00';

	it('Zone 1 and no zone give the same bytes as before', () => {
		const plain = contextRefOf('fxeth', '2026-09-08', rec(1, ts)).text;
		expect(contextRefOf('fxeth', '2026-09-08', rec(1, ts), 'Zone 1').text).toBe(plain);
		expect(contextRefOf('fxeth', '2026-09-08', rec(1, ts), '').text).toBe(plain);
		expect(plain).toBe('fxeth · 7-8 Sep · 2026-09-08 02:55 ET');
	});

	it('names Zone 2, and any other zone verbatim', () => {
		expect(contextRefOf('fxeth', '2026-09-08', rec(1, ts), 'Zone 2').text).toBe(
			'fxeth · 7-8 Sep · 2026-09-08 02:55 ET · Zone 2',
		);
		expect(contextRefOf('fxeth', '2026-09-08', rec(1, ts), 'Zone 7').text).toContain(
			' · Zone 7',
		);
	});

	it('names the zone of an unparsed time too', () => {
		expect(contextRefOf('peth', '2026-09-08', rec(1, 'garbage'), 'Zone 2').text).toBe(
			'peth · 7-8 Sep · garbage (unparsed time) · Zone 2',
		);
	});

	it('buildDayView carries the dataset zone into every row ref', () => {
		const charts = toSetStoryCharts({
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: 'poly-ethusd',
					zone: 'Zone 2',
					status: null,
					count: 1,
					records: [rec(1, '2026-09-08T03:00:00Z')],
				},
			],
		});
		const view = (datasetZone?: string) =>
			buildDayView({
				charts,
				day: '2026-09-08',
				filters: { ...NONE, datasetZone },
				hiddenCharts: [],
				dir: 'asc',
			});
		expect(view('Zone 2').merged[0]?.ref.text).toContain(' · Zone 2');
		expect(view('Zone 1').merged[0]?.ref.text).not.toContain('Zone');
		expect(view().merged[0]?.ref.text).not.toContain('Zone');
	});
});

describe('date separators', () => {
	const flat = (ts: string, id: number): FlatRecord => ({
		record: rec(id, ts),
		chartKey: 'peth',
		chart: undefined,
		chartLabel: 'peth',
		ref: contextRefOf('peth', '2026-09-08', rec(id, ts)),
		ms: Date.parse(ts),
	});

	it('is needed only when the rows span several ET dates', () => {
		const same = [flat('2026-09-08T01:00:00Z', 1), flat('2026-09-08T02:00:00Z', 2)];
		const span = [flat('2026-09-07T23:00:00Z', 3), flat('2026-09-08T02:00:00Z', 4)];
		expect(dateSeparatorsNeeded(same)).toBe(false);
		expect(dateSeparatorsNeeded(span)).toBe(true);
	});

	it('inserts one separator before the first row of each date and loses no row', () => {
		const rows = [
			flat('2026-09-07T23:00:00Z', 1),
			flat('2026-09-07T23:30:00Z', 2),
			flat('2026-09-08T02:00:00Z', 3),
		];
		const out = withDateSeparators(rows);
		expect(
			out.map((entry) => (entry.kind === 'sep' ? entry.label : entry.row.record.id)),
		).toEqual(['Mon 7 Sep 2026 ET', 1, 2, 'Tue 8 Sep 2026 ET', 3]);
	});
});

describe('buildDayView (synthetic)', () => {
	const charts = toSetStoryCharts({
		success: true,
		pairs_count: 2,
		data: [
			{
				pair: 'poly-ethusd',
				zone: 'Zone 1',
				status: null,
				count: 2,
				records: [
					rec(1, '2026-09-08T03:00:00Z', { detection_zone: 'Postzone', status: '#iSP' }),
					rec(2, '2026-09-07T18:00:00Z', { detection_zone: 'Prezone' }),
				],
			},
			{
				pair: 'fx-ethusd',
				zone: 'Zone 1',
				status: null,
				count: 1,
				records: [rec(3, '2026-09-08T02:00:00Z', { detection_zone: 'Postzone' })],
			},
		],
	});

	it('merges all charts by time ascending and desc reverses it', () => {
		const asc = buildDayView({
			charts,
			day: '2026-09-08',
			filters: NONE,
			hiddenCharts: [],
			dir: 'asc',
		});
		expect(asc.merged.map((entry) => entry.record.id)).toEqual([2, 3, 1]);
		const desc = buildDayView({
			charts,
			day: '2026-09-08',
			filters: NONE,
			hiddenCharts: [],
			dir: 'desc',
		});
		expect(desc.merged.map((entry) => entry.record.id)).toEqual([1, 3, 2]);
	});

	it('filters by detection zone and With status and reports N of M', () => {
		const view = buildDayView({
			charts,
			day: '2026-09-08',
			filters: { ...NONE, zone: 'pre' },
			hiddenCharts: [],
			dir: 'asc',
		});
		expect(view.shown).toBe(1);
		expect(view.total).toBe(3);
		expect(view.empty).toBe('none');
		const status = buildDayView({
			charts,
			day: '2026-09-08',
			filters: { ...NONE, withStatus: true },
			hiddenCharts: [],
			dir: 'asc',
		});
		expect(status.merged.map((entry) => entry.record.id)).toEqual([1]);
	});

	it('shows a chart hidden by the legend as a collapsed section, never drops it', () => {
		const view = buildDayView({
			charts,
			day: '2026-09-08',
			filters: NONE,
			hiddenCharts: ['peth'] as ChartId[],
			dir: 'asc',
		});
		const peth = view.sections.find((section) => section.chartLabel === 'peth');
		expect(peth).toMatchObject({ state: 'hidden', total: 2 });
		expect(view.sections).toHaveLength(6);
		expect(view.shown).toBe(1);
		expect(view.total).toBe(3);
	});

	it('distinguishes "no data" from "no match" per chart and for the day', () => {
		const view = buildDayView({
			charts,
			day: '2026-09-08',
			filters: { ...NONE, q: 'zzz' },
			hiddenCharts: [],
			dir: 'asc',
		});
		expect(view.empty).toBe('no-match');
		expect(view.sections.find((s) => s.chartLabel === 'peth')?.state).toBe('no-match');
		expect(view.sections.find((s) => s.chartLabel === 'pbtc')?.state).toBe('no-data');
		const none = buildDayView({
			charts: toSetStoryCharts({ success: true, pairs_count: 0, data: [] }),
			day: '2026-09-08',
			filters: NONE,
			hiddenCharts: [],
			dir: 'asc',
		});
		expect(none.empty).toBe('no-records');
		expect(none.sections.every((s) => s.state === 'no-data')).toBe(true);
	});

	it('never greys an sst row (no grey field on any flat record)', () => {
		const view = buildDayView({
			charts,
			day: '2026-09-08',
			filters: NONE,
			hiddenCharts: [],
			dir: 'asc',
		});
		for (const entry of view.merged) expect(Object.keys(entry)).not.toContain('grey');
	});
});

describe.skipIf(!hasFixtures)('buildDayView on the September fixtures', () => {
	const load = (file: string) => toSetStoryCharts(sstGroupedSchema.parse(readFixture(file)));

	it('2026-09-08 holds 58 records, split 9/13/14/5/12/5 over the six charts', () => {
		const charts = load('sst-grouped/date_filter_2026-09-08__zone_Zone-1.json');
		const view = buildDayView({
			charts,
			day: '2026-09-08',
			filters: NONE,
			hiddenCharts: [],
			dir: 'asc',
		});
		expect(view.total).toBe(58);
		expect(view.shown).toBe(58);
		expect(view.merged).toHaveLength(58);
		expect(view.sections.map((section) => [section.chartLabel, section.rows.length])).toEqual([
			['peth', 9],
			['pbtc', 13],
			['fxeth', 14],
			['fxbtc', 5],
			['aeth', 12],
			['abtc', 5],
		]);
	});

	it('the anchor fxeth 02:55 keeps its three sub-rows None / None / #dePrio in merge mode', () => {
		const charts = load('sst-grouped/date_filter_2026-09-08__zone_Zone-1.json');
		const view = buildDayView({
			charts,
			day: '2026-09-08',
			filters: NONE,
			hiddenCharts: [],
			dir: 'asc',
		});
		const anchor = view.merged.filter(
			(entry) =>
				entry.chartLabel === 'fxeth' && entry.ref.text.endsWith('2026-09-08 02:55 ET'),
		);
		expect(anchor.map((entry) => entry.record.status)).toEqual(['None', 'None', '#dePrio']);
		expect(anchor.every((entry) => entry.ref.text.startsWith('fxeth · 7-8 Sep'))).toBe(true);
	});

	it('every September record is reachable once (889) and carries a context ref', () => {
		let total = 0;
		for (const [day, file] of groupedDayFixtures()) {
			if (!day.startsWith('2026-09')) continue;
			const view = buildDayView({
				charts: load(file),
				day,
				filters: NONE,
				hiddenCharts: [],
				dir: 'asc',
			});
			total += view.merged.length;
			expect(view.merged.length).toBe(view.total);
			for (const entry of view.merged) {
				expect(entry.ref.text).toMatch(/^\S+ · .+ · .+/);
			}
		}
		expect(total).toBe(889);
	});
});
