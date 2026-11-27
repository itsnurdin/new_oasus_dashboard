import { describe, expect, it } from 'vitest';
import { countSubRows, groupByMinute } from '@/app/(dashboard)/set-story/_lib/group-by-minute';
import { type SstRecord, sstGroupedSchema, sstListSchema } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import { groupedDayFixtures, hasFixtures, readFixture } from './fixtures';

function record(id: number, timestamp: string, status = 'None'): SstRecord {
	return {
		id,
		timestamp,
		date: timestamp.slice(0, 10),
		story_action: `action-${id}`,
		type: null,
		detection_zone: null,
		status,
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary: [],
	};
}

describe('groupByMinute', () => {
	it('puts every record of one minute into one row, one sub-row each, order kept', () => {
		const rows = groupByMinute([
			record(1, '2026-09-08T02:55:00+00:00'),
			record(2, '2026-09-08T02:55:00+00:00'),
			record(3, '2026-09-08T02:56:00+00:00'),
		]);
		expect(rows.map((row) => [row.key, row.records.map((entry) => entry.id)])).toEqual([
			['2026-09-08T02:55', [1, 2]],
			['2026-09-08T02:56', [3]],
		]);
		expect(rows[0]).toMatchObject({ time: '02:55', date: '2026-09-08', zone: 'PostZone' });
	});

	it('labels the zone on the UTC boundaries (00:59 PreZone, 01:00 PostZone, 17:00 PreZone)', () => {
		const zones = groupByMinute([
			record(1, '2026-09-08T00:59:00Z'),
			record(2, '2026-09-08T01:00:00Z'),
			record(3, '2026-09-08T16:59:00Z'),
			record(4, '2026-09-07T17:00:00Z'),
		]).map((row) => row.zone);
		expect(zones).toEqual(['PreZone', 'PostZone', 'PostZone', 'PreZone']);
	});

	it('keeps a record with an unparseable timestamp as its own raw row (nothing dropped)', () => {
		const rows = groupByMinute([record(1, 'not-a-time'), record(2, '2026-09-08T02:55:00Z')]);
		expect(rows).toHaveLength(2);
		expect(rows[0]).toMatchObject({ key: 'raw:not-a-time', time: 'not-a-time', zone: null });
		expect(countSubRows(rows)).toBe(2);
	});

	it('groups by minute even when seconds differ', () => {
		const rows = groupByMinute([
			record(1, '2026-09-08T02:55:01Z'),
			record(2, '2026-09-08T02:55:59Z'),
		]);
		expect(rows).toHaveLength(1);
		expect(rows[0].records).toHaveLength(2);
	});
});

describe.skipIf(!hasFixtures)('groupByMinute on the golden fixtures', () => {
	it('fxeth 2026-09-08 02:55 gives 3 sub-rows: None, None, #dePrio (ids ASC)', () => {
		const grouped = sstGroupedSchema.parse(
			readFixture('sst-grouped/date_filter_2026-09-08__zone_Zone-1.json'),
		);
		const fxeth = toSetStoryCharts(grouped).find((entry) => entry.chart?.id === 'fxeth');
		const row = groupByMinute(fxeth?.records ?? []).find(
			(entry) => entry.key === '2026-09-08T02:55',
		);
		expect(row?.records.map((entry) => [entry.id, entry.status])).toEqual([
			[31976, 'None'],
			[31977, 'None'],
			[31978, '#dePrio'],
		]);
		expect(row?.records.map((entry) => entry.story_action)).toEqual([
			'FrA1-cMR AC',
			'cMRE-Landing',
			'regSVA',
		]);
	});

	it.each(groupedDayFixtures())('%s: per chart sub-rows == fixture records', (day, file) => {
		const grouped = sstGroupedSchema.parse(readFixture(file));
		const charts = toSetStoryCharts(grouped);
		expect(charts.slice(0, 6).map((entry) => entry.chart?.id)).toEqual([
			'peth',
			'pbtc',
			'fxeth',
			'fxbtc',
			'aeth',
			'abtc',
		]);
		for (const group of grouped.data) {
			const entry = charts.find((chart) => chart.pair === group.pair);
			expect(entry, `${day} ${group.pair}`).toBeDefined();
			const subRows = countSubRows(groupByMinute(entry?.records ?? []));
			expect(subRows, `${day} ${group.pair}`).toBe(group.records.length);
			expect(subRows, `${day} ${group.pair}`).toBe(group.count);
			expect(new Set(entry?.records.map((item) => item.id))).toEqual(
				new Set(group.records.map((item) => item.id)),
			);
		}
	});

	it.each(groupedDayFixtures())('%s: page total == flat list count of the day', (day, file) => {
		const grouped = sstGroupedSchema.parse(readFixture(file));
		const list = sstListSchema.parse(readFixture(`sst-list/date_filter_${day}.json`));
		const total = toSetStoryCharts(grouped).reduce(
			(sum, entry) => sum + countSubRows(groupByMinute(entry.records)),
			0,
		);
		expect(total).toBe(list.count);
	});

	it('the Sept 2026 total over the 30 trading days equals the INDEX.json snapshot', () => {
		const index = readFixture('INDEX.json') as { snapshot: { sstSeptTotal: number } };
		const total = groupedDayFixtures()
			.filter(([day]) => day >= '2026-09-01' && day <= '2026-09-30')
			.reduce((sum, [, file]) => {
				const grouped = sstGroupedSchema.parse(readFixture(file));
				return sum + grouped.data.reduce((acc, group) => acc + group.records.length, 0);
			}, 0);
		expect(total).toBe(index.snapshot.sstSeptTotal);
	});
});
