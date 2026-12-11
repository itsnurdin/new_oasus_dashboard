import { describe, expect, it } from 'vitest';
import {
	assignMcOwnership,
	detectionPhaseOf,
	type McRowInput,
	ownerDayOfMc,
	rowsInRange,
	tailPlacementOf,
} from '@/lib/mc-ownership';
import { pipelineTag } from '@/lib/pipeline-columns';
import { clockInPrezone } from '@/lib/prezone-grey';

/**
 * D48 (operator 2026-12-11, F4): the rule behind `tail · noPZ` / `tail · Postzone` is two explicit steps.
 * STEP 1: read the MC's TpPdLtime; the owner trading day is the trading day of that time (the first row when the MC
 * has none). STEP 2: a row whose detection time is before the 17:00 that ends that owner day is a normal row of it; a
 * row at or after that 17:00 is a tail row (it sits in the next trading day's clock): in the Prezone clock
 * (17:00-00:59) it reads `tail · noPZ`, from 01:00 `tail · Postzone`.
 * Shape of the operator's example, fxeth 2cf66c58: TpPdL 27 Oct 16:47 (trading day 26-27 Oct), first row 17:12.
 */
const TP = '2026-10-27 16:47:00';
const FIRST = '2026-10-27 17:12:00';

describe('STEP 1: the owner trading day of an MC (ownerDayOfMc)', () => {
	it('is the trading day of the TpPdLtime, even when the first row is after 17:00', () => {
		expect(ownerDayOfMc(FIRST, TP)).toBe('2026-10-27');
	});

	it('is the trading day of the first row when the MC has no TpPdLtime', () => {
		expect(ownerDayOfMc(FIRST, '')).toBe('2026-10-28');
		expect(ownerDayOfMc(FIRST, undefined)).toBe('2026-10-28');
		expect(ownerDayOfMc(FIRST, null)).toBe('2026-10-28');
		expect(ownerDayOfMc(FIRST, 'not a time')).toBe('2026-10-28');
	});

	it('never starts an MC later than its first row (a TpPdLtime after the first row is ignored)', () => {
		expect(ownerDayOfMc('2026-10-27 18:00:00', '2026-10-27 19:00:00')).toBe('2026-10-28');
	});

	it('cuts the trading day at 17:00 exactly (16:59:59 belongs to the day, 17:00:00 to the next)', () => {
		expect(ownerDayOfMc(FIRST, '2026-10-27 16:59:59')).toBe('2026-10-27');
		expect(ownerDayOfMc(FIRST, '2026-10-27 17:00:00')).toBe('2026-10-28');
	});

	it('is null for an unparseable first row', () => {
		expect(ownerDayOfMc('garbage', TP)).toBeNull();
	});
});

describe('STEP 2: before or after the 17:00 that ends the owner day (detectionPhaseOf)', () => {
	it.each([
		['2026-10-27 16:46:59', 'before'],
		['2026-10-27 16:59:59', 'before'],
		['2026-10-27 17:00:00', 'after'],
		['2026-10-27 17:12:00', 'after'],
		['2026-10-27 18:16:00', 'after'],
		['2026-10-28 00:59:00', 'after'],
		['2026-10-28 01:10:00', 'after'],
		['2026-10-28 16:59:59', 'after'],
		['2026-10-28 17:00:00', 'after'],
	] as const)('%s on owner day 2026-10-27 -> %s', (time, phase) => {
		expect(detectionPhaseOf(time, '2026-10-27')).toBe(phase);
	});

	it('reads the T separator and a missing seconds part', () => {
		expect(detectionPhaseOf('2026-10-27T17:00', '2026-10-27')).toBe('after');
		expect(detectionPhaseOf('2026-10-27T16:59', '2026-10-27')).toBe('before');
	});

	it('is null without a parseable time or owner day (the row then gets no tail)', () => {
		expect(detectionPhaseOf('garbage', '2026-10-27')).toBeNull();
		expect(detectionPhaseOf('2026-10-27 17:12:00', null)).toBeNull();
	});
});

describe('the two steps together (tailPlacementOf, fxeth 2cf66c58 shape)', () => {
	const place = (time: string, tp: string | null = TP) =>
		tailPlacementOf(time, tp === null ? FIRST : (assignStart(tp) ?? FIRST));
	// ownerStart as the ownership pass reads it: the earlier of the TpPdL and the first row.
	const assignStart = (tp: string) => (tp < FIRST ? tp : FIRST);

	it('a row before the 17:00 of the owner day is a normal row (no tail), whatever its zone', () => {
		expect(place('2026-10-27 16:50:00')).toMatchObject({
			ownerDay: '2026-10-27',
			phase: 'before',
		});
	});

	it('17:12 and 18:16 are tail rows in the Prezone clock', () => {
		for (const time of ['2026-10-27 17:12:00', '2026-10-27 18:16:00', '2026-10-28 00:59:00']) {
			expect(place(time)).toMatchObject({ ownerDay: '2026-10-27', phase: 'after' });
			expect(clockInPrezone(time)).toBe(true);
		}
	});

	it('01:10 is a tail row in the Postzone clock', () => {
		expect(place('2026-10-28 01:10:00')).toMatchObject({ phase: 'after' });
		expect(clockInPrezone('2026-10-28 01:10:00')).toBe(false);
	});

	it('without a TpPdLtime the owner day is the first-row day and a Prezone-clock row of it is not a tail', () => {
		const start = '2026-10-28 02:00:00';
		expect(tailPlacementOf('2026-10-28 02:00:00', start)).toMatchObject({
			ownerDay: '2026-10-28',
			phase: 'before',
		});
		expect(tailPlacementOf('2026-10-28 17:05:00', start)).toMatchObject({ phase: 'after' });
	});

	it('a row without an MC (no start) has no phase', () => {
		expect(tailPlacementOf('2026-10-27 18:00:00', null)).toMatchObject({
			ownerDay: null,
			phase: null,
		});
	});

	it('the label reads `tail · noPZ` in the Prezone clock and `tail · Postzone` from 01:00, derived from the steps', () => {
		const tagOf = (time: string) => {
			const placed = place(time);
			const kind = placed.phase === 'after' ? 'tail' : '';
			return pipelineTag(kind, kind === 'tail' && clockInPrezone(time), time, {
				compact: true,
			});
		};
		expect(tagOf('2026-10-27 16:50:00')).toBe('Postzone');
		expect(tagOf('2026-10-27 18:16:00')).toBe('tail · noPZ');
		expect(tagOf('2026-10-28 01:10:00')).toBe('tail · Postzone');
	});
});

describe('the listing kind comes from the two steps, not the other way round', () => {
	const read = (row: McRowInput) => row;
	const rows: McRowInput[] = [
		{ time: '2026-10-27 16:17:00', mcId: 'prev', mr: 'MCEND' },
		{ time: '2026-10-27 16:50:00', mcId: 'm', mr: '1', tpPdLtime: TP },
		{ time: '2026-10-27 17:12:00', mcId: 'm', mr: '1', tpPdLtime: TP },
		{ time: '2026-10-28 01:10:00', mcId: 'm', mr: 'MCEND', tpPdLtime: TP },
		{ time: '2026-10-28 02:00:00', mcId: 'next', mr: '1' },
	];
	const owned = assignMcOwnership(rows, read);

	it('every listed row is a tail exactly when its phase is `after`', () => {
		for (const day of ['2026-10-27', '2026-10-28']) {
			for (const entry of rowsInRange(owned, { from: day, to: day }, { carry: 'list' })) {
				const placed = tailPlacementOf(entry.owned.row.time, entry.owned.ownerStart);
				expect(entry.kind !== '', `${day} ${entry.owned.row.time}`).toBe(
					placed.phase === 'after',
				);
			}
		}
	});

	it('the 16:50 row of the MC (before 17:00 of its owner day) is a normal row, 17:12 and 01:10 are tail', () => {
		const onOwner = rowsInRange(owned, { from: '2026-10-27', to: '2026-10-27' });
		expect(
			onOwner
				.filter((entry) => entry.owned.mcId === 'm')
				.map((entry) => [entry.owned.row.time.slice(11, 16), entry.kind]),
		).toEqual([
			['16:50', ''],
			['17:12', 'tail'],
			['01:10', 'tail'],
		]);
	});
});

describe('one STEP 1: the ownership pass runs ownerDayOfMc (council F1 / COR-1)', () => {
	it('a TpPdL dated before the first loaded date is not visible: both give the first-row day', () => {
		// chart front = 28 Oct (the first loaded row); the TpPdL of 26 Oct is not loaded on that page
		const rows: McRowInput[] = [
			{ time: '2026-10-28 02:00:00', mcId: 'a', mr: '1' },
			{ time: '2026-10-28 17:12:00', mcId: 'm', mr: '1', tpPdLtime: '2026-10-26 16:47:00' },
		];
		const owned = assignMcOwnership(rows, (row) => row);
		const entry = owned.find((o) => o.mcId === 'm');
		expect(entry?.ownerDay).toBe(
			ownerDayOfMc('2026-10-28 17:12:00', '2026-10-26 16:47:00', '2026-10-28'),
		);
		expect(entry?.ownerDay).toBe('2026-10-29');
		// without the front argument the rule alone reads the TpPdL
		expect(ownerDayOfMc('2026-10-28 17:12:00', '2026-10-26 16:47:00')).toBe('2026-10-26');
	});

	it('a TpPdL dated on or after the first loaded date is read: both give the TpPdL day', () => {
		const rows: McRowInput[] = [
			{ time: '2026-10-27 02:00:00', mcId: 'a', mr: '1' },
			{ time: '2026-10-27 17:12:00', mcId: 'm', mr: '1', tpPdLtime: TP },
		];
		const entry = assignMcOwnership(rows, (row) => row).find((o) => o.mcId === 'm');
		expect(entry?.ownerDay).toBe(ownerDayOfMc(FIRST, TP, '2026-10-27'));
		expect(entry?.ownerDay).toBe('2026-10-27');
	});

	it('every owner day of a mixed chart equals ownerDayOfMc of that MC (first row, visible TpPdL, front date)', () => {
		const rows: McRowInput[] = [
			{ time: '2026-10-27 10:00:00', mcId: 'a', mr: '1', tpPdLtime: '2026-10-27 09:00:00' },
			{ time: '2026-10-27 17:12:00', mcId: 'm', mr: '1', tpPdLtime: TP },
			{ time: '2026-10-28 01:10:00', mcId: 'm', mr: 'MCEND', tpPdLtime: TP },
			{ time: '2026-10-28 18:00:00', mcId: 'n', mr: '1' },
		];
		const owned = assignMcOwnership(rows, (row) => row);
		const tpOf: Record<string, string | undefined> = {
			a: '2026-10-27 09:00:00',
			m: TP,
			n: undefined,
		};
		for (const entry of owned) {
			const first = owned.find((o) => o.mcId === entry.mcId)?.mcStart ?? '';
			expect(entry.ownerDay, entry.mcId).toBe(
				ownerDayOfMc(first, tpOf[entry.mcId], '2026-10-27'),
			);
		}
	});
});
