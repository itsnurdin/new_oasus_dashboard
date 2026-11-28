// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TspTable } from '@/app/(dashboard)/single-story/_components/tsp-table';
import {
	buildTspData,
	flatItems,
	groupedItems,
	groupTspRows,
} from '@/app/(dashboard)/single-story/_lib/tsp-view';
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
		expect(screen.getByRole('columnheader', { name: 'Time (ET)' })).toBeTruthy();
		expect(screen.getByRole('columnheader', { name: 'extraCol' })).toBeTruthy();
		expect(screen.getByText('Tue 8 Sep 2026 ET')).toBeTruthy();
		expect(screen.getAllByText('—')).toHaveLength(2);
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
