// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TspTable } from '@/app/(dashboard)/tsp-log/_components/tsp-table';
import {
	buildTspData,
	flatItems,
	groupedItems,
	groupTspRows,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-view';
import { PIPELINE_LABELS } from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

const box = { width: 900, height: 700 };
const saved = HTMLElement.prototype.getBoundingClientRect;
beforeAll(() => {
	HTMLElement.prototype.getBoundingClientRect = () =>
		({ ...box, top: 0, left: 0, right: box.width, bottom: box.height, x: 0, y: 0 }) as DOMRect;
	for (const [key, value] of [
		['offsetHeight', box.height],
		['offsetWidth', box.width],
	] as const)
		Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
});
afterAll(() => {
	HTMLElement.prototype.getBoundingClientRect = saved;
});
afterEach(cleanup);

const rows: PipelineRow[] = [
	{
		id: 'peth#0',
		cells: { time: '2026-09-08 18:05:00', MC_id: 'm1', MR: '1', action: '-2ndC', route: 'r' },
	},
	{
		id: 'peth#1',
		cells: { time: '2026-09-08 20:10:00', MC_id: 'm1', EntryType: 'BA(c)', AQnum: '' },
	},
];
const data = buildTspData(
	{ peth: rows, pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] },
	createPrezoneIndex([]),
	{ from: '2026-09-09', to: '2026-09-09' },
);
const COLUMNS = ['time', 'MC_id', 'MR', 'action', 'EntryType', 'AQnum', 'extraCol'];

function renderTable(items: ReturnType<typeof flatItems>, onToggleGroup = vi.fn()) {
	return render(
		<TspTable
			items={items}
			columns={COLUMNS}
			rowHeight={36}
			label="Transactions"
			onToggleGroup={onToggleGroup}
			empty={<p>No data</p>}
		/>,
	);
}

describe('TspTable', () => {
	it('shows HH:MM, the verbatim tokens, a context ref on every row and the grey tag', async () => {
		renderTable(flatItems(data.rows));
		expect(await screen.findByText('18:05')).toBeTruthy();
		expect(screen.getByText('-2ndC')).toBeTruthy();
		const row = screen.getByText('18:05').closest('tr') as HTMLElement;
		expect(row.getAttribute('data-ref')).toBe('peth · 8-9 Sep · 2026-09-08 18:05 ET');
		expect(row.getAttribute('aria-label')).toBe(row.getAttribute('title'));
		expect(row.dataset.grey).toBe('true');
		expect(row.textContent).toContain('not in Prezone yet');
		expect(screen.getByRole('columnheader', { name: 'extraCol' })).toBeTruthy();
		expect(screen.getByText('Tue 8 Sep 2026 ET')).toBeTruthy();
		expect(screen.getAllByText('—')).toHaveLength(2);
	});

	it('shows Tag, Chart, the twelve pipeline columns in order, then extras', async () => {
		renderTable(flatItems(data.rows));
		await screen.findByText('18:05');
		const names = screen.getAllByRole('columnheader').map((header) => header.textContent);
		expect(names).toEqual(['Tag', 'Chart', ...PIPELINE_LABELS, 'extraCol']);
	});

	it('splits TpPdLnum and TpPdLtime into two verbatim cells', async () => {
		const withTp: PipelineRow[] = [
			{
				id: 'peth#9',
				cells: {
					time: '2026-09-08 18:05:00',
					action: 'x',
					TpPdLnum: 'C5',
					TpPdLtime: '2026-09-08 12:28:00',
				},
			},
		];
		const tp = buildTspData(
			{ peth: withTp, pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] },
			createPrezoneIndex([]),
			{ from: '2026-09-09', to: '2026-09-09' },
		);
		renderTable(flatItems(tp.rows));
		const row = (await screen.findByText('18:05')).closest('tr') as HTMLElement;
		const cells = Array.from(row.querySelectorAll('td')).map((td) => td.textContent);
		expect(cells).toContain('C5');
		expect(cells).toContain('2026-09-08 12:28:00');
		expect(cells.join('|')).not.toContain('C5 ·');
	});

	it('tags a non grey row with its zone (Postzone 01:00-16:59, Prezone 17:00-00:59)', async () => {
		const mixed: PipelineRow[] = [
			{ id: 'peth#1', cells: { time: '2026-09-08 03:00:00', action: 'a', MC_id: 'm' } },
			{ id: 'peth#2', cells: { time: '2026-09-08 17:30:00', action: 'a', MC_id: 'm' } },
		];
		const zoned = buildTspData(
			{ peth: mixed, pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] },
			createPrezoneIndex([
				{ chart: 'peth', timestamp: '2026-09-07T17:00:00Z', detectionZone: 'PreZone' },
			]),
			{ from: '2026-09-08', to: '2026-09-08' },
		);
		renderTable(flatItems(zoned.rows));
		const first = (await screen.findByText('03:00')).closest('tr') as HTMLElement;
		expect(first.textContent).toContain('Postzone');
		const second = screen.getByText('17:30').closest('tr') as HTMLElement;
		expect(second.textContent).toContain('Prezone');
	});

	it('has one sticky column strip outside the sideways scroller', async () => {
		const { container } = renderTable(flatItems(data.rows));
		await screen.findByText('18:05');
		const strip = container.querySelector('[data-slot="column-strip"]') as HTMLElement;
		expect(strip).not.toBeNull();
		expect(strip.className).toContain('sticky');
		expect(strip.closest('.overflow-x-auto')).toBeNull();
	});

	it('renders group headers that toggle and keep their row count when collapsed', async () => {
		const onToggle = vi.fn();
		const groups = groupTspRows(data.rows);
		renderTable(groupedItems(groups, new Set(groups.map((group) => group.key))), onToggle);
		const header = await screen.findByRole('button', { expanded: false });
		expect(header.textContent).toContain('MC m1');
		expect(header.textContent).toContain('2 rows');
		expect(screen.queryByText('18:05')).toBeNull();
		fireEvent.click(header);
		expect(onToggle).toHaveBeenCalledWith('peth|m1');
	});

	it('shows the empty slot without rows', () => {
		renderTable([]);
		expect(screen.getByText('No data')).toBeTruthy();
	});
});

describe('TspTable: group header of an MC without MCEND (rule S)', () => {
	const closed: PipelineRow[] = [
		{ id: 'fxeth#0', cells: { time: '2026-09-28 06:14:00', MC_id: 'old', action: 'a' } },
		{
			id: 'fxeth#1',
			cells: { time: '2026-09-28 06:29:00', MC_id: 'old', EntryType: 'SA(o)-1' },
		},
		{ id: 'fxeth#2', cells: { time: '2026-09-28 06:35:00', MC_id: 'new', action: 'b' } },
	];
	const closedData = buildTspData(
		{ peth: [], pbtc: [], fxeth: closed, fxbtc: [], aeth: [], abtc: [] },
		createPrezoneIndex([]),
		{ from: '2026-09-28', to: '2026-09-28' },
	);

	it('prints the closed label instead of still running, and keeps the counts', async () => {
		const groups = groupTspRows(closedData.rows);
		renderTable(groupedItems(groups, new Set()));
		const text = (await screen.findAllByRole('button', { expanded: true })).map(
			(button) => button.textContent,
		);
		expect(text).toHaveLength(2);
		expect(text[0]).toContain('06:14 - 06:29 ET');
		expect(text[0]).toContain('2 rows');
		expect(text[0]).toContain(
			'closed without MCEND, last row 2026-09-28 06:29 ET, replaced by new',
		);
		expect(text[0]).not.toContain('still running');
		expect(text[1]).toContain('still running');
		expect(closedData.rows).toHaveLength(3);
		expect(closedData.pipelineRowCount).toBe(3);
	});
});
