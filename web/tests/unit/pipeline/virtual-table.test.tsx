// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { nextSort, type VirtualColumn, VirtualTable } from '@/components/virtual-table';

interface Row {
	id: string;
	n: number;
}

const ROWS: Row[] = Array.from({ length: 5000 }, (_, index) => ({ id: `r${index}`, n: index }));
const COLUMNS: VirtualColumn<Row>[] = [
	{ id: 'id', header: 'id', cell: (row) => row.id },
	{ id: 'n', header: 'n', align: 'end', cell: (row) => row.n },
];
const VIEWPORT = 400;
const ROW_HEIGHT = 40;

/** happy-dom has no layout: give every element a fixed box so the virtualizer sees a viewport. */
const box = { width: 800, height: VIEWPORT, top: 0 };
const originals = {
	rect: HTMLElement.prototype.getBoundingClientRect,
	offsetHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight'),
	offsetWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'),
};

beforeAll(() => {
	HTMLElement.prototype.getBoundingClientRect = () =>
		({
			...box,
			left: 0,
			right: box.width,
			bottom: box.top + box.height,
			x: 0,
			y: box.top,
		}) as DOMRect;
	Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
		configurable: true,
		get: () => box.height,
	});
	Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
		configurable: true,
		get: () => box.width,
	});
	Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
		configurable: true,
		get: () => box.height,
	});
	Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
		configurable: true,
		get: () => box.width,
	});
});

afterAll(() => {
	HTMLElement.prototype.getBoundingClientRect = originals.rect;
	if (originals.offsetHeight)
		Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originals.offsetHeight);
	if (originals.offsetWidth)
		Object.defineProperty(HTMLElement.prototype, 'offsetWidth', originals.offsetWidth);
	// The client size stubs live on HTMLElement.prototype; removing them restores Element's getters.
	Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
	Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
});

afterEach(cleanup);

function renderTable(props: Partial<Parameters<typeof VirtualTable<Row>>[0]> = {}) {
	return render(
		<VirtualTable<Row>
			label="Pipeline rows of peth"
			columns={COLUMNS}
			rows={ROWS}
			getRowKey={(row) => row.id}
			rowHeight={ROW_HEIGHT}
			overscan={2}
			height={VIEWPORT}
			{...props}
		/>,
	);
}

describe('VirtualTable', () => {
	it.each(['box', 'page'] as const)(
		'makes the %s scroll region keyboard focusable and named',
		(scroll) => {
			renderTable({ scroll });
			const region = screen.getByRole('region', { name: 'Pipeline rows of peth' });
			expect(region.getAttribute('tabindex')).toBe('0');
			expect(region.getAttribute('data-slot')).toBe('virtual-table');
		},
	);

	it('renders only a window of the 5000 rows', async () => {
		renderTable();
		const table = screen.getByRole('table', { name: 'Pipeline rows of peth' });
		expect(table.getAttribute('aria-rowcount')).toBe('5001');
		// The viewport is measured in an effect, so the first rows appear after mount.
		expect(await screen.findByText('r0')).toBeTruthy();
		const bodyRows = table.querySelectorAll('tbody tr[data-index]');
		expect(bodyRows.length).toBeGreaterThan(0);
		expect(bodyRows.length).toBeLessThan(50);
		expect(screen.queryByText('r4999')).toBeNull();
	});

	it('reports header clicks as none -> asc -> desc -> none', () => {
		const onSortChange = vi.fn();
		renderTable({ onSortChange, sort: null });
		fireEvent.click(screen.getByRole('button', { name: /^n/ }));
		expect(onSortChange).toHaveBeenLastCalledWith({ columnId: 'n', direction: 'asc' });
		expect(nextSort({ columnId: 'n', direction: 'asc' }, 'n')).toEqual({
			columnId: 'n',
			direction: 'desc',
		});
		expect(nextSort({ columnId: 'n', direction: 'desc' }, 'n')).toBeNull();
		expect(nextSort({ columnId: 'n', direction: 'desc' }, 'id')).toEqual({
			columnId: 'id',
			direction: 'asc',
		});
	});

	it('marks the sorted header with aria-sort', () => {
		renderTable({ onSortChange: () => {}, sort: { columnId: 'n', direction: 'desc' } });
		const headers = screen.getAllByRole('columnheader');
		expect(headers.map((header) => header.getAttribute('aria-sort'))).toEqual([
			'none',
			'descending',
		]);
	});

	it('renders the empty slot when there are no rows', () => {
		renderTable({ rows: [], empty: <p>No data for peth</p> });
		expect(screen.getByText('No data for peth')).toBeTruthy();
	});
});

describe('VirtualTable page scroller', () => {
	it('windows 5000 rows with the page as scroller (no inner scroll box)', async () => {
		const { container } = renderTable({ scroll: 'page', height: undefined });
		const table = screen.getByRole('table', { name: 'Pipeline rows of peth' });
		expect(table.getAttribute('aria-rowcount')).toBe('5001');
		expect(await screen.findByText('r0')).toBeTruthy();
		const wrapper = container.querySelector('[data-slot="virtual-table"]') as HTMLElement;
		expect(wrapper.dataset.scroll).toBe('page');
		expect(wrapper.style.height).toBe('');
		expect(table.querySelectorAll('tbody tr[data-index]').length).toBeLessThan(80);
		expect(screen.queryByText('r4999')).toBeNull();
	});

	it('keeps the header strip sticky outside the sideways scroller and the widths shared', async () => {
		const { container } = renderTable({
			scroll: 'page',
			height: undefined,
			columns: [
				{ id: 'id', header: 'id', width: 120, cell: (row) => row.id },
				{ id: 'n', header: 'n', width: 80, cell: (row) => row.n },
			],
		});
		await screen.findByText('r0');
		const strip = container.querySelector('[data-slot="column-strip"]') as HTMLElement;
		expect(strip.className).toContain('sticky');
		expect(strip.closest('.overflow-x-auto')).toBeNull();
		const widths = (root: Element) =>
			Array.from(root.querySelectorAll('col')).map((col) => (col as HTMLElement).style.width);
		const table = screen.getByRole('table', { name: 'Pipeline rows of peth' });
		expect(widths(strip)).toEqual(['120px', '80px']);
		expect(widths(table)).toEqual(['120px', '80px']);
		expect(table.className).toContain('table-fixed');
	});

	it('applies per-row attributes and renders a full-width row for separators', async () => {
		renderTable({
			scroll: 'page',
			rows: ROWS.slice(0, 5),
			rowProps: (row) => ({ title: `ref ${row.id}`, 'data-ref': `ref ${row.id}` }),
			fullRow: (row) => (row.n === 1 ? <b>separator one</b> : null),
		});
		expect(await screen.findByText('separator one')).toBeTruthy();
		const first = (await screen.findByText('r0')).closest('tr') as HTMLElement;
		expect(first.getAttribute('title')).toBe('ref r0');
		expect(first.dataset.ref).toBe('ref r0');
		expect(screen.queryByText('r1')).toBeNull();
	});
});

/** Heights of every body row of the table: spacers + rendered rows. */
function totalHeight(table: HTMLElement): number {
	return Array.from(table.querySelectorAll<HTMLElement>('tbody tr')).reduce(
		(sum, tr) => sum + Number.parseFloat(tr.style.height || '0'),
		0,
	);
}
const indexesOf = (table: HTMLElement) =>
	Array.from(table.querySelectorAll<HTMLElement>('tbody tr[data-index]')).map((tr) =>
		Number(tr.dataset.index),
	);

describe('VirtualTable row height change (density toggle)', () => {
	it.each(['box', 'page'] as const)(
		're-measures in %s mode: spacers follow the new height',
		async (scroll) => {
			const view = renderTable({ scroll, height: scroll === 'box' ? VIEWPORT : undefined });
			await screen.findByText('r0');
			view.rerender(
				<VirtualTable<Row>
					label="Pipeline rows of peth"
					columns={COLUMNS}
					rows={ROWS}
					getRowKey={(row) => row.id}
					rowHeight={20}
					overscan={2}
					scroll={scroll}
					height={scroll === 'box' ? VIEWPORT : undefined}
				/>,
			);
			const table = screen.getByRole('table', { name: 'Pipeline rows of peth' });
			await vi.waitFor(() => expect(totalHeight(table)).toBe(ROWS.length * 20));
		},
	);
});

const setScrollY = (value: number) =>
	Object.defineProperty(window, 'scrollY', { configurable: true, get: () => value });

describe('VirtualTable page scroller with a scroll margin', () => {
	afterEach(() => {
		box.top = 0;
		setScrollY(0);
	});
	it('follows window scroll: window moves, spacers add up to rows * rowHeight', async () => {
		box.top = 300;
		renderTable({ scroll: 'page', height: undefined });
		const table = screen.getByRole('table', { name: 'Pipeline rows of peth' });
		await screen.findByText('r0');
		expect(totalHeight(table)).toBe(ROWS.length * ROW_HEIGHT);
		setScrollY(8300);
		fireEvent.scroll(window);
		await vi.waitFor(() => expect(indexesOf(table)[0]).toBeGreaterThan(150));
		const indexes = indexesOf(table);
		// (8300 - margin 300) / 40 = row 200 at the top of the viewport.
		expect(indexes[0]).toBeLessThanOrEqual(200);
		expect(indexes[indexes.length - 1]).toBeGreaterThanOrEqual(200);
		expect(screen.queryByText('r0')).toBeNull();
		expect(totalHeight(table)).toBe(ROWS.length * ROW_HEIGHT);
	});
});
