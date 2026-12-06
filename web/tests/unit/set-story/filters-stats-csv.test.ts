import { describe, expect, it } from 'vitest';
import { buildSetStoryCsv, csvCell, csvFileName } from '@/app/(dashboard)/set-story/_lib/csv';
import {
	applyFilters,
	hasActiveRecordFilter,
	recordMatches,
	STATUS_CLASSES,
	toChartFilter,
} from '@/app/(dashboard)/set-story/_lib/filters';
import { computeStats } from '@/app/(dashboard)/set-story/_lib/stats';
import { chartById } from '@/config/charts';
import { sstGroupedSchema } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import type { SetStoryChart } from '@/types/sst';
import { hasFixtures, readFixture } from './fixtures';

const base = {
	id: 1,
	timestamp: '2026-09-08T02:55:00+00:00',
	date: '2026-09-08',
	story_action: 'regSVA',
	type: 'normal',
	detection_zone: 'Postzone',
	status: '#isoeGVA #dePrio',
	pips: null,
	aq_num: -1.5,
	aq_type: 'normal',
	action: 'Action Close',
	glossary: ['fail interrupt - {FHR-EZreg.3-2}'],
};

describe('filters', () => {
	const none = { q: '', statuses: [], chart: 'all' as const };

	it('matches search in story_action, status and glossary, case-insensitively', () => {
		expect(recordMatches(base, { ...none, q: 'regsva' })).toBe(true);
		expect(recordMatches(base, { ...none, q: '#dePrio' })).toBe(true);
		expect(recordMatches(base, { ...none, q: 'FHR-EZreg' })).toBe(true);
		expect(recordMatches(base, { ...none, q: 'xPip' })).toBe(false);
	});

	it('filters by detection zone (stored text, else clock) and With status', () => {
		expect(recordMatches(base, { ...none, zone: 'post' })).toBe(true);
		expect(recordMatches(base, { ...none, zone: 'pre' })).toBe(false);
		const clockOnly = { ...base, detection_zone: null, timestamp: '2026-09-08T18:00:00+00:00' };
		expect(recordMatches(clockOnly, { ...none, zone: 'pre' })).toBe(true);
		expect(recordMatches({ ...base, status: 'None' }, { ...none, withStatus: true })).toBe(
			false,
		);
		expect(recordMatches(base, { ...none, withStatus: true })).toBe(true);
		expect(hasActiveRecordFilter({ ...none, withStatus: true })).toBe(true);
		expect(hasActiveRecordFilter({ ...none, zone: 'pre' })).toBe(true);
	});

	it('matches a combined status on any of its classes', () => {
		expect(recordMatches(base, { ...none, statuses: ['deprio'] })).toBe(true);
		expect(recordMatches(base, { ...none, statuses: ['isoegva'] })).toBe(true);
		expect(recordMatches(base, { ...none, statuses: ['tsp'] })).toBe(false);
	});

	it('filters and counts the #shadowVoid class (AMB-156)', () => {
		const shadow = { ...base, status: '#shadowVoid' };
		expect(STATUS_CLASSES).toContain('shadowvoid');
		expect(recordMatches(shadow, { ...none, statuses: ['shadowvoid'] })).toBe(true);
		expect(recordMatches(shadow, { ...none, statuses: ['legacy'] })).toBe(false);
		expect(recordMatches(shadow, { ...none, q: 'shadowvoid' })).toBe(true);
		expect(recordMatches(shadow, { ...none, withStatus: true })).toBe(true);
		const stats = computeStats([
			{
				key: 'fxeth',
				chart: chartById('fxeth'),
				pair: 'fx-ethusd',
				records: [
					shadow,
					{ ...shadow, id: 2 },
					{ ...shadow, id: 3, status: '#dePrio #shadowVoid' },
				],
			} as unknown as SetStoryChart,
		]);
		expect(stats.byClass.shadowvoid).toBe(3);
		expect(stats.byClass.legacy).toBe(0);
		expect(stats.byClass.deprio).toBe(1);
	});

	it('parses the chart filter and flags active record filters', () => {
		expect(toChartFilter('fxeth')).toBe('fxeth');
		expect(toChartFilter('nope')).toBe('all');
		expect(hasActiveRecordFilter(none)).toBe(false);
		expect(hasActiveRecordFilter({ ...none, q: ' x ' })).toBe(true);
	});
});

describe('csv', () => {
	it('quotes RFC 4180 style and neutralises formulas but not numbers', () => {
		expect(csvCell('a,b')).toBe('"a,b"');
		expect(csvCell('say "hi"')).toBe('"say ""hi"""');
		expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
		expect(csvCell('-1.5')).toBe('-1.5');
		expect(csvCell(-1.5)).toBe('-1.5');
		expect(csvCell(null)).toBe('');
		expect(csvFileName('2026-09-08', 'Zone 1')).toBe('set-story_2026-09-08_Zone-1.csv');
	});
});

describe.skipIf(!hasFixtures)('stats and csv on the 7-8 Sep fixture', () => {
	const charts = toSetStoryCharts(
		sstGroupedSchema.parse(readFixture('sst-grouped/date_filter_2026-09-08__zone_Zone-1.json')),
	);

	it('counts 58 records over 6/6 charts', () => {
		const stats = computeStats(charts);
		expect(stats.rows).toBe(58);
		expect(stats.chartsWithData).toBe(6);
		expect(stats.chartsTotal).toBe(6);
		expect(stats.byClass.deprio).toBeGreaterThan(0);
	});

	it('exports one line per visible record, tokens verbatim, with chart + day context', () => {
		const visible = applyFilters(charts, { q: '', statuses: [], chart: 'fxeth' });
		const lines = buildSetStoryCsv(visible, '2026-09-08').trimEnd().split('\r\n');
		expect(lines).toHaveLength(1 + 14);
		expect(
			lines.some((line) =>
				line.includes('fxeth,2026-09-08,7-8 Sep,2026-09-08 02:55 ET,31978'),
			),
		).toBe(true);
		expect(lines.some((line) => line.includes('#dePrio'))).toBe(true);
	});

	it('labels the clock column ET, never UTC (D19)', () => {
		const header = buildSetStoryCsv(
			applyFilters(charts, { q: '', statuses: [], chart: 'fxeth' }),
			'2026-09-08',
		)
			.split('\r\n')[0]
			.split(',');
		expect(header).toContain('et');
		expect(header).not.toContain('utc');
	});
});
