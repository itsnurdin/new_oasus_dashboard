// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RecordCards } from '@/app/(dashboard)/set-story/_components/record-cards';
import { SstTailCells } from '@/app/(dashboard)/set-story/_components/sst-subrow';
import { rtScanOnZeroSp } from '@/app/(dashboard)/set-story/_lib/rt-scan';
import { buildDayView } from '@/app/(dashboard)/set-story/_lib/view-model';
import { GlossaryLine } from '@/components/glossary-line';
import { Table } from '@/components/ui/table';
import { toSetStoryCharts } from '@/services/sst/mappers';
import { REAL_RT_PAIRS, recordsOfPair } from '../lib/rt-scan-pairs';

afterEach(cleanup);

/** peth 6 Sep 04:06 (golden g2-17): #tSP-2, btSP-2 and interrupt on the pink row. Lucid stage4_singlestory.md group_51 / 5YxYiNszdAbC. */
const PAIR_INDEX = REAL_RT_PAIRS.findIndex(
	(pair) =>
		pair.pair === 'poly-ethusd' &&
		pair.ts.startsWith('2026-09-06 04:06') &&
		pair.status === '#tSP-2',
);
const PAIR = REAL_RT_PAIRS[PAIR_INDEX];
const COPIES = ['pass btSP - {AQH.btSP-2}', 'pass interrupt - {SVA.3-1regSVA}'];

describe('D37 display of the copied chain entries (glossary column)', () => {
	it('marks each copy with a display pill whose title holds the rule, the source row and the stored text; stored entries stay unmarked', () => {
		const entries = ['pass RT - {RT Scan}', 'pass RTQ - {nonP-0SP.RTQ-3or3}', ...COPIES];
		const { container } = render(
			<GlossaryLine
				entries={entries}
				copiedAt={[2, 3]}
				copiedFrom="RT pink normal xPip #Set=2"
			/>,
		);
		const items = Array.from(container.querySelectorAll('li'));
		expect(items[0].querySelector('[data-slot="glossary-copied"]')).toBeNull();
		expect(items[1].querySelector('[data-slot="glossary-copied"]')).toBeNull();
		for (const [at, text] of [
			[2, COPIES[0]],
			[3, COPIES[1]],
		] as const) {
			const pill = items[at].querySelector('[data-slot="glossary-copied"]');
			expect(pill?.textContent).toContain('display');
			const title = pill?.getAttribute('title') ?? '';
			expect(title).toContain('display rule D37');
			expect(title).toContain('RT pink normal xPip #Set=2');
			expect(title).toContain(text);
			// the entry text itself stays verbatim (no rewriting, no case change)
			expect(items[at].querySelector('[data-kind="parsed"]')?.textContent).toBe(text);
		}
	});

	it('the screen-reader text of a copy is short (display copy of the <story_action> row); the full stored text stays in the title', () => {
		const { container } = render(
			<GlossaryLine
				entries={['pass RTQ - {nonP-0SP.RTQ-3or3}', COPIES[0]]}
				copiedAt={[1]}
				copiedFrom="RT pink normal xPip #Set=2"
			/>,
		);
		const pill = container.querySelector('[data-slot="glossary-copied"]');
		expect(pill?.querySelector('.sr-only')?.textContent?.trim()).toBe(
			'(display copy of the RT pink normal xPip #Set=2 row)',
		);
		expect(pill?.getAttribute('title')).toContain(`Stored text: ${COPIES[0]}`);
	});

	it('is unchanged without copiedAt (no marker anywhere)', () => {
		const { container } = render(<GlossaryLine entries={COPIES} />);
		expect(container.querySelector('[data-slot="glossary-copied"]')).toBeNull();
		expect(container.textContent).toBe(COPIES.join(''));
	});

	it('D34 and D37 markers are independent (an entry is one or the other)', () => {
		const { container } = render(
			<GlossaryLine
				entries={['fail RT - {RT Scan}', COPIES[0]]}
				addedAt={[0]}
				copiedAt={[1]}
				copiedFrom="x"
			/>,
		);
		expect(container.querySelectorAll('[data-slot="glossary-added"]')).toHaveLength(1);
		expect(container.querySelectorAll('[data-slot="glossary-copied"]')).toHaveLength(1);
	});
});

describe('D37 table rows and cards', () => {
	it('the AQH row shows the copies and a display status badge in place of its None; the pink row shows a D38 moved marker and a D42 status-moved pill, no D37 mark', () => {
		const [pink, zero] = rtScanOnZeroSp(recordsOfPair(PAIR, 0));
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
		// pink row (D38): no chain entry as a visible glossary item, one moved marker holds the stored text, stored
		// status badge, no D37 pill
		expect(
			Array.from(pinkRow.querySelectorAll('[data-kind]')).map((el) => el.textContent),
		).toEqual(['fail RT - {RT Scan}']);
		expect(
			pinkRow.querySelector('[data-slot="glossary-moved"]')?.getAttribute('title'),
		).toContain('pass btSP - {AQH.btSP-2}; pass interrupt - {SVA.3-1regSVA}');
		expect(pinkRow.querySelector('[data-slot="glossary-copied"]')).toBeNull();
		expect(pinkRow.querySelector('[data-slot="status-display"]')).toBeNull();
		// D42: the status is shown on the AQH row only; the normal row shows one moved pill and no badge
		expect(pinkRow.querySelector('[data-slot="status-badge"]')).toBeNull();
		expect(pinkRow.querySelectorAll('[data-slot="status-moved-pill"]')).toHaveLength(1);
		// AQH row: RT -> RTQ -> btSP -> interrupt, two display pills
		const lines = Array.from(zeroRow.querySelectorAll('[data-slot="glossary-line"] > li')).map(
			(li) => li.querySelector('[data-kind]')?.textContent,
		);
		expect(lines).toEqual(['pass RT - {RT Scan}', 'pass RTQ - {nonP-0SP.RTQ-3or3}', ...COPIES]);
		expect(zeroRow.querySelectorAll('[data-slot="glossary-copied"]')).toHaveLength(2);
		// status (D42): the display badge stands in place of the stored None badge, marked
		const shown = zeroRow.querySelector('[data-slot="status-display"]');
		expect(shown).not.toBeNull();
		expect(shown?.textContent).toContain('#tSP-2');
		expect(shown?.textContent).toContain('display');
		expect(
			shown?.querySelector('[data-slot="status-display-pill"]')?.getAttribute('title'),
		).toContain('display rule D37');
		expect(shown?.querySelector('[data-status-class="tsp"]')?.textContent).toBe('#tSP-2');
		expect(shown?.className).not.toContain('mt-1');
		// the stored None badge is not drawn (its text stays in the pill title), no flex-col group of two badges
		const stored = Array.from(zeroRow.querySelectorAll('[data-slot="status-badge"]'))
			.filter((badge) => !shown?.contains(badge))
			.map((badge) => badge.textContent);
		expect(stored).toEqual([]);
		expect(zeroRow.querySelector('[data-slot="status-group"]')).toBeNull();
		expect(
			shown?.querySelector('[data-slot="status-display-pill"]')?.getAttribute('title'),
		).toContain('Stored text of this record: None');
	});

	it('a pair without chain and without status renders as before (no D37 mark)', () => {
		const plain = REAL_RT_PAIRS.findIndex(
			(pair) =>
				!pair.normal.some((entry) => entry.includes('btSP')) && pair.status === 'None',
		);
		const [, zero] = rtScanOnZeroSp(recordsOfPair(REAL_RT_PAIRS[plain], 0));
		const { container } = render(
			<Table>
				<tbody>
					<tr>
						<SstTailCells record={zero} />
					</tr>
				</tbody>
			</Table>,
		);
		expect(container.querySelector('[data-slot="glossary-copied"]')).toBeNull();
		expect(container.querySelector('[data-slot="status-display"]')).toBeNull();
	});

	it('the card layout shows the copies and the display status badge on the AQH card only', () => {
		const charts = toSetStoryCharts({
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: PAIR.pair,
					zone: 'Zone 1',
					status: null,
					count: 2,
					records: recordsOfPair(PAIR, 0),
				},
			],
		});
		const view = buildDayView({
			charts,
			day: '2026-09-05',
			filters: { q: '', statuses: [], chart: 'all' },
			hiddenCharts: [],
			dir: 'asc',
		});
		const rows = view.sections.find((section) => section.chartLabel === 'peth')?.rows ?? [];
		const { container } = render(
			<RecordCards rows={rows} showChart={false} compact={false} tint={false} />,
		);
		const [pinkCard, zeroCard] = Array.from(
			container.querySelectorAll('[data-slot="sst-card"]'),
		);
		expect(pinkCard.querySelector('[data-slot="glossary-copied"]')).toBeNull();
		expect(pinkCard.querySelector('[data-slot="status-display"]')).toBeNull();
		expect(zeroCard.querySelectorAll('[data-slot="glossary-copied"]')).toHaveLength(2);
		expect(zeroCard.querySelector('[data-slot="status-display"]')?.textContent).toContain(
			'#tSP-2',
		);
	});
});
