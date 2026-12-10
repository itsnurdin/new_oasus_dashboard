// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RecordCards } from '@/app/(dashboard)/set-story/_components/record-cards';
import { SstTailCells } from '@/app/(dashboard)/set-story/_components/sst-subrow';
import { recordMatches } from '@/app/(dashboard)/set-story/_lib/filters';
import { rtScanOnZeroSp } from '@/app/(dashboard)/set-story/_lib/rt-scan';
import { buildDayView } from '@/app/(dashboard)/set-story/_lib/view-model';
import { Table } from '@/components/ui/table';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import { REAL_RT_PAIRS, recordsOfPair } from '../lib/rt-scan-pairs';

afterEach(cleanup);

/**
 * D42 (operator 2026-12-10, "kenapa double status #tsp, harusnya milik nP-0SP AQH xPip"): the stored status of a split
 * pair (one status per pair, stored on the pink / Blue VA2 normal row) is shown on the nP-0SP AQH row only. The AQH row
 * shows the badge(s) with the `display` pill in place of its stored `None`; the normal row shows ONE `moved` pill.
 * Stored values stay stored. aeth 2026-10-14 02:03 (sst ids 41623 / 41624).
 */
const T = '2026-10-14T02:03:00+00:00';
const CONTEXT = 'aeth · 13-14 Oct · 2026-10-14 02:03 ET';

function stored(id: number, story: string, glossary: string[], status: string): SstRecord {
	return {
		id,
		timestamp: T,
		date: '2026-10-14',
		story_action: story,
		type: null,
		detection_zone: 'Prezone',
		status,
		pips: null,
		aq_num: 5.8,
		aq_type: null,
		action: null,
		glossary,
	};
}
const pinkOf = (status: string, story = 'RT pink normal xPip #Set=1') =>
	stored(41623, story, ['pass RT - {RT Scan}', 'pass btSP - {neutral}'], status);
const zeroOf = (status = 'None') =>
	stored(41624, 'nP-0SP AQH xPip', ['pass RTQ - {nonP-0SP.RTQ-3or3}'], status);

function renderRows(records: SstRecord[]) {
	const shown = rtScanOnZeroSp(records);
	const view = render(
		<Table>
			<tbody>
				{shown.map((record) => (
					<tr key={record.id} data-id={record.id}>
						<SstTailCells record={record} context={CONTEXT} />
					</tr>
				))}
			</tbody>
		</Table>,
	);
	return { shown, ...view };
}
const rowOf = (container: HTMLElement, id: number) =>
	container.querySelector(`tr[data-id="${id}"]`) as HTMLElement;
const badgeTexts = (row: HTMLElement) =>
	Array.from(row.querySelectorAll('[data-slot="status-badge"] > *'), (node) => node.textContent);

describe('rtScanOnZeroSp: which rows move their status', () => {
	it('a pair with a status: the normal row is flagged moved, the AQH row shows the tokens; stored values are untouched', () => {
		const [pink, zero] = rtScanOnZeroSp([pinkOf('#tSP-3'), zeroOf()]);
		expect(pink.displayStatusMoved).toBe(true);
		expect(zero.displayStatus).toBe('#tSP-3');
		expect([pink.status, zero.status]).toEqual(['#tSP-3', 'None']);
	});

	it('every status moves, also #isoeGVA and a combination', () => {
		for (const status of ['#isoeGVA', '#tSP-2 #isoeGVA', '#iSP', '#dePrio']) {
			const [pink, zero] = rtScanOnZeroSp([pinkOf(status), zeroOf()]);
			expect(pink.displayStatusMoved, status).toBe(true);
			expect(zero.displayStatus, status).toBe(status);
		}
	});

	it('a pair without a status moves nothing', () => {
		const [pink, zero] = rtScanOnZeroSp([pinkOf('None'), zeroOf()]);
		expect(pink.displayStatusMoved).toBeUndefined();
		expect(zero.displayStatus).toBeUndefined();
	});

	it('a normal row WITHOUT an AQH partner keeps its status (no flag)', () => {
		const [alone] = rtScanOnZeroSp([pinkOf('#tSP-3')]);
		expect(alone.displayStatusMoved).toBeUndefined();
		const [other] = rtScanOnZeroSp([
			pinkOf('#tSP-3'),
			{ ...zeroOf(), timestamp: '2026-10-14T02:04:00+00:00' },
		]);
		expect(other.displayStatusMoved).toBeUndefined();
	});

	it('Blue VA2 (the AQH row stores the RT Scan): the normal row moves its status too', () => {
		const blue = stored(1, 'RT Blue VA2 normal xPip #Set=1', ['pass btSP - {x}'], '#tSP-1');
		const zero = stored(
			2,
			'nP-0SP AQH xPip',
			['pass RT - {RT Scan}', 'pass RTQ - {y}'],
			'None',
		);
		const [shownBlue, shownZero] = rtScanOnZeroSp([blue, zero]);
		expect(shownBlue.displayStatusMoved).toBe(true);
		expect(shownZero.displayStatus).toBe('#tSP-1');
	});

	it('the filter still reads the stored status: the normal row matches #tSP, the AQH row does not', () => {
		const [pink, zero] = rtScanOnZeroSp([pinkOf('#tSP-3'), zeroOf()]);
		const filters = { q: '', statuses: ['tsp'], chart: 'all' } as const;
		expect(recordMatches(pink, filters)).toBe(true);
		expect(recordMatches(zero, filters)).toBe(false);
	});
});

describe('D42 table rows (aeth 2026-10-14 02:03)', () => {
	it('the normal row shows one moved pill and no status badge; the pill title and sr-only text carry the stored text and the context', () => {
		const { container } = renderRows([pinkOf('#tSP-3'), zeroOf()]);
		const pink = rowOf(container, 41623);
		expect(badgeTexts(pink)).toEqual([]);
		const pills = pink.querySelectorAll('[data-slot="status-moved-pill"]');
		expect(pills).toHaveLength(1);
		expect(pills[0]?.textContent).toContain('moved');
		const title = pills[0]?.getAttribute('title') ?? '';
		expect(title).toContain('display rule D42');
		expect(title).toContain('Stored text: #tSP-3');
		expect(title).toContain(CONTEXT);
		expect(pills[0]?.querySelector('.sr-only')?.textContent).toContain('#tSP-3');
		expect(pills[0]?.querySelector('.sr-only')?.textContent).toContain(CONTEXT);
	});

	it('the AQH row shows the status once, as a display badge: no second badge and no stored None badge', () => {
		const { container } = renderRows([pinkOf('#tSP-3'), zeroOf()]);
		const zero = rowOf(container, 41624);
		expect(badgeTexts(zero)).toEqual(['#tSP-3']);
		const shown = zero.querySelector('[data-slot="status-display"]');
		expect(shown?.querySelector('[data-status-class="tsp"]')?.textContent).toBe('#tSP-3');
		const pill = shown?.querySelector('[data-slot="status-display-pill"]');
		expect(pill?.textContent).toContain('display');
		// nothing hidden: the stored None of this record stays in the title and the screen-reader text
		expect(pill?.getAttribute('title')).toContain('Stored text of this record: None');
		expect(pill?.querySelector('.sr-only')?.textContent).toContain('None');
		expect(zero.querySelector('[data-slot="status-moved-pill"]')).toBeNull();
	});

	it('#isoeGVA keeps its stored text verbatim on the AQH row', () => {
		const { container } = renderRows([pinkOf('#isoeGVA'), zeroOf()]);
		expect(badgeTexts(rowOf(container, 41624))).toEqual(['#isoeGVA']);
		expect(badgeTexts(rowOf(container, 41623))).toEqual([]);
	});

	it('a pair without a status renders as before: both rows keep their stored None badge, no pill', () => {
		const { container } = renderRows([pinkOf('None'), zeroOf()]);
		expect(badgeTexts(rowOf(container, 41623))).toEqual(['None']);
		expect(badgeTexts(rowOf(container, 41624))).toEqual(['None']);
		expect(container.querySelector('[data-slot="status-moved-pill"]')).toBeNull();
		expect(container.querySelector('[data-slot="status-display"]')).toBeNull();
	});

	it('an AQH row that stores a status of its own keeps that badge next to the display badge', () => {
		const { container } = renderRows([pinkOf('#tSP-3'), zeroOf('#iSP')]);
		expect(badgeTexts(rowOf(container, 41624))).toEqual(['#iSP', '#tSP-3']);
	});

	it('no re-casing and no raw colour on the pills', () => {
		const { container } = renderRows([pinkOf('#tSP-3'), zeroOf()]);
		expect(container.innerHTML).not.toMatch(/uppercase|capitalize|dark:/);
	});
});

describe('D42 cards', () => {
	it('the normal card shows one moved pill, the AQH card the display badge; each pill names the card context', () => {
		const charts = toSetStoryCharts({
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: 'amarket-ethusd',
					zone: 'Zone 1',
					status: null,
					count: 2,
					records: [pinkOf('#tSP-3'), zeroOf()],
				},
			],
		});
		const view = buildDayView({
			charts,
			day: '2026-10-14',
			filters: { q: '', statuses: [], chart: 'all' },
			hiddenCharts: [],
			dir: 'asc',
		});
		const rows = view.sections.find((section) => section.chartLabel === 'aeth')?.rows ?? [];
		const { container } = render(
			<RecordCards rows={rows} showChart={false} compact={false} tint={false} />,
		);
		const [pinkCard, zeroCard] = Array.from(
			container.querySelectorAll('[data-slot="sst-card"]'),
		);
		expect(pinkCard.querySelectorAll('[data-slot="status-moved-pill"]')).toHaveLength(1);
		expect(pinkCard.querySelector('[data-slot="status-badge"]')).toBeNull();
		expect(
			pinkCard.querySelector('[data-slot="status-moved-pill"]')?.getAttribute('title'),
		).toContain('aeth · 13-14 Oct · 2026-10-14 02:03 ET');
		expect(zeroCard.querySelector('[data-slot="status-moved-pill"]')).toBeNull();
		expect(
			Array.from(
				zeroCard.querySelectorAll('[data-slot="status-badge"] > *'),
				(n) => n.textContent,
			),
		).toEqual(['#tSP-3']);
	});
});

describe('D42 over the real pairs of the Sept + Oct 2026 golden set', () => {
	it('every pair with a stored status moves it (20 visible changes), every other pair keeps its rows; stored status never changes', () => {
		let moved = 0;
		REAL_RT_PAIRS.forEach((pair, index) => {
			const stored = recordsOfPair(pair, index);
			const [normal, zero] = rtScanOnZeroSp(stored);
			expect([normal.status, zero.status], pair.ts).toEqual([
				stored[0].status,
				stored[1].status,
			]);
			if (pair.status === 'None') {
				expect(normal.displayStatusMoved, pair.ts).toBeUndefined();
				expect(zero.displayStatus, pair.ts).toBeUndefined();
				return;
			}
			moved += 1;
			expect(normal.displayStatusMoved, pair.ts).toBe(true);
			expect(zero.displayStatus, pair.ts).toBe(pair.status);
		});
		expect(moved).toBe(20);
		expect(REAL_RT_PAIRS).toHaveLength(64);
	});
});
