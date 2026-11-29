// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChartSwitcher } from '@/app/(dashboard)/single-story/_components/chart-switcher';
import { LogicCard } from '@/app/(dashboard)/single-story/_components/logic-card';
import { McSection } from '@/app/(dashboard)/single-story/_components/mc-section';
import { SingleKpis } from '@/app/(dashboard)/single-story/_components/single-kpis';
import {
	buildPipelineView,
	groupByMc,
	type PipelineInput,
	verdictOf,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { PIPELINE_LABELS } from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

vi.mock('next/link', () => ({
	default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
		<a href={href} {...rest}>
			{children}
		</a>
	),
}));

afterEach(cleanup);

const COLUMNS = ['time', 'MR', 'MC_id', 'action'] as const;
function pipelineRow(id: string, time: string, mcId: string, mr = ''): PipelineRow {
	return { id, cells: { time, MR: mr, MC_id: mcId, action: '' } };
}
const input = (row: PipelineRow): PipelineInput => ({
	time: row.cells.time,
	mcId: row.cells.MC_id,
	mr: row.cells.MR,
	action: row.cells.action,
	entryType: '',
	exitType: '',
});
const RANGE = { from: '2026-09-02', to: '2026-09-02' };
const ROWS = [
	pipelineRow('a', '2026-09-01 15:27:00', 'm1'),
	pipelineRow('b', '2026-09-02 03:00:00', 'm1', 'MCEND'),
	pipelineRow('c', '2026-09-02 04:00:00', ''),
	pipelineRow('d', '2026-09-01 18:00:00', ''),
];

describe('ChartSwitcher', () => {
	it('is a labelled nav of links (no tablist), marks the active chart and keeps the search', () => {
		render(<ChartSwitcher active="fxeth" search="?start=2026-09-08&end=2026-09-08" />);
		const nav = screen.getByRole('navigation', { name: 'Chart' });
		expect(nav.querySelectorAll('a')).toHaveLength(6);
		expect(screen.queryByRole('tablist')).toBeNull();
		const active = screen.getByRole('link', { name: 'fxeth' });
		expect(active.getAttribute('aria-current')).toBe('page');
		expect(active.getAttribute('href')).toBe(
			'/single-story/fxeth?start=2026-09-08&end=2026-09-08',
		);
	});
});

describe('LogicCard', () => {
	it('shows the verdict, keeps the rule closed and lists the crossing MCs inside', () => {
		const view = buildPipelineView('peth', ROWS, input, createPrezoneIndex([]), RANGE);
		const groups = groupByMc(view);
		const verdict = verdictOf('peth', groups);
		const { container } = render(
			<LogicCard
				verdict={verdict}
				crossing={groups.filter((group) => group.mcId === 'm1')}
			/>,
		);
		expect(screen.getByText('1 MC cross 17:00 ET in this range')).toBeTruthy();
		const details = container.querySelector('details');
		expect(details?.hasAttribute('open')).toBe(false);
		expect(details?.textContent).toContain('MC m1');
		expect(container.innerHTML).not.toMatch(/Mother/i);
	});
});

describe('McSection', () => {
	const view = buildPipelineView('peth', ROWS, input, createPrezoneIndex([]), RANGE);
	const groups = groupByMc(view);

	it('renders every MC card, a fallback card for rows without MC id, tags and context refs', () => {
		const { container } = render(
			<McSection chart="peth" groups={groups} columns={COLUMNS} rowCount={view.length} />,
		);
		expect(container.querySelectorAll('[data-slot="mc-card"]')).toHaveLength(2);
		expect(screen.getByText('MC m1')).toBeTruthy();
		expect(screen.getByText('No MC id (2 rows)')).toBeTruthy();
		const rows = container.querySelectorAll('[data-slot="pipeline-row"]');
		expect(rows).toHaveLength(3);
		for (const row of rows) {
			expect(row.getAttribute('data-ref')).toMatch(/^peth · \d+-\d+ \w+ · /);
			expect(row.getAttribute('title')).toBe(row.getAttribute('data-ref'));
		}
		expect(container.querySelector('[data-kind="carry"]')).not.toBeNull();
		expect(container.querySelector('[data-grey="true"]')).not.toBeNull();
		expect(container.innerHTML).not.toMatch(/Mother/i);
	});

	it('shows ONE shared sticky header strip with the twelve columns in order', () => {
		const { container } = render(
			<McSection chart="peth" groups={groups} columns={COLUMNS} rowCount={view.length} />,
		);
		const strips = container.querySelectorAll('[data-slot="column-strip"]');
		expect(strips).toHaveLength(1);
		const strip = strips[0] as HTMLElement;
		expect(strip.className).toContain('sticky');
		expect(strip.closest('.overflow-x-auto')).toBeNull();
		expect(Array.from(strip.querySelectorAll('th')).map((th) => th.textContent)).toEqual([
			'Tag',
			...PIPELINE_LABELS.filter((label) => label !== 'TpPdLtime').flatMap((label) =>
				label === 'AQnum' ? [label, 'TpPdLtime'] : [label],
			),
		]);
	});

	it('gives every card table the same fixed column widths as the strip', () => {
		const { container } = render(
			<McSection chart="peth" groups={groups} columns={COLUMNS} rowCount={view.length} />,
		);
		const widths = (table: Element) =>
			Array.from(table.querySelectorAll('col')).map(
				(col) => (col as HTMLElement).style.width,
			);
		const strip = widths(
			container.querySelector('[data-slot="column-strip"] table') as Element,
		);
		expect(strip.length).toBe(13);
		for (const table of container.querySelectorAll('[data-slot="mc-card"] table')) {
			expect(table.className).toContain('table-fixed');
			expect(widths(table)).toEqual(strip);
		}
	});

	it('tags rows: grey rows by kind, every other row with its zone', () => {
		const { container } = render(
			<McSection chart="peth" groups={groups} columns={COLUMNS} rowCount={view.length} />,
		);
		const tags = Array.from(container.querySelectorAll('[data-slot="pipeline-row"]')).map(
			(row) => (row.querySelector('td') as HTMLElement).textContent,
		);
		expect(tags.sort()).toEqual(['Postzone', 'carry · Postzone', 'not in Prezone yet']);
	});

	it('says No data when the chart has no rows', () => {
		render(<McSection chart="aeth" groups={[]} columns={COLUMNS} rowCount={0} />);
		expect(screen.getByText('No data for aeth')).toBeTruthy();
	});
});

describe('SingleKpis', () => {
	it('shows four tiles with the carry-over note and no icon badges', () => {
		const { container } = render(
			<SingleKpis
				kpis={{ total: 9, shown: 9, active: 4, pre: 3, post: 6, last: null }}
				mcCount={3}
				carried={1}
			/>,
		);
		expect(container.querySelectorAll('[data-slot="kpi-tile"]')).toHaveLength(4);
		expect(screen.getByText('1 carried over')).toBeTruthy();
		expect(container.querySelector('svg')).toBeNull();
	});
});
