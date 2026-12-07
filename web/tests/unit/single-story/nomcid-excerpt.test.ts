import { describe, expect, it } from 'vitest';
import { groupByMc, mcGroupTitle } from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import excerpt from './nomcid-excerpt.json';
import { dayView, type StoredRow, toPipelineRows } from './nomcid-helpers';

/**
 * Committed excerpt (rows of the live Sept + Oct 2026 files around the operator examples; the full
 * files are not committed, see nomcid-live.test.ts). Columns kept: time, MR, MC_id, action,
 * EntryType, ExitType, TpPdLtime.
 */
const rowsOf = (key: keyof typeof excerpt, chart: 'pbtc' | 'peth') =>
	toPipelineRows(chart, excerpt[key] as StoredRow[]);

describe('operator example: pbtc TD 30-1 (flush 19:59 + Postzone 03:59 before MCEND of b51364bd)', () => {
	const rows = rowsOf('pbtc_30_1', 'pbtc');
	const day = '2026-10-01';
	const groups = groupByMc(dayView('pbtc', rows, day));

	it('keeps ONE row in the "No MC id" card: the flush row of 19:59', () => {
		const fallback = groups.filter((group) => group.mcId === '');
		expect(fallback).toHaveLength(1);
		expect(mcGroupTitle(fallback[0] as (typeof groups)[number])).toBe('No MC id');
		expect(fallback[0]?.rows.map((entry) => entry.input.time)).toEqual(['2026-09-30 19:59:00']);
		expect(fallback[0]?.adopted).toBe(0);
	});

	it('lists the Postzone 03:59 row inside MC b51364bd, right before its MCEND row', () => {
		const owner = groups.find((group) => group.mcId === 'b51364bd');
		const last = owner?.rows.slice(-2) ?? [];
		expect(last.map((entry) => [entry.input.time, entry.adopted, entry.input.mr])).toEqual([
			['2026-10-01 03:59:00', true, ''],
			['2026-10-01 03:59:00', false, 'MCEND'],
		]);
		expect(owner?.adopted).toBe(1);
		expect(owner?.end).toBe('2026-10-01 03:59:00');
	});

	it('loses and duplicates no row of the day', () => {
		const before = dayView('pbtc', rows, day, false);
		const after = dayView('pbtc', rows, day);
		expect(after.map((entry) => entry.row.id)).toEqual(before.map((entry) => entry.row.id));
		expect(new Set(after.map((entry) => entry.row.id)).size).toBe(after.length);
	});
});

describe('operator example: peth TD 1-2 Oct (Postzone 12:10 before MCEND of 9d427b7b)', () => {
	const rows = rowsOf('peth_1_2', 'peth');
	const groups = groupByMc(dayView('peth', rows, '2026-10-02'));

	it('has no "No MC id" card any more', () => {
		expect(groups.length).toBeGreaterThan(0);
		expect(groups.some((group) => group.mcId === '')).toBe(false);
	});

	it('lists the 12:10 row inside MC 9d427b7b with the marker data and its stored cells', () => {
		const owner = groups.find((group) => group.mcId === '9d427b7b');
		const adopted = owner?.rows.filter((entry) => entry.adopted) ?? [];
		expect(adopted).toHaveLength(1);
		expect(adopted[0]).toMatchObject({ mcId: '', groupId: '9d427b7b', kind: '' });
		expect(adopted[0]?.input).toMatchObject({ mr: '', exitType: '', entryType: '' });
		expect(adopted[0]?.ref).toBe(
			'peth · 1-2 Oct · 2026-10-02 12:10 ET · MC_id empty, listed with MC 9d427b7b',
		);
	});
});

describe('pbtc 28 Sep 11:16: two MCs overlap, the owner is the same-minute MCEND (5012cb07)', () => {
	const rows = rowsOf('pbtc_27_28', 'pbtc');
	const groups = groupByMc(dayView('pbtc', rows, '2026-09-28'));

	it('adopts into 5012cb07, not into b82d57b2 (the MC of the row above)', () => {
		const owner = groups.find((group) => group.mcId === '5012cb07');
		expect(
			owner?.rows.some((entry) => entry.adopted && entry.input.time.endsWith('11:16:00')),
		).toBe(true);
		const other = groups.find((group) => group.mcId === 'b82d57b2');
		expect(other?.rows.some((entry) => entry.adopted) ?? false).toBe(false);
		expect(groups.some((group) => group.mcId === '')).toBe(false);
	});
});
