// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
	SstHeadRow,
	SstTailCells,
	ZoneCell,
} from '@/app/(dashboard)/set-story/_components/sst-subrow';
import { AqNum, formatAqNum } from '@/components/aq-num';
import { ChartBadge } from '@/components/chart-badge';
import { GlossaryLine } from '@/components/glossary-line';
import { STATUS_BADGE_VARIANT, StatusBadge } from '@/components/status-badge';
import { StoryAction, TOKEN_ROLE_CLASS, TokenPill } from '@/components/token-pill';
import { Table } from '@/components/ui/table';
import { chartById } from '@/config/charts';
import { STATUS_TONE } from '@/lib/status-class';
import type { SstRecord } from '@/schemas/sst';

afterEach(cleanup);

const RECASE = /(^|\s)(uppercase|lowercase|capitalize)(\s|$)/;

function classesOf(root: HTMLElement): string[] {
	return [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))].map(
		(element) => element.getAttribute('class') ?? '',
	);
}

describe('StatusBadge', () => {
	it('renders one badge per token with its class, text verbatim', () => {
		const { container } = render(<StatusBadge status="#isoeGVA #dePrio" />);
		const badges = Array.from(container.querySelectorAll('[data-status-class]'));
		expect(
			badges.map((badge) => [badge.textContent, badge.getAttribute('data-status-class')]),
		).toEqual([
			['#isoeGVA', 'isoegva'],
			['#dePrio', 'deprio'],
		]);
		expect(badges[0].className).toContain('text-violet');
		expect(badges[1].className).toContain('text-warning');
	});

	it.each([
		['#tSP-2', 'text-success'],
		['#shadowVoid', 'text-secondary-foreground'],
		['eGVA #tSP-1', 'ring-primary/40'],
		['#iSP', 'text-info'],
		['None', 'hatch'],
	])('%s uses %s', (status, expected) => {
		const { container } = render(<StatusBadge status={status} />);
		const badge = container.querySelector('[data-status-class]');
		expect(badge?.textContent).toBe(status);
		expect(badge?.className).toContain(expected);
	});

	it('#shadowVoid is its own class (not legacy): neutral badge, verbatim, no legacy tooltip', () => {
		const { container } = render(<StatusBadge status="#shadowVoid" />);
		expect(container.querySelector('[data-status-class="legacy"]')).toBeNull();
		const badge = container.querySelector('[data-status-class="shadowvoid"]');
		expect(badge?.textContent).toBe('#shadowVoid');
		expect(badge?.hasAttribute('title')).toBe(false);
		expect(badge?.className).toContain('bg-secondary');
		expect(badge?.className).not.toContain('border-dashed');
	});

	it('#dePrio #shadowVoid is two badges with their own roles', () => {
		const { container } = render(<StatusBadge status="#dePrio #shadowVoid" />);
		const classes = Array.from(container.querySelectorAll('[data-status-class]')).map((badge) =>
			badge.getAttribute('data-status-class'),
		);
		expect(classes).toEqual(['deprio', 'shadowvoid']);
	});

	it('marks unknown tokens as legacy outline with the full text in the tooltip', () => {
		const { container } = render(<StatusBadge status="iWinner-1" />);
		const badge = container.querySelector('[data-status-class="legacy"]');
		expect(badge?.textContent).toBe('iWinner-1');
		expect(badge?.getAttribute('title')).toContain('iWinner-1');
		expect(badge?.className).toContain('border-border');
	});

	it('marks the legacy token #iso-egva as legacy outline with a tooltip', () => {
		const { container } = render(<StatusBadge status="#iso-egva" />);
		const badge = container.querySelector('[data-status-class="legacy"]');
		expect(badge?.textContent).toBe('#iso-egva');
		expect(badge?.getAttribute('title')).toBe('Legacy status token: #iso-egva');
		expect(badge?.className).toContain('border-dashed');
	});

	it('keeps a legacy token next to a known one, each as its own badge', () => {
		const { container } = render(<StatusBadge status="iWinner-1 #dePrio" />);
		const classes = Array.from(container.querySelectorAll('[data-status-class]')).map((badge) =>
			badge.getAttribute('data-status-class'),
		);
		expect(classes).toEqual(['legacy', 'deprio']);
	});

	it('shows null as a visible None', () => {
		const { container } = render(<StatusBadge status={null} />);
		expect(container.textContent).toBe('None');
	});

	it('maps every class to the tone of lib/status-class', () => {
		for (const [statusClass, tone] of Object.entries(STATUS_TONE)) {
			const variant = STATUS_BADGE_VARIANT[statusClass as keyof typeof STATUS_TONE];
			expect(variant).toBe(tone === 'primary' ? 'default' : tone);
		}
	});

	it('never re-cases the text', () => {
		const { container } = render(<StatusBadge status="#dePrio #iSP" />);
		expect(classesOf(container).some((value) => RECASE.test(value))).toBe(false);
	});
});

describe('TokenPill / StoryAction', () => {
	it.each([
		['RT pink normal xPip #Set=1 #setjoin=1', 'generic,generic,generic,pip,set,set'],
		['0SP Blue cMCE #Set=0 #setjoin=1', 'generic,generic,generic,set,set'],
		['RT pink normal xPip #Set=3 #setjoin=2', 'generic,generic,generic,pip,set,set'],
		['0SP Blue cMCE #Set=0 #setjoin=0', 'generic,generic,generic,set,set'],
		['0SP pink cMCE #Set=5 #setjoin=5', 'generic,generic,generic,set,set'],
	])(
		'D47: "%s" prints #setjoin=N verbatim as a Set pill (same class as #Set=N, not generic)',
		(value, roles) => {
			const { container } = render(<StoryAction value={value} />);
			const pills = Array.from(container.querySelectorAll('[data-slot="token-pill"]'));
			expect(pills.map((pill) => pill.textContent).join(' ')).toBe(value);
			expect(pills.map((pill) => pill.getAttribute('data-role')).join(',')).toBe(roles);
			const join = pills[pills.length - 1] as HTMLElement;
			const set = pills[pills.length - 2] as HTMLElement;
			expect(join.className).toContain(TOKEN_ROLE_CLASS.set);
			expect(join.className).not.toContain(TOKEN_ROLE_CLASS.generic);
			expect(join.className).toBe(set.className);
			expect(container.querySelector('.sr-only')?.textContent).toBe(value);
			expect(container.querySelector('[title]')?.getAttribute('title')).toBe(value);
			expect(classesOf(container).some((cls) => RECASE.test(cls))).toBe(false);
		},
	);

	it('renders tokens verbatim with no uppercase class', () => {
		const { container } = render(<StoryAction value="RT pink normal xPip #Set=3" />);
		const pills = Array.from(container.querySelectorAll('[data-slot="token-pill"]'));
		expect(pills.map((pill) => pill.textContent)).toEqual([
			'RT',
			'pink',
			'normal',
			'xPip',
			'#Set=3',
		]);
		expect(pills.map((pill) => pill.getAttribute('data-role'))).toEqual([
			'generic',
			'generic',
			'generic',
			'pip',
			'set',
		]);
		expect(classesOf(container).some((value) => RECASE.test(value))).toBe(false);
		expect(container.querySelector('[title]')?.getAttribute('title')).toBe(
			'RT pink normal xPip #Set=3',
		);
	});

	it('FrA2-cMR AC | EZreg: no lone "|" pill, EZreg is ONE marker pill, full text in title and screen-reader text', () => {
		const value = 'FrA2-cMR AC | EZreg';
		const { container } = render(<StoryAction value={value} />);
		const pills = Array.from(container.querySelectorAll('[data-slot="token-pill"]'));
		expect(pills.map((pill) => [pill.textContent, pill.getAttribute('data-role')])).toEqual([
			['FrA2-cMR', 'generic'],
			['AC', 'generic'],
			['EZreg', 'marker'],
		]);
		expect(pills.some((pill) => pill.textContent === '|')).toBe(false);
		expect(container.querySelector('[title]')?.getAttribute('title')).toBe(value);
		expect(container.querySelector('.sr-only')?.textContent).toBe(value);
	});

	it('keeps {FSP range = 11 minutes} as one marker pill next to its label', () => {
		const { container } = render(<StoryAction value="FrA1-nMR AO {FSP range = 11 minutes}" />);
		const pills = Array.from(container.querySelectorAll('[data-slot="token-pill"]'));
		expect(pills.map((pill) => [pill.textContent, pill.getAttribute('data-role')])).toEqual([
			['FrA1-nMR', 'generic'],
			['AO', 'generic'],
			['{FSP range = 11 minutes}', 'marker'],
		]);
	});

	it('styles the marker role with tokens only (card ink, foreground ring), not the generic fill', () => {
		expect(TOKEN_ROLE_CLASS.marker).toContain('text-foreground');
		expect(TOKEN_ROLE_CLASS.marker).toContain('ring-foreground');
		expect(TOKEN_ROLE_CLASS.marker).not.toBe(TOKEN_ROLE_CLASS.generic);
		const { container } = render(<TokenPill token="FSP" />);
		expect(container.firstElementChild?.getAttribute('data-role')).toBe('marker');
	});

	it('styles roles from the token class map', () => {
		const { container } = render(<TokenPill token="#Set=12" />);
		expect(container.firstElementChild?.className).toContain(
			TOKEN_ROLE_CLASS.set.split(' ')[0],
		);
		expect(container.textContent).toBe('#Set=12');
	});

	it('renders null as an em dash', () => {
		const { container } = render(<StoryAction value={null} />);
		expect(container.textContent).toBe('—');
	});
});

describe('GlossaryLine', () => {
	it('keeps each entry character for character and colours the verdict', () => {
		const entries = ['fail interrupt - {FHR-EZreg.3-2}', 'pass RTQ - {nonP-0SP.RTQ-3or3}'];
		const { container } = render(<GlossaryLine entries={entries} />);
		const items = Array.from(container.querySelectorAll('li'));
		expect(items.map((item) => item.textContent)).toEqual(entries);
		expect(
			container.querySelector('[data-verdict="fail"] .text-destructive')?.textContent,
		).toBe('fail');
		expect(container.querySelector('[data-verdict="pass"] .text-success')?.textContent).toBe(
			'pass',
		);
	});

	it('shows text outside the grammar raw with a marker', () => {
		const { container } = render(<GlossaryLine entries={['odd text {x']} />);
		const raw = container.querySelector('[data-kind="raw"]');
		expect(raw?.textContent).toBe('odd text {xraw');
	});

	it('shows a plain {tag} verbatim without the raw marker', () => {
		const { container } = render(<GlossaryLine entries={['{MaxCap +7.1}']} />);
		expect(container.querySelector('[data-kind="plain"]')?.textContent).toBe('{MaxCap +7.1}');
		expect(container.querySelector('[data-kind="raw"]')).toBeNull();
	});

	it('styles a void result neutral, not as an error', () => {
		const { container } = render(
			<GlossaryLine entries={['invalid void - {VoidRTQattempt.PoffPost-1}']} />,
		);
		expect(container.querySelector('.text-destructive')).toBeNull();
	});

	it('renders an empty glossary as an em dash', () => {
		const { container } = render(<GlossaryLine entries={[]} />);
		expect(container.textContent).toBe('—');
	});
});

describe('AqNum and ChartBadge', () => {
	it('formats null as an em dash, never 0', () => {
		expect(formatAqNum(null)).toBe('—');
		expect(formatAqNum(4.2)).toBe('+4.2');
		expect(formatAqNum(-1.5)).toBe('-1.5');
		expect(formatAqNum(0)).toBe('0');
		expect(formatAqNum(4.2, false)).toBe('4.2');
		const { container } = render(<AqNum value={null} />);
		expect(container.textContent).toContain('—');
		expect(container.textContent).not.toContain('0');
	});

	it('colours signed values', () => {
		const { container } = render(<AqNum value={-2} />);
		expect(container.firstElementChild?.className).toContain('text-destructive');
	});

	it('shows the chart id verbatim and a raw pair for an unknown chart', () => {
		const known = render(<ChartBadge chart={chartById('fxeth')} pair="fx-ethusd" showVenue />);
		expect(known.container.textContent).toContain('fxeth');
		expect(known.container.textContent).toContain('FE');
		cleanup();
		const unknown = render(<ChartBadge chart={undefined} pair="mystery-pair" />);
		expect(unknown.container.textContent).toContain('mystery-pair');
	});
});

describe('ZoneCell legacy zone marker (D10) and the tail cells', () => {
	const record: SstRecord = {
		id: 55,
		timestamp: '2025-05-02T00:40:00+00:00',
		date: '2025-05-02',
		story_action: 'pink vGVA xPip ~ AO @00:40',
		type: 'pink',
		detection_zone: 'Postzone',
		status: 'iWinner-1',
		pips: 17.6,
		aq_num: 17.6,
		aq_type: 'vGVA',
		action: 'Action Close',
		glossary: [],
	};

	function renderCells(value: SstRecord) {
		return render(
			<Table>
				<tbody>
					<tr>
						<ZoneCell record={value} />
						<SstTailCells record={value} />
					</tr>
				</tbody>
			</Table>,
		);
	}

	it('renders a record with zone "" and flags it with a legacy "zone -" marker', () => {
		const { container } = renderCells({ ...record, zone: '' });
		const marker = container.querySelector('[data-slot="legacy-zone"]');
		expect(marker?.textContent).toBe('zone \u2014');
		expect(marker?.getAttribute('title')).toContain('Legacy');
		expect(container.textContent).toContain('pink vGVA xPip ~ AO @00:40');
		expect(container.textContent).toContain('Postzone');
	});

	it.each([
		['a real zone', 'Zone 1'],
		['an absent zone (v1 grouped records carry none)', undefined],
	])('shows no marker for %s', (_label, zone) => {
		const { container } = renderCells({ ...record, zone });
		expect(container.querySelector('[data-slot="legacy-zone"]')).toBeNull();
	});
});

describe('SstHeadRow column order', () => {
	function headOf(props: React.ComponentProps<typeof SstHeadRow>) {
		const { container } = render(
			<Table>
				<SstHeadRow {...props} />
			</Table>,
		);
		return {
			container,
			labels: Array.from(container.querySelectorAll('th')).map((th) => th.textContent),
		};
	}

	it('lists Detection zone, Time, Story action, AQ #, Glossary, Status, Max CAP', () => {
		expect(headOf({ showChart: false }).labels).toEqual([
			'Detection zone',
			'Time (ET)',
			'Story action',
			'AQ #',
			'Glossary',
			'Status',
			'Max CAP',
		]);
	});

	it('adds Chart after Time in the merged table and drops Type, Pips, AQ type, Action', () => {
		const { labels } = headOf({ showChart: true });
		expect(labels.slice(0, 3)).toEqual(['Detection zone', 'Time (ET)', 'Chart']);
		for (const gone of ['Type', 'Pips', 'AQ type', 'Action']) {
			expect(labels).not.toContain(gone);
		}
	});

	it('darkens the column header in the recap tone and draws no coloured underline', () => {
		const detail = headOf({ showChart: false }).container.querySelector('thead');
		expect(detail?.className ?? '').not.toContain('border-pair');
		const recap = headOf({ showChart: false, tone: 'recap' }).container.querySelector('thead');
		expect(recap?.className).toContain('bg-recap-head');
		expect(recap?.className).not.toContain('border-pair');
	});

	it('explains the Max CAP fields in the column header title', () => {
		const { container } = headOf({ showChart: false });
		const th = Array.from(container.querySelectorAll('th')).find(
			(cell) => cell.textContent === 'Max CAP',
		);
		expect(th?.getAttribute('title')).toContain('max_cap');
	});
});
