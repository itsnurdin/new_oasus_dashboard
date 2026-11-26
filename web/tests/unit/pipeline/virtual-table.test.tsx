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
const box = { width: 800, height: VIEWPORT };
const originals = {
	rect: HTMLElement.prototype.getBoundingClientRect,
	offsetHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight'),
	offsetWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'),
};

beforeAll(() => {
	HTMLElement.prototype.getBoundingClientRect = () =>
		({ ...box, top: 0, left: 0, right: box.width, bottom: box.height, x: 0, y: 0 }) as DOMRect;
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
