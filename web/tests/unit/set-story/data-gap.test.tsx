// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MergedTable } from '@/app/(dashboard)/set-story/_components/merged-table';
import { RecordCards } from '@/app/(dashboard)/set-story/_components/record-cards';
import { SstTailCells } from '@/app/(dashboard)/set-story/_components/sst-subrow';
import { buildDayView, storedVisibleCharts } from '@/app/(dashboard)/set-story/_lib/view-model';
import { Table } from '@/components/ui/table';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';

afterEach(cleanup);

/**
 * D39 on the Set Story rows of an affected chart (display only): a row inside a documented hole, the iSP opened and the
 * close row of the MC that spans the hole (fxeth 16 / 17 Oct 2026, operator report 2026-12-09; the cMCE sits at 17 Oct 06:55 since migration 099) show ONE `data gap` pill.
 */
let nextId = 1;
function stored(
	timestamp: string,
	story: string,
	status = 'None',
	glossary: string[] = [],
): SstRecord {
	nextId += 1;
	return {
		id: nextId,
		timestamp,
		date: timestamp.slice(0, 10),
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

const ISP_OPEN = stored('2026-10-16T09:43:00+00:00', 'Inversion-nP-1SP', '#iSP');
const ISP_OPEN_SIBLING = stored('2026-10-16T09:43:00+00:00', 'nP-0SP AQH xPip');
const NEXT_MINUTE = stored('2026-10-16T09:44:00+00:00', 'Inversion-nP-1SP');
const IN_HOLE = stored('2026-10-17T03:00:00+00:00', 'xPip');
const HOLE_LAST = stored('2026-10-17T06:33:00+00:00', 'xPip');
const AFTER_HOLE = stored('2026-10-17T06:34:00+00:00', 'xPip');
const BEFORE_HOLE = stored('2026-10-16T16:59:00+00:00', 'xPip');
const MC_CLOSE = stored('2026-10-17T06:55:00+00:00', '0SP pink cMCE #Set=1', '#dePrio #iSP');
const MC_CLOSE_SIBLING = stored('2026-10-17T06:55:00+00:00', 'nP-0SP AQH xPip');

function view(pair: string, day: string, records: SstRecord[]) {
	const charts = toSetStoryCharts({
		success: true,
		pairs_count: 1,
		data: [{ pair, zone: 'Zone 1', status: null, count: records.length, records }],
	});
	return buildDayView({
		charts,
		day,
		filters: { q: '', statuses: [], chart: 'all' },
		hiddenCharts: [],
		dir: 'asc',
	});
}

const marks = (built: ReturnType<typeof view>) =>
	built.merged.map((row) => [row.record.id, row.record.displayGap?.role ?? null]);

describe('buildDayView: gap marks of the operator cases', () => {
	it('marks fxeth 16 Oct 09:43 Inversion-nP-1SP (trading day 15-16) and no other row of that minute', () => {
		const built = view('fx-ethusd', '2026-10-16', [
			ISP_OPEN,
			ISP_OPEN_SIBLING,
			NEXT_MINUTE,
			BEFORE_HOLE,
		]);
		expect(marks(built)).toEqual([
			[ISP_OPEN.id, 'isp-opened'],
			[ISP_OPEN_SIBLING.id, null],
			[NEXT_MINUTE.id, null],
			[BEFORE_HOLE.id, null],
		]);
		const note = built.merged[0]?.record.displayGap?.note ?? '';
		expect(note).toBe(
			'display rule D39: candle data of fxeth is missing from 2026-10-16 17:00 to 2026-10-17 06:33 ET (814 minutes, fx_history_boundary_hole); this MC spans the gap, so its length and end are an artefact of the archive, not market behaviour. fxeth · 15-16 Oct · 2026-10-16 09:43 ET',
		);
	});

	it('marks fxeth 17 Oct 06:55 0SP pink cMCE #Set=1 (trading day 16-17, hardcoded there by OA-INC-21) and the rows inside the hole, not the minute after it', () => {
		const built = view('fx-ethusd', '2026-10-17', [
			IN_HOLE,
			HOLE_LAST,
			AFTER_HOLE,
			MC_CLOSE,
			MC_CLOSE_SIBLING,
		]);
		expect(marks(built)).toEqual([
			[IN_HOLE.id, 'in-gap'],
			[HOLE_LAST.id, 'in-gap'],
			[AFTER_HOLE.id, null],
			[MC_CLOSE.id, 'mc-closed'],
			[MC_CLOSE_SIBLING.id, null],
		]);
		expect(built.merged[3]?.record.displayGap?.note).toContain(
			'fxeth · 16-17 Oct · 2026-10-17 06:55 ET',
		);
	});

	it('marks nothing on other charts or in Sept', () => {
		const pbtc = view('poly-btcusd', '2026-10-17', [
			stored('2026-10-17T03:00:00+00:00', 'xPip'),
			stored('2026-10-17T06:55:00+00:00', '0SP pink cMCE #Set=1'),
		]);
		expect(pbtc.merged.every((row) => row.record.displayGap === undefined)).toBe(true);
		const fxbtc = view('fx-btcusd', '2026-10-16', [
			stored('2026-10-16T09:43:00+00:00', 'Inversion-nP-1SP'),
		]);
		expect(fxbtc.merged.every((row) => row.record.displayGap === undefined)).toBe(true);
		const sept = view('fx-ethusd', '2026-09-17', [
			stored('2026-09-17T03:00:00+00:00', 'xPip'),
			stored('2026-09-17T06:55:00+00:00', '0SP pink cMCE #Set=1'),
		]);
		expect(sept.merged.every((row) => row.record.displayGap === undefined)).toBe(true);
	});

	it('marks the close rows of the two weekend MCs (fxeth 4 Oct 21:14, fxbtc 11 Oct 22:33)', () => {
		const eth = view('fx-ethusd', '2026-10-05', [
			stored('2026-10-04T21:14:00+00:00', '0SP pink cMCE'),
		]);
		expect(eth.merged[0]?.record.displayGap?.gap.start).toBe('2026-10-02 17:00');
		const btc = view('fx-btcusd', '2026-10-12', [
			stored('2026-10-11T22:33:00+00:00', '0SP pink cMCE'),
		]);
		expect(btc.merged[0]?.record.displayGap?.gap.start).toBe('2026-10-09 17:00');
	});
});

describe('stored values stay stored', () => {
	const records = [ISP_OPEN, ISP_OPEN_SIBLING, MC_CLOSE, IN_HOLE];

	it('the shown record keeps every stored field; counts, status filter and search do not read the mark', () => {
		const built = view('fx-ethusd', '2026-10-16', records);
		for (const row of built.merged) {
			const original = records.find((record) => record.id === row.record.id);
			expect({ ...row.record, displayGap: undefined }).toEqual({
				...original,
				displayGap: undefined,
			});
		}
		expect(built.shown).toBe(4);
		expect(built.total).toBe(4);
		const searched = buildDayView({
			charts: toSetStoryCharts({
				success: true,
				pairs_count: 1,
				data: [{ pair: 'fx-ethusd', zone: 'Zone 1', status: null, count: 4, records }],
			}),
			day: '2026-10-16',
			filters: { q: 'data gap', statuses: [], chart: 'all' },
			hiddenCharts: [],
			dir: 'asc',
		});
		expect(searched.shown).toBe(0);
	});

	it('the CSV export takes the stored records: no displayGap reaches it', () => {
		const built = view('fx-ethusd', '2026-10-16', records);
		const exported = storedVisibleCharts(built).flatMap((chart) => chart.records);
		expect(exported).toHaveLength(4);
		expect(exported.every((record) => !('displayGap' in record))).toBe(true);
		expect(exported.map((record) => record.id)).toEqual(
			built.merged.map((row) => row.record.id),
		);
	});
});

describe('rendering', () => {
	const built = view('fx-ethusd', '2026-10-16', [ISP_OPEN, ISP_OPEN_SIBLING]);
	const [marked, plain] = built.merged;

	it('the table row shows one pill with the note in title and sr-only text; an unmarked row none', () => {
		if (!marked || !plain) throw new Error('rows missing');
		const { container } = render(
			<Table>
				<tbody>
					<tr>
						<SstTailCells record={marked.record} />
					</tr>
					<tr>
						<SstTailCells record={plain.record} />
					</tr>
				</tbody>
			</Table>,
		);
		const [first, second] = Array.from(container.querySelectorAll('tr'));
		const pills = first?.querySelectorAll<HTMLElement>('[data-slot="data-gap-pill"]') ?? [];
		expect(pills).toHaveLength(1);
		const note = marked.record.displayGap?.note ?? '';
		expect(pills[0]?.firstChild?.textContent).toBe('data gap');
		expect(pills[0]?.getAttribute('title')).toBe(note);
		expect(pills[0]?.querySelector('.sr-only')?.textContent).toBe(` (${note})`);
		expect(second?.querySelector('[data-slot="data-gap-pill"]')).toBeNull();
		// the stored story action is still shown verbatim
		expect(first?.textContent).toContain('Inversion-nP-1SP');
	});

	it('the cards show the same pill on the marked card only', () => {
		const { container } = render(
			<RecordCards rows={built.merged} showChart={false} compact={false} tint={false} />,
		);
		const cards = Array.from(container.querySelectorAll('[data-slot="sst-card"]'));
		expect(
			cards.map((card) => card.querySelectorAll('[data-slot="data-gap-pill"]').length),
		).toEqual([1, 0]);
	});

	it('the merged table shows the same pill', () => {
		const { container } = render(
			<MergedTable rows={built.merged} dayLabel="15-16 Oct" compact={false} />,
		);
		expect(container.querySelectorAll('[data-slot="data-gap-pill"]')).toHaveLength(1);
		expect(container.innerHTML).not.toMatch(/uppercase|capitalize|dark:/);
	});
});
