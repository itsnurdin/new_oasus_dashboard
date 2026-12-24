// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TspTable } from '@/app/(dashboard)/tsp-log/_components/tsp-table';
import {
	buildTspLogData,
	flatLogItems,
	groupedLogItems,
	groupTspRows,
	type TspLogItem,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import type { SstPoint } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import { pipelineColumnsOf } from '@/lib/pipeline-columns';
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

/**
 * D62 (operator 2026-12-21): the TSP Log counts and shows the pips of the FrA records only. A record that carries pips
 * and no explicit story action is therefore a FrA close here, so the pips / total / subtotal assertions keep their
 * meaning; a record without pips keeps the generic 'story' action.
 */
let nextId = 1;
function sst(
	clock: string,
	status: string | null,
	pips: number | null = null,
	chart: SstPoint['chart'] = 'peth',
	storyAction?: string | null,
): SstPoint {
	return {
		id: nextId++,
		chart,
		timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
		status,
		pips,
		aqNum: null,
		storyAction:
			storyAction === undefined ? (pips === null ? 'story' : 'FrA1-cMR AC') : storyAction,
	};
}
const NONE = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] };
const flatItems = (rowsOf: Parameters<typeof flatLogItems>[0]) => flatLogItems(rowsOf, 'asc');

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
const data = buildTspLogData(
	{ ...NONE, peth: rows },
	createPrezoneIndex([]),
	{ from: '2026-09-09', to: '2026-09-09' },
	[sst('2026-09-08 18:05', '#tSP-1', 8.4), sst('2026-09-08 20:10', '#dePrio', -1.5)],
);
const COLUMNS = ['time', 'MC_id', 'MR', 'action', 'EntryType', 'AQnum', 'extraCol'];

function renderTable(items: readonly TspLogItem[], onToggleGroup = vi.fn()) {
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
		expect(row.getAttribute('data-ref')).toContain('peth · 8-9 Sep · 2026-09-08 18:05 ET');
		expect(row.getAttribute('data-ref')).toContain('tSP window 18:05-20:10 ET');
		expect(row.getAttribute('aria-label')).toBe(row.getAttribute('title'));
		expect(row.dataset.grey).toBe('true');
		expect(row.dataset.origin).toBe('pipeline');
		expect(row.textContent).toContain('not in Prezone yet');
		expect(screen.getByRole('columnheader', { name: 'extraCol' })).toBeTruthy();
		expect(screen.getByText('Tue 8 Sep 2026 ET')).toBeTruthy();
		// AQnum is empty on both rows and renders a dash; so do Side (read) and Broker order of an action row (D70: the Broker pips column is gone).
		expect(within(row).getAllByText('—')).toHaveLength(3);
	});

	it('shows Tag, Chart, Time, Kind, Status, Pips, Side (read), Broker order and the pipeline columns in order, then extras, no CrossNum, no Broker pips', async () => {
		renderTable(flatItems(data.rows));
		await screen.findByText('18:05');
		const names = screen.getAllByRole('columnheader').map((header) => header.textContent);
		expect(names).toEqual([
			'Tag',
			'Chart',
			...pipelineColumnsOf(COLUMNS, { variant: 'tsp-log' }).map((column) => column.label),
		]);
		expect(names).not.toContain('CrossNum');
		expect(names).not.toContain('Broker pips');
		expect(names.slice(0, 8)).toEqual([
			'Tag',
			'Chart',
			'Time',
			'Kind',
			'Status',
			'Pips',
			'Side (read)',
			'Broker order',
		]);
		expect(names.at(-1)).toBe('extraCol');
	});

	it('shows the status token verbatim and the pips with their sign and two decimals', async () => {
		renderTable(flatItems(data.rows));
		const open = (await screen.findByText('18:05')).closest('tr') as HTMLElement;
		const close = screen.getByText('20:10').closest('tr') as HTMLElement;
		expect(within(open).getByText('#tSP-1')).toBeTruthy();
		expect(within(open).getByText('8.40')).toBeTruthy();
		expect(within(close).getByText('#dePrio')).toBeTruthy();
		expect(within(close).getByText('-1.50')).toBeTruthy();
		expect(within(open).queryByText('+8.40')).toBeNull();
	});

	it('ends each trading day with one bold Total pips row carrying the day, counts and the sum', async () => {
		const { container } = renderTable(flatItems(data.rows));
		await screen.findByText('18:05');
		const totals = container.querySelectorAll<HTMLElement>('tr[data-slot="tsp-total"]');
		expect(totals).toHaveLength(1);
		const total = totals[0] as HTMLElement;
		expect(total.textContent).toContain('Total pips');
		expect(total.textContent).toContain('8-9 Sep');
		expect(total.textContent).toContain('1 window, 2 rows');
		expect(total.textContent).toContain('6.90');
		expect(total.getAttribute('data-day')).toBe('2026-09-09');
		const label = total.getAttribute('aria-label') ?? '';
		expect(label).toContain('Total pips');
		expect(label).toContain('8-9 Sep');
		expect(label).toContain('shown rows');
		expect(total.className).toContain('font-semibold');
		// It is the last row of the list.
		const all = Array.from(container.querySelectorAll('tbody tr[data-index]'));
		expect(all.at(-1)).toBe(total);
	});

	it('draws a sst-built boundary row like a pipeline row and marks its origin', async () => {
		const lone = buildTspLogData(
			NONE,
			createPrezoneIndex([]),
			{ from: '2026-09-09', to: '2026-09-09' },
			[sst('2026-09-09 02:00', '#tSP-3', 18.1, 'pbtc', 'Blue vGVA xPip')],
		);
		renderTable(flatItems(lone.rows));
		const row = (await screen.findByText('02:00')).closest('tr') as HTMLElement;
		expect(row.dataset.origin).toBe('sst');
		expect(row.dataset.chart).toBe('pbtc');
		expect(within(row).getByText('Blue vGVA xPip')).toBeTruthy();
		expect(within(row).getByText('#tSP-3')).toBeTruthy();
		expect(row.getAttribute('data-ref')).toContain('sst record');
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
		const tp = buildTspLogData(
			{ ...NONE, peth: withTp },
			createPrezoneIndex([]),
			{ from: '2026-09-09', to: '2026-09-09' },
			[sst('2026-09-08 18:05', '#tSP-1')],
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
			{ id: 'peth#2', cells: { time: '2026-09-08 16:30:00', action: 'a', MC_id: 'm' } },
		];
		const zoned = buildTspLogData(
			{ ...NONE, peth: mixed },
			createPrezoneIndex([
				{ chart: 'peth', timestamp: '2026-09-07T17:00:00Z', detectionZone: 'PreZone' },
			]),
			{ from: '2026-09-08', to: '2026-09-08' },
			[sst('2026-09-08 03:00', '#tSP-1')],
		);
		renderTable(flatItems(zoned.rows));
		const first = (await screen.findByText('03:00')).closest('tr') as HTMLElement;
		expect(first.textContent).toContain('Postzone');
		const second = screen.getByText('16:30').closest('tr') as HTMLElement;
		expect(second.textContent).toContain('Postzone');
	});

	it('has one sticky column strip outside the sideways scroller', async () => {
		const { container } = renderTable(flatItems(data.rows));
		await screen.findByText('18:05');
		const strip = container.querySelector('[data-slot="column-strip"]') as HTMLElement;
		expect(strip).not.toBeNull();
		expect(strip.className).toContain('sticky');
		expect(strip.closest('.overflow-x-auto')).toBeNull();
	});

	it('renders group headers that toggle, keep their row count and show the pips subtotal', async () => {
		const onToggle = vi.fn();
		const groups = groupTspRows(data.rows);
		renderTable(
			groupedLogItems(groups, new Set(groups.map((group) => group.key)), data.rows, 'asc'),
			onToggle,
		);
		const header = await screen.findByRole('button', { expanded: false });
		expect(header.textContent).toContain('MC m1');
		expect(header.textContent).toContain('2 rows');
		expect(header.textContent).toContain('6.90 pips');
		expect(screen.queryByText('18:05')).toBeNull();
		// The day total stays visible when the group is collapsed.
		expect(screen.getByText('Total pips', { exact: false })).toBeTruthy();
		fireEvent.click(header);
		expect(onToggle).toHaveBeenCalledWith('peth|m1');
	});

	it('shows the empty slot without rows', () => {
		renderTable([]);
		expect(screen.getByText('No data')).toBeTruthy();
	});
});

describe('TspTable: end-of-day Total pips row context and status cell', () => {
	it('names the chart in its Chart cell (one chart: the chip), and its title lists the charts', async () => {
		const { container } = renderTable(flatItems(data.rows));
		await screen.findByText('18:05');
		const total = container.querySelector('tr[data-slot="tsp-total"]') as HTMLElement;
		expect(total.querySelector('[data-slot="tsp-total-charts"]')?.textContent).toContain(
			'peth',
		);
		expect(total.getAttribute('aria-label')).toContain('charts: peth');
		expect(total.getAttribute('title')).toBe(total.getAttribute('aria-label'));
	});

	it('several charts: "N charts" in the cell, the names in the title and aria-label', async () => {
		const two = buildTspLogData(
			{
				...NONE,
				peth: [{ id: 'peth#0', cells: { time: '2026-09-08 18:05:00', action: 'a' } }],
				pbtc: [{ id: 'pbtc#0', cells: { time: '2026-09-08 18:05:00', action: 'b' } }],
			},
			createPrezoneIndex([]),
			{ from: '2026-09-09', to: '2026-09-09' },
			[
				sst('2026-09-08 18:05', '#tSP-1', 1, 'peth'),
				sst('2026-09-08 18:05', '#tSP-1', 2, 'pbtc'),
			],
		);
		const { container } = renderTable(flatItems(two.rows));
		await screen.findAllByText('18:05');
		const total = container.querySelector('tr[data-slot="tsp-total"]') as HTMLElement;
		expect(total.querySelector('[data-slot="tsp-total-charts"]')?.textContent).toContain(
			'2 charts',
		);
		expect(total.getAttribute('aria-label')).toContain('charts: peth, pbtc');
	});

	it('keeps its fill under the pointer (hover:bg-raised, not the 60 % row hover)', async () => {
		const { container } = renderTable(flatItems(data.rows));
		await screen.findByText('18:05');
		const total = container.querySelector('tr[data-slot="tsp-total"]') as HTMLElement;
		expect(total.className).toContain('hover:bg-raised');
		expect(total.className).not.toContain('hover:bg-raised/60');
	});

	it('draws the statuses of a minute on one line (no wrap) and gives the verbatim text as the title', async () => {
		const busy = buildTspLogData(
			{
				...NONE,
				peth: [{ id: 'peth#0', cells: { time: '2026-09-08 18:05:00', action: 'a' } }],
			},
			createPrezoneIndex([]),
			{ from: '2026-09-09', to: '2026-09-09' },
			[sst('2026-09-08 18:05', '#tSP-2 #shadowVoid', 1), sst('2026-09-08 18:05', '#dePrio')],
		);
		renderTable(flatItems(busy.rows));
		const row = (await screen.findByText('18:05')).closest('tr') as HTMLElement;
		const cell = row.querySelector('[data-slot="tsp-status"]') as HTMLElement;
		expect(cell.className).toContain('flex-nowrap');
		expect(cell.className).not.toContain('flex-wrap');
		expect(cell.getAttribute('title')).toBe('#tSP-2 #shadowVoid #dePrio');
		expect(within(cell).getByText('#shadowVoid')).toBeTruthy();
		expect(within(cell).getByText('#dePrio')).toBeTruthy();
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
	const closedData = buildTspLogData(
		{ ...NONE, fxeth: closed },
		createPrezoneIndex([]),
		{ from: '2026-09-28', to: '2026-09-28' },
		[sst('2026-09-28 06:14', '#tSP-1', null, 'fxeth')],
	);

	it('prints the closed label instead of still running, and keeps the counts', async () => {
		const groups = groupTspRows(closedData.rows);
		renderTable(groupedLogItems(groups, new Set(), closedData.rows, 'asc'));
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

describe('TspTable: iSP window rows', () => {
	const isp: PipelineRow[] = [
		{
			id: 'fxeth#0',
			cells: {
				time: '2026-09-09 02:00:00',
				MC_id: 'm',
				EntryType: 'SA(o)-2',
				AQGTAtype: 'FrA1-nMR AO',
			},
		},
		{
			id: 'fxeth#1',
			cells: {
				time: '2026-09-09 02:10:00',
				MC_id: 'm',
				ExitType: 'SA(c)-2',
				AQGTAtype: 'FrA1-nMR AC',
			},
		},
	];
	const ispData = buildTspLogData(
		{ ...NONE, fxeth: isp },
		createPrezoneIndex([]),
		{ from: '2026-09-09', to: '2026-09-09' },
		[
			sst('2026-09-09 01:50', '#iSP', null, 'fxeth', 'Inversion-nP-1SP'),
			sst('2026-09-09 02:00', 'None', null, 'fxeth', 'InV FrA1-nMR AO'),
			sst('2026-09-09 02:10', '#dePrio #iSP', 4.1, 'fxeth', 'InV FrA1-nMR AC'),
		],
	);

	it('shows the Kind pill, the side as read and the inverted broker order (Broker pips stay in the row model, no column, D70)', async () => {
		const { container } = renderTable(flatItems(ispData.rows));
		const open = (await screen.findByText('02:00')).closest('tr') as HTMLElement;
		const close = screen.getByText('02:10').closest('tr') as HTMLElement;
		expect(open.dataset.windowKind).toBe('iSP');
		expect(open.dataset.inverted).toBe('true');
		expect(within(open).getByText('iSP')).toBeTruthy();
		expect(within(open).getByText('Open Short')).toBeTruthy();
		expect(within(open).getByText('Open LONG (BUY)')).toBeTruthy();
		expect(open.getAttribute('data-ref')).toContain('iSP window 01:50-02:10 ET');
		expect(open.getAttribute('data-ref')).toContain('inverted');
		expect(within(close).getByText('Close LONG (SELL)')).toBeTruthy();
		expect(within(close).getByText('Close Short')).toBeTruthy();
		// D75: the Pips column of an iSP shows the inverted value (stored 4.10); no Broker pips column (D70).
		expect(within(close).getByText('-4.10')).toBeTruthy();
		expect(ispData.rows.find((row) => row.hhmm === '02:10')?.brokerPipsCentis).toBe(-410);
		expect(within(close).queryByText('4.10')).toBeNull();
		const header = screen.getByRole('columnheader', { name: /Broker order/ });
		expect(header.textContent).toBe('Broker order');
		expect(header.getAttribute('title') ?? '').not.toContain('UNVERIFIED');
		expect(document.body.textContent).not.toContain('UNVERIFIED');
		expect(
			container.querySelector('[data-slot="tsp-total"] [data-slot="tsp-kind"]'),
		).not.toBeNull();
	});

	it('closes the day with a Total pips (iSP) row that holds the inverted sum (D75)', async () => {
		const { container } = renderTable(flatItems(ispData.rows));
		await screen.findByText('02:00');
		const total = container.querySelector('tr[data-slot="tsp-total"]') as HTMLElement;
		expect(total.textContent).toContain('Total pips (iSP)');
		expect(total.querySelector('[data-slot="tsp-total-pips"]')?.textContent).toBe('-4.10');
		// D70: no Broker pips column, so the broker sum is only in the title of the Total row.
		expect(total.querySelector('[data-slot="tsp-total-broker-pips"]')).toBeNull();
		expect(total.getAttribute('title')).toContain('Broker pips -4.10');
		expect(total.getAttribute('title')).toContain('iSP window');
		expect(total.getAttribute('title')).not.toContain('UNVERIFIED');
		expect(total.getAttribute('title')).toContain('Broker pips');
	});
});

describe('TspTable: Broker order of a row that is no order (D-51 E2)', () => {
	const rows: PipelineRow[] = [
		{
			id: 'fxeth#0',
			cells: {
				time: '2026-09-09 02:00:00',
				MC_id: 'm',
				EntryType: 'BA(o)-1',
				AQGTAtype: 'GTA MR1-FpFA0',
			},
		},
		{
			id: 'fxeth#1',
			cells: {
				time: '2026-09-09 02:05:00',
				MC_id: 'm',
				EntryType: 'BA(o)-1',
				AQGTAtype: 'FrA1-nMR AO',
			},
		},
	];
	const data = buildTspLogData(
		{ ...NONE, fxeth: rows },
		createPrezoneIndex([]),
		{ from: '2026-09-09', to: '2026-09-09' },
		[
			sst('2026-09-09 01:50', '#tSP-1', null, 'fxeth', 'FSP'),
			sst('2026-09-09 02:05', '#shadowVoid', null, 'fxeth', 'FrA1-nMR AO'),
			sst('2026-09-09 03:00', '#dePrio', null, 'fxeth', 'cMCE'),
		],
	);

	it('shows a dash for a row with no order record and the reason for a refused order, no UNVERIFIED anywhere', async () => {
		renderTable(flatItems(data.rows));
		const plain = (await screen.findByText('02:00')).closest('tr') as HTMLElement;
		const shadow = screen.getByText('02:05').closest('tr') as HTMLElement;
		const broker = plain.querySelector('[data-slot="tsp-broker"]');
		expect(broker?.textContent).toContain('—');
		// F6: the bare dash has a text for a screen reader, like the pips cells.
		expect(broker?.querySelector('.sr-only')?.textContent).toBe(' (no order)');
		expect(within(shadow).getByText('No order (shadowVoid)')).toBeTruthy();
		const holder = screen.getByText('01:50').closest('tr') as HTMLElement;
		expect(holder.querySelector('[data-slot="tsp-side"] .sr-only')?.textContent).toBe(
			' (no side)',
		);
		expect(document.body.textContent).not.toContain('UNVERIFIED');
	});
});
