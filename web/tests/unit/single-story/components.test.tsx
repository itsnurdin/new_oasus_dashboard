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
/** Both days: since D41 the rows of MC m1 are listed only on its owner day (09-01), so a range holds both. */
const BOTH_DAYS = { from: '2026-09-01', to: '2026-09-02' };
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
	it('D57: the rule is a closed foot details; the verdict and the crossing MCs sit inside, no title', () => {
		const view = buildPipelineView('peth', ROWS, input, createPrezoneIndex([]), BOTH_DAYS);
		const groups = groupByMc(view);
		const verdict = verdictOf('peth', groups);
		const { container } = render(
			<LogicCard
				chart="peth"
				verdict={verdict}
				crossing={groups.filter((group) => group.mcId === 'm1')}
			/>,
		);
		const details = container.querySelector('details');
		expect(details?.hasAttribute('open')).toBe(false);
		expect(details?.querySelector('summary')?.textContent).toBe(
			'17:00 ET rule and the MCs that cross it',
		);
		expect(details?.querySelector('[data-slot="logic-verdict"]')?.textContent).toBe(
			'1 MC cross 17:00 ET in this range',
		);
		expect(details?.querySelector('summary [data-slot="logic-verdict"]')).toBeNull();
		expect(details?.textContent).toContain('MC-1 · m1');
		expect(screen.queryByText('Trading day result')).toBeNull();
		expect(screen.queryByText(/Trading day logic/)).toBeNull();
		expect(container.innerHTML).not.toMatch(/Mother/i);
	});
});

describe('McSection', () => {
	const view = buildPipelineView('peth', ROWS, input, createPrezoneIndex([]), BOTH_DAYS);
	const groups = groupByMc(view);

	it('renders every MC card, a fallback card for rows without MC id, tags and context refs', () => {
		const { container } = render(
			<McSection chart="peth" groups={groups} columns={COLUMNS} rowCount={view.length} />,
		);
		expect(container.querySelectorAll('[data-slot="mc-card"]')).toHaveLength(2);
		expect(screen.getByText('MC-1')).toBeTruthy();
		expect(screen.getByText('No MC id')).toBeTruthy();
		expect(screen.getAllByText('2 rows')).toHaveLength(2);
		const rows = container.querySelectorAll('[data-slot="pipeline-row"]');
		expect(rows).toHaveLength(4);
		for (const row of rows) {
			expect(row.getAttribute('data-ref')).toMatch(/^peth · \d+(?: \w+)?-\d+ \w+ · /);
			expect(row.getAttribute('title')).toBe(row.getAttribute('data-ref'));
		}
		expect(container.querySelector('[data-kind="tail"]')).not.toBeNull();
		expect(container.querySelector('[data-kind="carry"]')).toBeNull();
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
			...PIPELINE_LABELS.filter((label) => label !== 'TpPdLtime' && label !== 'TpPdLnum')
				.map((label) => (label === 'AQGTAtype' ? 'StoryChar' : label))
				.flatMap((label) =>
					label === 'AQnum' ? [label, 'TpPdLtime', 'TpPdLnum'] : [label],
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
		expect(tags.sort()).toEqual(['Postzone', 'Postzone', 'noPZ', 'tail · Postzone']);
		const abbr = container.querySelector('[data-slot="pipeline-row"] abbr') as HTMLElement;
		expect(abbr.textContent).toBe('noPZ');
		expect(abbr.getAttribute('title')).toBe('not in Prezone yet');
		const summaries = Array.from(
			container.querySelectorAll('[data-slot="mc-card"] summary'),
			(node) => node.textContent ?? '',
		).join(' | ');
		expect(summaries).toContain('noPZ = not in Prezone yet 1');
	});

	it('titles the cards MC-1, MC-2 ... by order of appearance, keeps the no-MC-id card, and bolds the span', () => {
		const rows = [
			pipelineRow('a', '2026-09-02 03:00:00', 'm1', 'MCEND'),
			pipelineRow('b', '2026-09-02 04:00:00', ''),
			pipelineRow('c', '2026-09-02 05:00:00', 'm2'),
		];
		const many = buildPipelineView('peth', rows, input, createPrezoneIndex([]), RANGE);
		const manyGroups = groupByMc(many);
		expect(manyGroups.map((group) => group.ordinal)).toEqual([1, 0, 2]);
		const { container } = render(
			<McSection chart="peth" groups={manyGroups} columns={COLUMNS} rowCount={many.length} />,
		);
		const titles = Array.from(
			container.querySelectorAll('[data-slot="mc-card"] summary span:first-child'),
		).map((node) => node.textContent);
		expect(titles).toEqual(['MC-1', 'No MC id', 'MC-2']);
		expect(container.innerHTML).not.toContain('MC m1');
		const span = container.querySelector('[data-slot="mc-span"]');
		expect(span?.className).toContain('font-bold');
		expect(span?.className).toContain('text-sm');
		expect(span?.textContent).toMatch(/^2026-09-02 03:00 ET -> /);
	});

	it('shows StoryChar one char per line (no " | "), the raw value as the cell title', () => {
		const raw = 'pink normal xPip | nonPersonal-0.SP AQH xPip | FrA1-cMR AO';
		const row: PipelineRow = {
			id: 's',
			cells: {
				time: '2026-09-02 03:18:00',
				MR: '1',
				MC_id: 'm9',
				action: '',
				AQGTAtype: raw,
			},
		};
		const one = buildPipelineView('abtc', [row], input, createPrezoneIndex([]), RANGE);
		const { container } = render(
			<McSection
				chart="abtc"
				groups={groupByMc(one)}
				columns={[...COLUMNS, 'AQGTAtype']}
				rowCount={one.length}
			/>,
		);
		const cell = container.querySelector('[data-slot="story-char"]') as HTMLElement;
		expect(cell).not.toBeNull();
		// One char = one Set Story token pill (the B separator " | " is the only split; spaces stay inside the pill).
		const lines = Array.from(cell.querySelectorAll('li'));
		expect(
			lines.map((li) =>
				Array.from(
					li.querySelectorAll('[data-slot="token-pill"]'),
					(pill) => pill.textContent,
				),
			),
		).toEqual([['pink normal xPip'], ['nonPersonal-0.SP AQH xPip'], ['FrA1-cMR AO']]);
		expect(lines[0].querySelector('[data-slot="token-pill"]')?.getAttribute('data-role')).toBe(
			'pip',
		);
		expect(cell.textContent).not.toContain('|');
		expect(cell.closest('td')?.getAttribute('title')).toBe(raw);
	});

	it.each([
		[
			'FrA2-cMR AC | EZreg',
			[
				['FrA2-cMR AC', 'generic'],
				['EZreg', 'marker'],
			],
		],
		[
			'pink normal xPip | cMCE',
			[
				['pink normal xPip', 'pip'],
				['cMCE', 'generic'],
			],
		],
		[
			'preAQ turn eGVA trigger | #2-postMCE marker',
			[
				['preAQ turn eGVA trigger', 'generic'],
				['#2-postMCE marker', 'generic'],
			],
		],
		['FSP', [['FSP', 'marker']]],
		[
			'FrA1-nMR AO {FSP range = 11 minutes}',
			[['FrA1-nMR AO {FSP range = 11 minutes}', 'marker']],
		],
		['invalid-nonPersonal-1.SP AQH xPip', [['invalid-nonPersonal-1.SP AQH xPip', 'pip']]],
	])('StoryChar %s: one pill per char with its role, no "|" pill', (raw, expected) => {
		const row: PipelineRow = {
			id: 'x',
			cells: {
				time: '2026-09-02 03:20:00',
				MR: '1',
				MC_id: 'm9',
				action: '',
				AQGTAtype: raw,
			},
		};
		const one = buildPipelineView('abtc', [row], input, createPrezoneIndex([]), RANGE);
		const { container } = render(
			<McSection
				chart="abtc"
				groups={groupByMc(one)}
				columns={[...COLUMNS, 'AQGTAtype']}
				rowCount={one.length}
			/>,
		);
		const cell = container.querySelector('[data-slot="story-char"]') as HTMLElement;
		const pills = Array.from(cell.querySelectorAll('[data-slot="token-pill"]'));
		expect(pills.map((pill) => [pill.textContent, pill.getAttribute('data-role')])).toEqual(
			expected,
		);
		expect(cell.textContent).not.toContain('|');
		expect(cell.closest('td')?.getAttribute('title')).toBe(raw);
	});

	it('renders an empty StoryChar cell as nothing (no list)', () => {
		const row: PipelineRow = {
			id: 'e',
			cells: { time: '2026-09-02 03:19:00', MR: '1', MC_id: 'm9', action: '', AQGTAtype: '' },
		};
		const one = buildPipelineView('abtc', [row], input, createPrezoneIndex([]), RANGE);
		const { container } = render(
			<McSection
				chart="abtc"
				groups={groupByMc(one)}
				columns={[...COLUMNS, 'AQGTAtype']}
				rowCount={one.length}
			/>,
		);
		expect(container.querySelector('[data-slot="story-char"]')).toBeNull();
	});

	it('names the section "Single Story encounter list"', () => {
		render(<McSection chart="peth" groups={groups} columns={COLUMNS} rowCount={view.length} />);
		expect(screen.getByRole('heading', { name: /Single Story encounter list/ })).toBeTruthy();
		expect(screen.queryByText(/Pipeline by Magnetic Cycle/)).toBeNull();
	});

	it('D50: No data carries the `data gap` pill when the range note is given, none without it', () => {
		const note =
			'display rule D50: no data: US DST change day, Nov data starts cold at TD 11-02; x';
		const { container, rerender } = render(
			<McSection
				chart="aeth"
				groups={[]}
				columns={COLUMNS}
				rowCount={0}
				emptyGapNote={note}
			/>,
		);
		const pill = container.querySelector('[data-slot="data-gap-pill"]');
		expect(pill?.firstChild?.textContent).toBe('data gap');
		expect(pill?.getAttribute('title')).toBe(note);
		expect(screen.getByText(/No data for aeth/)).toBeTruthy();
		rerender(<McSection chart="aeth" groups={[]} columns={COLUMNS} rowCount={0} />);
		expect(container.querySelector('[data-slot="data-gap-pill"]')).toBeNull();
	});

	it('says No data when the chart has no rows', () => {
		render(<McSection chart="aeth" groups={[]} columns={COLUMNS} rowCount={0} />);
		expect(screen.getByText('No data for aeth')).toBeTruthy();
	});
});

describe('SingleKpis', () => {
	const kpis = { total: 9, shown: 9, active: 4, pre: 3, post: 6, last: null };

	it('shows four tiles with the 17:00 crossing note (D41: no carried-over MCs) and no icon badges', () => {
		const { container } = render(<SingleKpis kpis={kpis} mcCount={3} crossing={1} />);
		expect(container.querySelectorAll('[data-slot="kpi-tile"]')).toHaveLength(4);
		expect(screen.getByText('1 cross 17:00 ET')).toBeTruthy();
		expect(container.textContent).not.toMatch(/carried/);
		expect(container.querySelector('svg')).toBeNull();
	});

	it('says none cross 17:00 ET when no MC of the range passes the cut', () => {
		render(<SingleKpis kpis={kpis} mcCount={3} crossing={0} />);
		expect(screen.getByText('none cross 17:00 ET')).toBeTruthy();
	});
});
