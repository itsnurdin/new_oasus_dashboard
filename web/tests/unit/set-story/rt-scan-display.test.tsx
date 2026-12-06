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

const FAIL = 'fail RT - {RT Scan}';
const NOTE = 'display rule D34';

describe('D34 display entry in the glossary column', () => {
	it('shows the added entry verbatim, marked, with the rule in the title; stored entries stay unmarked', () => {
		const entries = [FAIL, 'pass btSP - {neutral}'];
		const { container } = render(<GlossaryLine entries={entries} addedAt={[0]} />);
		const items = Array.from(container.querySelectorAll('li'));
		const added = items[0].querySelector('[data-slot="glossary-added"]');
		expect(added).not.toBeNull();
		expect(added?.getAttribute('title')).toContain(NOTE);
		expect(items[0].querySelector('[data-kind="parsed"]')?.textContent).toBe(FAIL);
		expect(items[0].querySelector('[data-verdict="fail"] .text-destructive')?.textContent).toBe(
			'fail',
		);
		expect(items[1].querySelector('[data-slot="glossary-added"]')).toBeNull();
		expect(items[1].textContent).toBe('pass btSP - {neutral}');
	});

	it('is unchanged without addedAt (no marker anywhere)', () => {
		const { container } = render(<GlossaryLine entries={[FAIL]} />);
		expect(container.querySelector('[data-slot="glossary-added"]')).toBeNull();
		expect(container.textContent).toBe(FAIL);
	});

	it('the table row cells mark the added entry of a shown record', () => {
		const [pink, zero] = rtScanOnZeroSp(recordsOfPair(REAL_RT_PAIRS[0], 0));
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
		const rows = Array.from(container.querySelectorAll('tr'));
		expect(rows[0].querySelectorAll('[data-slot="glossary-added"]')).toHaveLength(1);
		expect(rows[1].querySelector('[data-slot="glossary-added"]')).toBeNull();
		expect(rows[1].textContent).toContain('pass RT - {RT Scan}');
	});

	it('the card layout marks it too', () => {
		const charts = toSetStoryCharts({
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: REAL_RT_PAIRS[0].pair,
					zone: 'Zone 1',
					status: null,
					count: 2,
					records: recordsOfPair(REAL_RT_PAIRS[0], 0),
				},
			],
		});
		const view = buildDayView({
			charts,
			day: '2026-09-02',
			filters: { q: '', statuses: [], chart: 'all' },
			hiddenCharts: [],
			dir: 'asc',
		});
		const rows = view.sections.find((section) => section.chartLabel === 'peth')?.rows ?? [];
		const { container } = render(
			<RecordCards rows={rows} showChart={false} compact={false} tint={false} />,
		);
		expect(container.querySelectorAll('[data-slot="glossary-added"]')).toHaveLength(1);
	});
});
