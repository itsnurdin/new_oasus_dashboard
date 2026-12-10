import { describe, expect, it } from 'vitest';
import {
	buildTspData,
	filterTspRows,
	flatItems,
	groupedItems,
	groupTspRows,
	sortTspRows,
	type TspRow,
	tspKpis,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-view';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { clockInPrezone, createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';
import { chartOfSstPair, hasFixtures, pipelineRows, septSstRows } from '../lib/oracle-fixtures';

const EMPTY = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] } as Record<
	ChartId,
	PipelineRow[]
>;
const NO_PREZONE = createPrezoneIndex([]);

function row(chart: ChartId, index: number, cells: Partial<Record<string, string>>): PipelineRow {
	return { id: `${chart}#${index}`, cells: { time: '', MC_id: '', MR: '', ...cells } };
}

const DAY = { from: '2026-09-08', to: '2026-09-08' };

describe('buildTspData', () => {
	const byChart = {
		...EMPTY,
		peth: [
			row('peth', 0, { time: '2026-09-08 02:55:00', MC_id: 'a', action: 'keepFS' }),
			row('peth', 1, { time: '2026-09-08 02:56:00', MC_id: 'a', MR: '1' }),
			row('peth', 2, { time: '2026-09-08 03:10:00', MC_id: 'a', EntryType: 'BA(c)' }),
		],
		pbtc: [row('pbtc', 0, { time: '2026-09-08 02:55:00', MC_id: 'b', ExitType: 'x' })],
	};
	const data = buildTspData(byChart, NO_PREZONE, DAY);

	it('lists only transaction rows but counts every pipeline row of the range', () => {
		expect(data.rows).toHaveLength(3);
		expect(data.pipelineRowCount).toBe(4);
	});

	it('gives each row a context ref with chart, trading day and full date + time ET', () => {
		const first = data.rows.find((entry) => entry.chart === 'peth');
		expect(first?.ref).toBe('peth · 7-8 Sep · 2026-09-08 02:55 ET');
		expect(first?.hhmm).toBe('02:55');
		expect(first?.date).toBe('2026-09-08');
	});

	it('keeps an unparseable time as a row with a raw marker in the ref', () => {
		const odd = buildTspData(
			{ ...EMPTY, peth: [row('peth', 0, { time: 'garbage', action: 'x' })] },
			NO_PREZONE,
			DAY,
		);
		expect(odd.rows).toHaveLength(1);
		expect(odd.rows[0]?.ref).toContain('unparsed time');
		expect(odd.rows[0]?.hhmm).toBe('garbage');
	});
});

describe('filter, sort', () => {
	const data = buildTspData(
		{
			...EMPTY,
			peth: [
				row('peth', 0, { time: '2026-09-08 02:55:00', action: 'keepFS', MC_id: 'a' }),
				row('peth', 1, { time: '2026-09-08 03:10:00', EntryType: 'BA(c)', MC_id: 'a' }),
			],
			pbtc: [
				row('pbtc', 0, { time: '2026-09-08 02:55:00', ExitType: 'MCEND-x', MC_id: 'b' }),
				row('pbtc', 1, { time: 'garbage', action: 'zzz', MC_id: 'b' }),
			],
		},
		NO_PREZONE,
		DAY,
	);
	const base = { kind: 'all', q: '', hidden: [] } as const;

	it('filters by kind', () => {
		expect(filterTspRows(data.rows, { ...base, kind: 'entry' })).toHaveLength(1);
		expect(filterTspRows(data.rows, { ...base, kind: 'exit' })).toHaveLength(1);
		expect(filterTspRows(data.rows, { ...base, kind: 'action' })).toHaveLength(2);
	});

	it('searches every cell and the chart, case-insensitively', () => {
		expect(filterTspRows(data.rows, { ...base, q: 'MCEND' })).toHaveLength(1);
		expect(filterTspRows(data.rows, { ...base, q: 'PBTC' })).toHaveLength(2);
	});

	it('hides charts of the pair filter', () => {
		expect(filterTspRows(data.rows, { ...base, hidden: ['peth'] })).toHaveLength(2);
	});

	it('sorts by time (desc mirrors asc, ties by chart order) and unparsed rows last in both directions', () => {
		const asc = sortTspRows(data.rows, 'asc').map((entry) => `${entry.chart}:${entry.hhmm}`);
		expect(asc).toEqual(['peth:02:55', 'pbtc:02:55', 'peth:03:10', 'pbtc:garbage']);
		const desc = sortTspRows(data.rows, 'desc').map((entry) => `${entry.chart}:${entry.hhmm}`);
		expect(desc).toEqual(['peth:03:10', 'pbtc:02:55', 'peth:02:55', 'pbtc:garbage']);
	});
});

describe('list items', () => {
	const data = buildTspData(
		{
			...EMPTY,
			peth: [
				row('peth', 0, { time: '2026-09-08 00:30:00', action: 'a', MC_id: 'm1' }),
				row('peth', 1, { time: '2026-09-08 02:00:00', action: 'b', MC_id: 'm1' }),
				row('peth', 2, { time: '2026-09-08 03:00:00', action: 'c', MC_id: '' }),
			],
		},
		NO_PREZONE,
		{ from: '2026-09-08', to: '2026-09-08' },
	);
	const sorted = sortTspRows(data.rows, 'asc');

	it('puts an ET date separator before the first row of each calendar date', () => {
		const items = flatItems(sorted);
		expect(items.map((item) => item.type)).toEqual(['sep', 'row', 'row', 'row']);
		expect(items[0]).toMatchObject({ type: 'sep', date: '2026-09-08' });
		expect(items[0]?.type === 'sep' && items[0].label).toBe('Tue 8 Sep 2026 ET');
	});

	it('groups by chart and MC id; rows without an MC id form one named group', () => {
		const groups = groupTspRows(sorted);
		expect(groups.map((group) => group.key)).toEqual(['peth|m1', 'peth|none']);
		expect(groups[0]?.rows).toHaveLength(2);
		expect(groups[1]?.title).toBe('No MC id');
	});

	it('hides the rows of a collapsed group but never the group header or its count', () => {
		const groups = groupTspRows(sorted);
		const items = groupedItems(groups, new Set(['peth|m1']));
		expect(items.map((item) => item.type)).toEqual(['group', 'group', 'row']);
		const header = items[0];
		expect(header?.type === 'group' && header.group.rows).toHaveLength(2);
		expect(header?.type === 'group' && header.open).toBe(false);
	});
});

describe('tspKpis', () => {
	const data = buildTspData(
		{
			...EMPTY,
			peth: [
				row('peth', 0, { time: '2026-09-08 02:55:00', action: 'a', MC_id: 'm1' }),
				row('peth', 1, { time: '2026-09-08 03:10:00', EntryType: 'E', MC_id: 'm1' }),
				row('peth', 2, { time: '2026-09-08 03:20:00', ExitType: 'X', MC_id: 'm2' }),
				row('peth', 3, { time: '2026-09-08 03:30:00', MC_id: 'm2' }),
			],
		},
		NO_PREZONE,
		DAY,
	);

	it('says the truth about the baseline: listed rows of all pipeline rows, filter-independent', () => {
		const shown = filterTspRows(data.rows, { kind: 'entry', q: '', hidden: [] });
		const kpis = tspKpis(data, shown, true);
		expect(kpis.total).toBe(3);
		expect(kpis.shown).toBe(1);
		expect(kpis.listedOfPipeline).toEqual({ listed: 3, pipeline: 4, unlisted: 1 });
		expect(kpis.entry).toBe(1);
		expect(kpis.exit).toBe(0);
		expect(kpis.mcCount).toBe(1);
		expect(kpis.last?.time).toBe('03:10');
	});

	it('counts distinct MCs and names the last record', () => {
		const kpis = tspKpis(data, data.rows, false);
		expect(kpis.mcCount).toBe(2);
		expect(kpis.last).toMatchObject({ time: '03:20', chart: 'peth' });
	});
});

describe.skipIf(!hasFixtures)('oracle: Sept 2026 fixtures', () => {
	const sst = septSstRows();
	const prezone = createPrezoneIndex(
		sst.map((entry) => ({
			chart: chartOfSstPair(entry.pair),
			timestamp: entry.timestamp,
			detectionZone: entry.detection_zone,
		})),
	);
	const sept = Object.fromEntries(
		CHART_IDS.map((chart) => [
			chart,
			pipelineRows(chart).map((entry, index) => ({
				id: `${chart}#${index}`,
				cells: { ...entry } as Record<string, string>,
			})),
		]),
	) as Record<ChartId, PipelineRow[]>;

	const day = (iso: string) => buildTspData(sept, prezone, { from: iso, to: iso });
	const greyOf = (rows: readonly TspRow[]) => rows.filter((entry) => entry.grey).length;

	it.each([
		['2026-09-01', 181, 36],
		['2026-09-02', 195, 0],
		['2026-09-08', 455, 0],
	])('transaction rows of all charts on %s: %i rows, %i grey', (iso, rows, grey) => {
		const data = day(iso);
		expect(data.rows).toHaveLength(rows);
		expect(greyOf(data.rows)).toBe(grey);
	});

	it('the whole of September lists every pipeline row exactly once (11266)', () => {
		const data = buildTspData(sept, prezone, { from: '2026-09-01', to: '2026-09-30' });
		expect(data.pipelineRowCount).toBeGreaterThan(11000);
		const ids = new Set(data.rows.map((entry) => entry.id));
		expect(ids.size).toBe(data.rows.length);
		// Flat view: separators + rows, nothing dropped, no cap.
		const items = flatItems(sortTspRows(data.rows, 'asc'));
		expect(items.filter((item) => item.type === 'row')).toHaveLength(data.rows.length);
		const groups = groupTspRows(data.rows);
		expect(groups.reduce((sum, group) => sum + group.rows.length, 0)).toBe(data.rows.length);
		expect(groupedItems(groups, new Set()).filter((item) => item.type === 'row')).toHaveLength(
			data.rows.length,
		);
	});

	it('a Postzone-clock row is never grey (all of Sept)', () => {
		const data = buildTspData(sept, prezone, { from: '2026-09-01', to: '2026-09-30' });
		const post = data.rows.filter((entry) => !clockInPrezone(entry.time));
		expect(post.length).toBeGreaterThan(500);
		expect(greyOf(post)).toBe(0);
	});
});

describe('buildTspData: the same-minute adoption of Single Story does not touch the TSP Log', () => {
	// peth: a transaction at 16:00, then an id-less same-minute placeholder + MCEND row after 17:00.
	const byChart = {
		...EMPTY,
		peth: [
			row('peth', 0, { time: '2026-09-08 16:00:00', MC_id: 'a', action: 'keepFS' }),
			row('peth', 1, { time: '2026-09-08 17:30:00' }),
			row('peth', 2, {
				time: '2026-09-08 17:30:00',
				MC_id: 'a',
				MR: 'MCEND',
				ExitType: 'BA(c)-MCEND',
			}),
		],
	};

	it('counts the pipeline rows of the first day as before (the placeholder is not listed there); the next day lists the placeholder and not the MCEND row (D41)', () => {
		const first = buildTspData(byChart, NO_PREZONE, { from: '2026-09-08', to: '2026-09-08' });
		expect(first.pipelineRowCount).toBe(2);
		expect(first.rows.map((entry) => entry.id)).toEqual(['peth#0', 'peth#2']);
		const second = buildTspData(byChart, NO_PREZONE, { from: '2026-09-09', to: '2026-09-09' });
		expect(second.pipelineRowCount).toBe(1);
		expect(second.rows.map((entry) => entry.id)).toEqual([]);
	});

	it('keeps the stored MC_id of a listed row and the "No MC id" group semantics', () => {
		const data = buildTspData(
			{
				...byChart,
				peth: [
					...byChart.peth,
					row('peth', 3, { time: '2026-09-08 17:40:00', action: 'x' }),
				],
			},
			NO_PREZONE,
			{ from: '2026-09-08', to: '2026-09-09' },
		);
		const groups = groupTspRows(sortTspRows(data.rows, 'asc'));
		expect(groups.map((group) => group.title)).toEqual(['MC a', 'No MC id']);
		expect(tspKpis(data, data.rows, false).noMcId).toBe(1);
	});
});
