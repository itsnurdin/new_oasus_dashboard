// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RecordCards } from '@/app/(dashboard)/set-story/_components/record-cards';
import { SstTailCells } from '@/app/(dashboard)/set-story/_components/sst-subrow';
import { rtScanOnZeroSp } from '@/app/(dashboard)/set-story/_lib/rt-scan';
import { buildDayView } from '@/app/(dashboard)/set-story/_lib/view-model';
import { GlossaryLine, movedEntriesNote } from '@/components/glossary-line';
import { Table } from '@/components/ui/table';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';

afterEach(cleanup);

/** D38: the normal xPip row lists `fail RT [display]` + ONE `moved` marker; the chain entries are shown on the AQH row only. */
const T = '2026-10-14T03:46:00+00:00';
const BT = 'pass btSP - {AQH.btSP-2aSVyes}';

function stored(id: number, story: string, glossary: string[], status = 'None'): SstRecord {
	return {
		id,
		timestamp: T,
		date: '2026-10-14',
		story_action: story,
		type: null,
		detection_zone: 'Postzone',
		status,
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary,
	};
}

const PINK = stored(1, 'RT pink normal xPip #Set=1', ['pass RT - {RT Scan}', BT], '#tSP-3');
const ZERO = stored(2, 'nP-0SP AQH xPip', ['pass RTQ - {nonP-0SP.RTQ-3or3}']);

describe('D38 marker (GlossaryLine)', () => {
	it('renders fail RT, the marker where the entries were, then the rest; the marker carries the verbatim stored text', () => {
		const moved = { at: 1, entries: [BT, 'pass interrupt - {SVA.3-1regSVA}'] };
		const { container } = render(
			<GlossaryLine
				entries={['fail RT - {RT Scan}', '{MaxCap +1.2}']}
				addedAt={[0]}
				moved={moved}
			/>,
		);
		const items = Array.from(container.querySelectorAll('[data-slot="glossary-line"] > li'));
		expect(items).toHaveLength(3);
		expect(items[0].querySelector('[data-slot="glossary-added"]')).not.toBeNull();
		const marker = items[1].querySelector('[data-slot="glossary-moved"]') as HTMLElement;
		expect(marker).not.toBeNull();
		expect(items[1].querySelector('[data-kind]')).toBeNull();
		// visible text is the compact word, verbatim lower case, no CSS case transforms
		expect(marker.firstChild?.textContent).toBe('moved');
		expect(marker.className).not.toMatch(/uppercase|capitalize|lowercase|normal-case/);
		// title and sr-only text: the rule, the count and the stored entries verbatim
		const title = marker.getAttribute('title') ?? '';
		expect(title).toBe(movedEntriesNote(moved.entries));
		expect(title).toContain('display rule D38');
		expect(title).toContain(
			'2 entries stored on this row are displayed on the nP-0SP AQH row of this minute',
		);
		expect(title).toContain(`Stored text: ${BT}; pass interrupt - {SVA.3-1regSVA}`);
		const sr = marker.querySelector('.sr-only')?.textContent ?? '';
		expect(sr).toContain('display rule D38');
		expect(sr).toContain(BT);
		expect(sr).toContain('pass interrupt - {SVA.3-1regSVA}');
		// the visible entries do not list a moved entry
		expect(items[2].querySelector('[data-kind]')?.textContent).toBe('{MaxCap +1.2}');
		for (const li of [items[0], items[2]]) expect(li.textContent).not.toContain('btSP');
	});

	it('a single moved entry reads "1 entry"; the marker can sit after the last entry', () => {
		const { container } = render(
			<GlossaryLine
				entries={['fail RT - {RT Scan}']}
				addedAt={[0]}
				moved={{ at: 1, entries: [BT] }}
			/>,
		);
		const items = Array.from(container.querySelectorAll('[data-slot="glossary-line"] > li'));
		expect(items).toHaveLength(2);
		expect(
			items[1].querySelector('[data-slot="glossary-moved"]')?.getAttribute('title'),
		).toContain('1 entry stored on this row is displayed');
	});

	it('uses design tokens only (no raw colour, no dark: variant) and is unchanged without moved', () => {
		const { container } = render(
			<GlossaryLine entries={['fail RT - {RT Scan}']} moved={{ at: 1, entries: [BT] }} />,
		);
		const html = container.innerHTML;
		expect(html).not.toMatch(
			/dark:|#[0-9a-f]{3,8}\b|oklch|rgb\(|\b(?:bg|text|border)-(?:red|green|blue|zinc|emerald|slate|gray)-\d/,
		);
		const plain = render(<GlossaryLine entries={['fail RT - {RT Scan}']} addedAt={[0]} />);
		expect(plain.container.querySelector('[data-slot="glossary-moved"]')).toBeNull();
		expect(plain.container.querySelectorAll('li')).toHaveLength(1);
	});
});

describe('D38 table rows and cards (fxeth 14 Oct 03:46 shape)', () => {
	it('the table: the normal row has fail RT + marker and no btSP entry, status moves to the AQH row (D42); the AQH row keeps the copy', () => {
		const [pink, zero] = rtScanOnZeroSp([PINK, ZERO]);
		const { container } = render(
			<Table>
				<tbody>
					<tr>
						<SstTailCells record={pink} />
					</tr>
					<tr>
						<SstTailCells record={zero} />
					</tr>
				</tbody>
			</Table>,
		);
		const [pinkRow, zeroRow] = Array.from(container.querySelectorAll('tr'));
		const pinkEntries = Array.from(pinkRow.querySelectorAll('[data-kind]')).map(
			(el) => el.textContent,
		);
		expect(pinkEntries).toEqual(['fail RT - {RT Scan}']);
		expect(pinkRow.querySelectorAll('[data-slot="glossary-moved"]')).toHaveLength(1);
		expect(pinkRow.querySelector('[data-slot="glossary-added"]')).not.toBeNull();
		// D42: the status is shown on the AQH row only; the normal row shows one moved pill
		expect(pinkRow.querySelector('[data-slot="status-badge"]')).toBeNull();
		expect(pinkRow.querySelectorAll('[data-slot="status-moved-pill"]')).toHaveLength(1);
		const zeroEntries = Array.from(zeroRow.querySelectorAll('[data-kind]')).map(
			(el) => el.textContent,
		);
		expect(zeroEntries).toEqual(['pass RT - {RT Scan}', 'pass RTQ - {nonP-0SP.RTQ-3or3}', BT]);
		expect(zeroRow.querySelector('[data-slot="glossary-moved"]')).toBeNull();
		expect(zeroRow.querySelectorAll('[data-slot="glossary-copied"]')).toHaveLength(1);
		expect(zeroRow.querySelector('[data-slot="status-display"]')?.textContent).toContain(
			'#tSP-3',
		);
	});

	it('the cards show the same: marker on the normal card only', () => {
		const charts = toSetStoryCharts({
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: 'amarket-ethusd',
					zone: 'Zone 1',
					status: null,
					count: 2,
					records: [PINK, ZERO],
				},
			],
		});
		const view = buildDayView({
			charts,
			day: '2026-10-13',
			filters: { q: '', statuses: [], chart: 'all' },
			hiddenCharts: [],
			dir: 'asc',
		});
		const rows = view.sections.find((section) => section.chartLabel === 'aeth')?.rows ?? [];
		expect(rows).toHaveLength(2);
		const { container } = render(
			<RecordCards rows={rows} showChart={false} compact={false} tint={false} />,
		);
		const [pinkCard, zeroCard] = Array.from(
			container.querySelectorAll('[data-slot="sst-card"]'),
		);
		expect(pinkCard.querySelectorAll('[data-slot="glossary-moved"]')).toHaveLength(1);
		expect(
			Array.from(pinkCard.querySelectorAll('[data-kind]')).map((el) => el.textContent),
		).toEqual(['fail RT - {RT Scan}']);
		expect(zeroCard.querySelector('[data-slot="glossary-moved"]')).toBeNull();
		expect(zeroCard.querySelectorAll('[data-slot="glossary-copied"]')).toHaveLength(1);
	});
});
