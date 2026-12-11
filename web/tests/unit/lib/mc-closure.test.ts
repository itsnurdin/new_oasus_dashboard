import { describe, expect, it } from 'vitest';
import {
	closuresOf,
	mcAfterEnd,
	mcAfterEndTitle,
	mcClosureTitle,
	mcEndText,
	REPLACED_WITHIN_MINUTES,
} from '@/lib/mc-closure';
import { assignMcOwnership, type McRowInput } from '@/lib/mc-ownership';

const row = (time: string, mcId: string, mr = '1', exitType = ''): McRowInput => ({
	time,
	mcId,
	mr,
	exitType,
});
const read = (input: McRowInput) => input;
const closures = (rows: readonly McRowInput[]) =>
	closuresOf(assignMcOwnership(rows, read), (input) => input.time);

describe('closuresOf (rule S): an MC without MCEND followed by a later MC is closed without MCEND', () => {
	it('closes an MC that has no MCEND but a later MC; the last row is its last clock', () => {
		const map = closures([
			row('2026-09-28 06:14:00', 'a'),
			row('2026-09-28 06:29:00', 'a'),
			row('2026-09-28 06:35:00', 'b'),
			row('2026-09-28 11:26:00', 'b', 'MCEND'),
		]);
		expect([...map.keys()]).toEqual(['a']);
		expect(map.get('a')).toEqual({
			lastRow: '2026-09-28 06:29:00',
			next: { mcId: 'b', start: '2026-09-28 06:35:00', gapMinutes: 6 },
			replaced: true,
		});
	});

	it('keeps an MC without MCEND and without a later MC running (month-end cut)', () => {
		const map = closures([row('2026-10-31 15:46:00', 'z'), row('2026-10-31 16:58:00', 'z')]);
		expect(map.size).toBe(0);
	});

	it('leaves an MC with an MCEND row untouched', () => {
		const map = closures([
			row('2026-09-01 10:00:00', 'a'),
			row('2026-09-01 10:30:00', 'a', 'MCEND'),
			row('2026-09-01 10:40:00', 'b'),
		]);
		expect(map.has('a')).toBe(false);
	});

	it('chains: A is replaced by B, B (also without MCEND) by C, C (last) stays running', () => {
		const map = closures([
			row('2026-09-01 10:00:00', 'a'),
			row('2026-09-01 10:05:00', 'b'),
			row('2026-09-01 10:20:00', 'b'),
			row('2026-09-01 10:22:00', 'c'),
		]);
		expect([...map.keys()]).toEqual(['a', 'b']);
		expect(map.get('a')?.next).toMatchObject({ mcId: 'b', gapMinutes: 5 });
		expect(map.get('b')?.next).toMatchObject({ mcId: 'c', gapMinutes: 2 });
	});

	it('takes the earliest later MC as the successor even when a farther one exists', () => {
		const map = closures([
			row('2026-09-01 10:00:00', 'a'),
			row('2026-09-01 12:00:00', 'c', 'MCEND'),
			row('2026-09-01 10:03:00', 'b'),
		]);
		expect(map.get('a')?.next.mcId).toBe('b');
	});

	it('does not close an MC whose rows run past the start of the other MC (overlap)', () => {
		const map = closures([
			row('2026-09-01 10:00:00', 'a'),
			row('2026-09-01 10:10:00', 'b'),
			row('2026-09-01 10:20:00', 'a'),
		]);
		expect(map.has('a')).toBe(false);
	});

	it('ignores rows with an unparseable time', () => {
		const map = closures([
			row('2026-09-01 10:00:00', 'a'),
			row('not a time', 'b'),
			row('', 'c'),
		]);
		expect(map.size).toBe(0);
	});
});

describe('closuresOf: the replaced-by window', () => {
	const gapCase = (minutes: number) => {
		const hh = String(10 + Math.floor(minutes / 60)).padStart(2, '0');
		const mm = String(minutes % 60).padStart(2, '0');
		return closures([
			row('2026-10-15 10:00:00', 'a'),
			row(`2026-10-15 ${hh}:${mm}:00`, 'b'),
		]).get('a');
	};

	it('documents the constant: fxeth 6 min and aeth 7 min are inside, abtc 318 min is outside', () => {
		expect(REPLACED_WITHIN_MINUTES).toBeGreaterThanOrEqual(7);
		expect(REPLACED_WITHIN_MINUTES).toBeLessThan(318);
	});

	it('names the successor at the window edge and not one minute beyond it', () => {
		expect(gapCase(REPLACED_WITHIN_MINUTES)).toMatchObject({ replaced: true });
		expect(gapCase(REPLACED_WITHIN_MINUTES + 1)).toMatchObject({
			replaced: false,
			next: { mcId: 'b' },
		});
	});

	it('gives the neutral closure for a gap of 318 minutes (abtc 1c0ae6a6 -> fa1919f5)', () => {
		const map = closures([row('2026-10-15 12:16:00', 'a'), row('2026-10-15 17:34:00', 'b')]);
		expect(map.get('a')).toEqual({
			lastRow: '2026-10-15 12:16:00',
			next: { mcId: 'b', start: '2026-10-15 17:34:00', gapMinutes: 318 },
			replaced: false,
		});
	});

	it('finds a successor on the next trading day (across 17:00 ET) and measures the gap', () => {
		const near = closures([
			row('2026-10-14 16:50:00', 'a'),
			row('2026-10-14 17:04:00', 'b'),
		]).get('a');
		expect(near).toMatchObject({ replaced: true, next: { mcId: 'b', gapMinutes: 14 } });
		const far = closures([
			row('2026-10-14 16:50:00', 'a'),
			row('2026-10-15 09:00:00', 'b'),
		]).get('a');
		expect(far).toMatchObject({
			lastRow: '2026-10-14 16:50:00',
			replaced: false,
			next: { mcId: 'b', gapMinutes: 970 },
		});
	});
});

describe('closuresOf: id-less and adopted rows', () => {
	it('an id-less row (no MC) is neither a successor nor an MCEND', () => {
		const map = closures([
			row('2026-09-01 10:00:00', 'a'),
			row('2026-09-01 10:05:00', '', 'MCEND'),
			row('2026-09-01 10:06:00', ''),
		]);
		expect(map.size).toBe(0);
	});

	it('an adopted placeholder is the last row of its MC but never a successor', () => {
		const map = closures([
			row('2026-10-15 07:04:00', 'a'),
			row('2026-10-15 12:16:00', ''),
			row('2026-10-15 12:16:00', 'a', '3', 'BA(c)-3'),
			row('2026-10-15 17:34:00', 'b'),
		]);
		expect(map.get('a')).toMatchObject({
			lastRow: '2026-10-15 12:16:00',
			replaced: false,
			next: { mcId: 'b', start: '2026-10-15 17:34:00' },
		});
	});

	it('an adopted row is not the start of the successor: only stored ids start an MC', () => {
		const map = closures([
			row('2026-10-15 10:00:00', 'a'),
			row('2026-10-15 10:30:00', ''),
			row('2026-10-15 10:30:00', 'b', '1', 'BA(c)-1'),
		]);
		expect(map.get('a')?.next).toMatchObject({ mcId: 'b', start: '2026-10-15 10:30:00' });
	});
});

describe('closuresOf: one chart at a time', () => {
	it('two charts do not interfere: a later MC on the other chart closes nothing', () => {
		const chartX = closures([row('2026-09-01 10:00:00', 'ax')]);
		const chartY = closures([
			row('2026-09-01 10:00:00', 'ay'),
			row('2026-09-01 10:05:00', 'by'),
		]);
		expect(chartX.size).toBe(0);
		expect([...chartY.keys()]).toEqual(['ay']);
	});
});

describe('closuresOf: ownership stays byte-identical', () => {
	it('does not mutate or change the ownership output', () => {
		const rows = [
			row('2026-09-28 06:14:00', 'a'),
			row('2026-09-28 06:29:00', 'a'),
			row('2026-09-28 06:35:00', 'b'),
		];
		const before = JSON.stringify(assignMcOwnership(rows, read));
		const owned = assignMcOwnership(rows, read);
		closuresOf(owned, (input) => input.time);
		expect(JSON.stringify(owned)).toBe(before);
		expect(owned.every((entry) => entry.mcId !== 'a' || entry.mcEnd === null)).toBe(true);
	});

	it('runs one pass: 40000 rows of 4000 MCs stay fast', () => {
		const rows: McRowInput[] = [];
		for (let mc = 0; mc < 4000; mc += 1) {
			for (let i = 0; i < 10; i += 1) {
				const minute = mc * 10 + i;
				const day = 1 + Math.floor(minute / 1440);
				const hh = String(Math.floor((minute % 1440) / 60)).padStart(2, '0');
				const mm = String(minute % 60).padStart(2, '0');
				rows.push(
					row(
						`2026-0${1 + (day > 28 ? 1 : 0)}-${String(((day - 1) % 28) + 1).padStart(2, '0')} ${hh}:${mm}:00`,
						`m${mc}`,
					),
				);
			}
		}
		const owned = assignMcOwnership(rows, read);
		const started = performance.now();
		const map = closuresOf(owned, (input) => input.time);
		expect(performance.now() - started).toBeLessThan(500);
		expect(map.size).toBeGreaterThan(0);
	});
});

describe('mcEndText and mcClosureTitle', () => {
	const closed = {
		lastRow: '2026-09-28 06:29:00',
		next: { mcId: '189bf33e', start: '2026-09-28 06:35:00', gapMinutes: 6 },
		replaced: true,
	};
	const neutral = {
		lastRow: '2026-10-15 12:16:00',
		next: { mcId: 'fa1919f5', start: '2026-10-15 17:34:00', gapMinutes: 318 },
		replaced: false,
	};
	it('prints the end clock as before, then closed / still running', () => {
		expect(mcEndText('2026-09-28 11:26:00', null)).toBe('2026-09-28 11:26 ET');
		expect(mcEndText(null, null)).toBe('still running');
		expect(mcEndText(null, neutral)).toBe('closed without MCEND, last row 2026-10-15 12:16 ET');
		expect(mcEndText(null, closed)).toBe(
			'closed without MCEND, last row 2026-09-28 06:29 ET, replaced by 189bf33e',
		);
	});
	it('an MCEND row wins over a closure', () => {
		expect(mcEndText('2026-09-28 11:26:00', closed)).toBe('2026-09-28 11:26 ET');
	});
	it('the title names chart, trading day, date + time (ET) and the gap', () => {
		expect(mcClosureTitle('fxeth', closed)).toBe(
			'fxeth · 27-28 Sep · no MCEND row in the data; last row 2026-09-28 06:29 ET; the next MC 189bf33e starts 2026-09-28 06:35 ET, 6 min later',
		);
		expect(mcClosureTitle('abtc', neutral)).toBe(
			'abtc · 14-15 Oct · no MCEND row in the data; last row 2026-10-15 12:16 ET; the next MC fa1919f5 starts 2026-10-15 17:34 ET, 318 min later (too far to call a replacement)',
		);
	});
});

describe('rows of the MC after its MCEND (D40): the MCEND minute leads, the last row follows it', () => {
	it('reads MCEND minute first and names the last row after it when rows follow it', () => {
		expect(mcEndText('2026-10-17 06:55:00', null, '2026-10-17 09:37:00')).toBe(
			'2026-10-17 06:55 ET, last row 2026-10-17 09:37 ET',
		);
	});
	it('is the plain MCEND clock when no row follows it (same minute or earlier), as before', () => {
		expect(mcEndText('2026-09-28 11:26:00', null, '2026-09-28 11:26:00')).toBe(
			'2026-09-28 11:26 ET',
		);
		expect(mcEndText('2026-09-28 11:26:00', null, '2026-09-28 11:26:40')).toBe(
			'2026-09-28 11:26 ET',
		);
		expect(mcEndText('2026-09-28 11:26:00', null, null)).toBe('2026-09-28 11:26 ET');
		expect(mcEndText('2026-09-28 11:26:00', null)).toBe('2026-09-28 11:26 ET');
	});
	it('a second MCEND row after the first is not a row after the MCEND: only a NON-MCEND row later than the MCEND minute counts (pbtc 5012cb07)', () => {
		const lastRow = '2026-09-28 11:16:00';
		expect(mcAfterEnd('2026-09-28 10:58:00', lastRow, '2026-09-28 10:50:00')).toBeNull();
		expect(mcAfterEnd('2026-09-28 10:58:00', lastRow, null)).toBeNull();
		expect(mcEndText('2026-09-28 10:58:00', null, lastRow, '2026-09-28 10:50:00')).toBe(
			'2026-09-28 10:58 ET',
		);
		expect(mcEndText('2026-09-28 10:58:00', null, lastRow, '2026-09-28 11:10:00')).toBe(
			'2026-09-28 10:58 ET, last row 2026-09-28 11:16 ET',
		);
		expect(mcAfterEnd('2026-09-28 10:58:00', lastRow, '2026-09-28 11:10:00')).toEqual({
			end: '2026-09-28 10:58:00',
			last: lastRow,
		});
	});
	it('the closure label (rule S, no MCEND row) and "still running" ignore the last row', () => {
		expect(mcEndText(null, null, '2026-10-31 16:58:00')).toBe('still running');
		expect(
			mcEndText(
				null,
				{
					lastRow: '2026-10-15 12:16:00',
					next: { mcId: 'fa1919f5', start: '2026-10-15 17:34:00', gapMinutes: 318 },
					replaced: false,
				},
				'2026-10-15 12:16:00',
			),
		).toBe('closed without MCEND, last row 2026-10-15 12:16 ET');
	});
	it('the title names chart, the trading day the MC STARTED (not the MCEND day), full date + time of the start, the MCEND and the last row (ET)', () => {
		expect(
			mcAfterEndTitle(
				'fxeth',
				'2026-10-16 08:38:00',
				'2026-10-17 06:55:00',
				'2026-10-17 09:37:00',
			),
		).toBe(
			'fxeth · 15-16 Oct · MC started 2026-10-16 08:38 ET; MCEND row 2026-10-17 06:55 ET; rows of the same MC_id follow it until 2026-10-17 09:37 ET and stay in the trading day the MC started',
		);
	});
	it('a start that does not parse still names chart and clocks', () => {
		expect(mcAfterEndTitle('fxeth', 'x', '2026-10-17 06:55:00', '2026-10-17 09:37:00')).toMatch(
			/^fxeth · MC started x ET; MCEND row 2026-10-17 06:55 ET; rows of the same MC_id follow it until 2026-10-17 09:37 ET/,
		);
	});
	it('the fxeth shape has no closure: rule S only reads an MC without MCEND', () => {
		const map = closures([
			row('2026-10-16 08:38:00', 'a'),
			row('2026-10-17 06:55:00', 'a', 'MCEND'),
			row('2026-10-17 09:37:00', 'a', '3'),
			row('2026-10-17 11:37:00', 'b'),
		]);
		expect(map.size).toBe(0);
	});
});
