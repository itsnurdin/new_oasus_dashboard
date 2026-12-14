import { describe, expect, it } from 'vitest';
import { sliceByMinute } from '@/app/(dashboard)/tsp-log/_lib/minute-slice';

const at = (minute: string) => ({ minute });
const list = [
	'2026-09-08 01:00',
	'2026-09-08 02:00',
	'2026-09-08 02:00',
	'2026-09-08 03:30',
	'2026-09-08 16:59',
].map(at);
const minutes = (rows: readonly { minute: string }[]) => rows.map((entry) => entry.minute);
const slice = (open: string, close: string) =>
	minutes(sliceByMinute(list, (entry) => entry.minute, open, close));

describe('sliceByMinute (binary search over a minute-sorted list, both ends inclusive)', () => {
	it('returns the members from the open minute to the close minute, ties included', () => {
		expect(slice('2026-09-08 02:00', '2026-09-08 03:30')).toEqual([
			'2026-09-08 02:00',
			'2026-09-08 02:00',
			'2026-09-08 03:30',
		]);
	});

	it('a window between two members is empty; one before or after all of them too', () => {
		expect(slice('2026-09-08 02:01', '2026-09-08 03:29')).toEqual([]);
		expect(slice('2026-09-07 01:00', '2026-09-07 02:00')).toEqual([]);
		expect(slice('2026-09-09 01:00', '2026-09-09 02:00')).toEqual([]);
	});

	it('a window that covers everything returns everything', () => {
		expect(slice('2026-09-08 00:00', '2026-09-08 16:59')).toHaveLength(5);
	});

	it('an empty list is empty', () => {
		expect(sliceByMinute([] as { minute: string }[], (e) => e.minute, 'a', 'b')).toEqual([]);
	});

	it('equals a linear filter on every window of a generated list', () => {
		const generated = Array.from({ length: 200 }, (_, i) => ({
			minute: `2026-09-08 ${String(Math.floor(i / 12)).padStart(2, '0')}:${String((i * 5) % 60).padStart(2, '0')}`,
		})).sort((a, b) => (a.minute < b.minute ? -1 : a.minute > b.minute ? 1 : 0));
		for (const [open, close] of [
			['2026-09-08 03:00', '2026-09-08 04:00'],
			['2026-09-08 00:00', '2026-09-08 00:00'],
			['2026-09-08 10:10', '2026-09-08 12:59'],
			['2026-09-08 16:00', '2026-09-08 16:59'],
		] as const) {
			expect(sliceByMinute(generated, (e) => e.minute, open, close)).toEqual(
				generated.filter((e) => e.minute >= open && e.minute <= close),
			);
		}
	});
});
