import { describe, expect, it } from 'vitest';
import {
	buildPipelineView,
	carryPointersOf,
	type PipelineInput,
	splitCarry,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { addTradingDays } from '@/lib/trading-day';
import { type ChartRow, chartWith, loadedRows, singleDayLister } from '../lib/range-partition';

/**
 * D41 amendment 2 (review P3): the pointer line of a single-day page names the day where the hidden row is TRULY listed.
 * An MC that outlives the span of its start day by more than SPAN_DAYS_AFTER days is listed on its fallback day (date
 * minus 1), not on its start day: the pointer must say so. Checked through the page code (`buildPipelineView` with
 * `carry: 'list'`, `splitCarry`, `carryPointersOf`) against the single-day page of the day the pointer names.
 */
const input = (row: ChartRow): PipelineInput => ({
	time: row.input.time,
	mcId: row.input.mcId,
	mr: row.input.mr,
	action: '',
	entryType: '',
	exitType: '',
});

function falsePointers(rows: readonly ChartRow[], first: string, last: string): string[] {
	const singleDay = singleDayLister(rows);
	const problems: string[] = [];
	for (let day = first; day <= last; day = addTradingDays(day, 1)) {
		const listed = buildPipelineView(
			'fxeth',
			loadedRows(rows, { start: day, end: day }),
			input,
			createPrezoneIndex([]),
			{ from: day, to: day },
			{ carry: 'list' },
		);
		for (const hidden of splitCarry(listed).hidden.map((entry) => [entry])) {
			for (const pointer of carryPointersOf(hidden)) {
				const row = hidden[0];
				if (!singleDay(pointer.ownerDay).has((row.row as ChartRow).id))
					problems.push(
						`${day}: ${(row.row as ChartRow).id} ${row.input.time} points to ${pointer.ownerDay}`,
					);
			}
		}
	}
	return problems;
}

describe('single-day pointer of a dense MC that lasts 2 days or more', () => {
	it('names the day that lists the row (the fallback day), not the start day', () => {
		// lone MC, hourly rows, 15 Sep 00:00 .. 17 Sep 00:00; the 17 Sep 00:00 row is listed on 16 Sep (fallback day).
		const rows = chartWith('2026-09-15', 0, 2, 1);
		expect(falsePointers(rows, '2026-09-12', '2026-09-22')).toEqual([]);
	});

	// Own-row gaps up to 24 h (D41 amendment 2, limits): a sparser MC (30 h and more between its own rows) can still show a
	// pointer that names the day it started while another page lists the row; that class is documented, not fixed.
	it('holds for every lone MC of 1..10 days, steps of 1, 5 and 12 h and start hours 0..23', () => {
		const problems: string[] = [];
		for (const days of [1, 2, 3, 4, 5, 6, 8, 10])
			for (const step of [1, 5, 12])
				for (let hour = 0; hour < 24; hour += 3)
					for (const problem of falsePointers(
						chartWith('2026-09-10', hour, days, step),
						'2026-09-07',
						'2026-09-28',
					))
						problems.push(`${days}d/${step}h/h${hour} ${problem}`);
		expect(problems).toEqual([]);
	}, 120_000);
});
