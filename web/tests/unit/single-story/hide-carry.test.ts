import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	buildPipelineView,
	groupByMc,
	type PipelineInput,
	verdictOf,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import {
	buildTspData,
	groupTspRows,
	sortTspRows,
	tspKpis,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-view';
import type { ChartId } from '@/config/charts';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

/**
 * D41: a row is listed only on the trading day that owns it (the day its MC started). A row of an MC from the day
 * before is NOT listed again on the later day as `carry`; it stays on its owner day (own / tail). It moves, it never
 * disappears. The Chart page keeps the rows next to their candles through the explicit option `carry: 'list'`.
 */
const NO_PREZONE = createPrezoneIndex([]);
const EMPTY = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] } as Record<
	ChartId,
	PipelineRow[]
>;
const rowOf = (index: number, cells: Record<string, string>): PipelineRow => ({
	id: `peth#${index}`,
	cells: { time: '', MC_id: '', MR: '', action: '', EntryType: '', ExitType: '', ...cells },
});
const input = (row: PipelineRow): PipelineInput => ({
	time: row.cells.time ?? '',
	mcId: row.cells.MC_id ?? '',
	mr: row.cells.MR ?? '',
	action: row.cells.action ?? '',
	entryType: row.cells.EntryType ?? '',
	exitType: row.cells.ExitType ?? '',
});
// MC m1 starts 1 Sep 15:27 and runs past 17:00 into 2 Sep; MC m2 lies fully inside 2 Sep; one id-less row.
const ROWS = [
	rowOf(0, { time: '2026-09-01 15:27:00', MC_id: 'm1', action: 'keepFS' }),
	rowOf(1, { time: '2026-09-01 18:00:00', MC_id: 'm1', EntryType: 'BA(c)' }),
	rowOf(2, { time: '2026-09-02 03:00:00', MC_id: 'm1', MR: 'MCEND', ExitType: 'BA(c)-MCEND' }),
	rowOf(3, { time: '2026-09-02 04:00:00', MC_id: 'm2', action: 'keepFS' }),
	rowOf(4, { time: '2026-09-02 09:00:00', MC_id: 'm2', MR: 'MCEND', ExitType: 'x' }),
	rowOf(5, { time: '2026-09-02 10:00:00' }),
];
const D1 = { from: '2026-09-01', to: '2026-09-01' };
const D2 = { from: '2026-09-02', to: '2026-09-02' };
const BOTH = { from: '2026-09-01', to: '2026-09-02' };
const view = (range: { from: string; to: string }, carry?: 'hide' | 'list') =>
	buildPipelineView('peth', ROWS, input, NO_PREZONE, range, { carry });
const ids = (rows: readonly { row: PipelineRow }[]) => rows.map((entry) => entry.row.id);

describe('buildPipelineView: a day lists only the rows its trading day owns', () => {
	it('the owner day keeps the rows of its MC, the ones past 17:00 as tail', () => {
		expect(view(D1).map((entry) => [entry.row.id, entry.kind])).toEqual([
			['peth#0', ''],
			['peth#1', 'tail'],
			['peth#2', 'tail'],
		]);
	});

	it('the later day lists its own MC and the id-less row only: no row of m1, no carry tag', () => {
		const next = view(D2);
		expect(ids(next)).toEqual(['peth#3', 'peth#4', 'peth#5']);
		expect(next.every((entry) => entry.kind === '')).toBe(true);
		expect(groupByMc(next).map((group) => [group.mcId, group.carry, group.tail])).toEqual([
			['m2', 0, 0],
			['', 0, 0],
		]);
	});

	it('every physical row is listed once over the days, none twice (an MC fully inside its day is unchanged)', () => {
		const all = [...view(D1), ...view(D2)];
		expect(ids(all).sort()).toEqual(ROWS.map((row) => row.id).sort());
		expect(ids(view(BOTH))).toEqual(ROWS.map((row) => row.id));
	});

	it('the explicit option carry list keeps the old listing: the same rows as carry on the later day', () => {
		const next = view(D2, 'list');
		expect(next.map((entry) => [entry.row.id, entry.kind])).toEqual([
			['peth#1', 'carry'],
			['peth#2', 'carry'],
			['peth#3', ''],
			['peth#4', ''],
			['peth#5', ''],
		]);
		expect(next[0]?.ref).toBe('peth · 1-2 Sep · 2026-09-01 18:00 ET · carry of MC m1');
		expect(view(D1, 'list')).toEqual(view(D1));
	});

	it('the verdict counts an MC as crossing 17:00 on its owner day only', () => {
		expect(verdictOf('peth', groupByMc(view(D1))).text).toBe(
			'1 MC cross 17:00 ET in this range',
		);
		expect(verdictOf('peth', groupByMc(view(D2))).text).toBe(
			'peth cuts cleanly at 17:00 ET in this range',
		);
		expect(verdictOf('peth', groupByMc(view(D2, 'list'))).crossing).toBe(1);
	});

	it('a row whose clock does not parse is still listed in every range (nothing hide)', () => {
		const odd = [...ROWS, rowOf(6, { time: 'not a time', MC_id: 'm9' })];
		const out = buildPipelineView('peth', odd, input, NO_PREZONE, D2);
		expect(ids(out)).toContain('peth#6');
	});
});

describe('buildTspData: the TSP Log lists each row on its owner day', () => {
	const byChart = { ...EMPTY, peth: ROWS };
	const day = (range: { from: string; to: string }, carry?: 'hide' | 'list') =>
		buildTspData(byChart, NO_PREZONE, range, { carry });

	it('the whole range is identical with and without the carry listing', () => {
		const hidden = day(BOTH);
		const listed = day(BOTH, 'list');
		expect([hidden.pipelineRowCount, hidden.rows.length]).toEqual([6, 5]);
		expect(listed.pipelineRowCount).toBe(hidden.pipelineRowCount);
		expect(hidden.rows.map((entry) => [entry.id, entry.kind])).toEqual(
			listed.rows.map((entry) => [entry.id, entry.kind]),
		);
	});

	it('the per-day sums change only by the carry listings: 1 + 3 rows instead of 3 + 5', () => {
		const sum = (carry?: 'hide' | 'list') =>
			[D1, D2].map((range) => day(range, carry).pipelineRowCount);
		expect(sum()).toEqual([3, 3]);
		expect(sum('list')).toEqual([3, 5]);
		expect(day(D2).rows.map((entry) => entry.id)).toEqual(['peth#3', 'peth#4']);
		expect(day(D2, 'list').rows.map((entry) => entry.id)).toEqual([
			'peth#1',
			'peth#2',
			'peth#3',
			'peth#4',
		]);
	});

	it('the transaction rows of an MC that straddles 17:00 stay together on its owner day (entry on the first day, exit after it)', () => {
		const first = day(D1);
		expect(first.rows.map((entry) => [entry.id, entry.entry, entry.exit])).toEqual([
			['peth#0', '', ''],
			['peth#1', 'BA(c)', ''],
			['peth#2', '', 'BA(c)-MCEND'],
		]);
		const [group] = groupTspRows(sortTspRows(first.rows, 'asc'));
		expect(group).toMatchObject({
			mcId: 'm1',
			tail: 2,
			carry: 0,
			start: '15:27',
			end: '03:00',
		});
		const kpis = tspKpis(first, first.rows, false);
		expect([kpis.entry, kpis.exit, kpis.mcCount]).toEqual([1, 1, 1]);
	});

	it('the TSP KPIs of the whole range do not change', () => {
		const a = tspKpis(day(BOTH), day(BOTH).rows, false);
		const b = tspKpis(day(BOTH, 'list'), day(BOTH, 'list').rows, false);
		expect(a).toEqual(b);
	});
});

describe('consumers that need the rows next to their clock keep the explicit option', () => {
	const src = (path: string) => readFileSync(join(process.cwd(), 'src', path), 'utf8');

	it('the Chart page builds its pipe markers with carry list (candles are listed by clock)', () => {
		expect(src('app/(dashboard)/chart/client.tsx')).toMatch(/carry: 'list'/);
	});

	it('Single Story builds with carry list only to split the carry rows off (pointer line, D41 R3): it lists splitCarry shown rows', () => {
		const text = src('app/(dashboard)/single-story/[chart]/client.tsx');
		expect(text).toMatch(/splitCarry\(/);
		expect(text).toMatch(/shown: view/);
	});

	it('the TSP Log takes the default (hide): no carry option', () => {
		expect(src('app/(dashboard)/tsp-log/client.tsx')).not.toMatch(/carry: 'list'/);
	});

	it('the Set Story page reads no MC ownership (sst records by time): D41 cannot reach it', () => {
		const root = join(process.cwd(), 'src/app/(dashboard)/set-story');
		const files = (dir: string): string[] =>
			readdirSync(dir).flatMap((name) => {
				const path = join(dir, name);
				return statSync(path).isDirectory() ? files(path) : [path];
			});
		for (const path of files(root).filter((file) => /\.tsx?$/.test(file)))
			expect(readFileSync(path, 'utf8'), path).not.toMatch(
				/mc-ownership|pipeline-view|rowsInRange|buildPipelineView/,
			);
	});
});
