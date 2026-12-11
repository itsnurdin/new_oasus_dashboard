import { describe, expect, it } from 'vitest';
import type { McRowInput } from '@/lib/mc-ownership';
import { createOwnerIndex, OWNER_LOOKAHEAD_DAYS, ownerSpanOf } from '@/lib/sst-owner';

/**
 * D44: the owner day of ONE sst record (clock values are ET, as stored, D19). A record moves to an earlier trading day
 * only when its MC started there (SAFE RULE); every doubt keeps the clock day. Pipeline rows are the join side
 * (chart + the same ET minute), the MC start is the first loaded row of the MC id (`assignMcOwnership`, D40).
 */
const row = (time: string, mcId: string, mr = '1', exitType = ''): McRowInput => ({
	time,
	mcId,
	mr,
	exitType,
});

const decide = (
	rows: readonly McRowInput[] | null,
	timestamp: string,
	options: { loadedFrom?: string | null; truncated?: boolean } = {},
) =>
	createOwnerIndex({
		rows,
		loadedFrom: options.loadedFrom ?? null,
		truncated: options.truncated ?? false,
	}).decide(timestamp);

describe('createOwnerIndex().decide: a record after 17:00 whose MC started before it (the fxeth 06:55 case)', () => {
	// MC a started 16 Oct 10:00 (trading day 15-16); its cMCE row sits at 17 Oct 06:55 (trading day 16-17 by the clock).
	const A = [
		row('2026-10-16 10:00:00', 'a'),
		row('2026-10-16 20:00:00', 'a'),
		row('2026-10-17 06:55:00', 'a', 'MCEND', 'cMCE'),
	];

	it('moves the record to the day its MC started and names the MC', () => {
		expect(decide(A, '2026-10-17T06:55:00+00:00')).toEqual({
			clockDay: '2026-10-17',
			ownerDay: '2026-10-16',
			moved: true,
			reason: 'moved',
			mcId: 'a',
			mcStart: '2026-10-16 10:00:00',
		});
	});

	it('reads the dump timestamp form "YYYY-MM-DD HH:MM:SS+00" the same way', () => {
		expect(decide(A, '2026-10-17 06:55:00+00')).toMatchObject({
			moved: true,
			ownerDay: '2026-10-16',
		});
	});

	it('keeps a record that is in its own trading day (the MC started after 17:00 of the same window)', () => {
		const rows = [row('2026-10-16 18:00:00', 'b'), row('2026-10-16 20:00:00', 'b')];
		expect(decide(rows, '2026-10-16T20:00:00+00:00')).toMatchObject({
			clockDay: '2026-10-17',
			ownerDay: '2026-10-17',
			moved: false,
			reason: 'own',
		});
	});

	it('never moves a record to a LATER day (owner days are never after the clock day)', () => {
		const owner = decide(A, '2026-10-16T10:00:00+00:00');
		expect(owner.moved).toBe(false);
		expect(owner.ownerDay).toBe('2026-10-16');
	});

	it('adopts an id-less row of the same minute (D35) and moves it with its MC', () => {
		const rows = [
			row('2026-10-16 10:00:00', 'a'),
			row('2026-10-17 06:55:00', '', 'MCEND', ''),
			row('2026-10-17 06:55:00', 'a', 'MCEND', 'cMCE'),
		];
		expect(decide(rows, '2026-10-17T06:55:00+00:00')).toMatchObject({
			moved: true,
			ownerDay: '2026-10-16',
			mcId: 'a',
		});
	});
});

describe('createOwnerIndex().decide: the minute holds two MC ids (a closing MC and a new one)', () => {
	it('keeps the record when one candidate does not start before the clock day (peth 28 Sep 21:38, id 39139)', () => {
		const rows = [
			row('2026-09-28 10:00:00', 'fa5afff6'),
			row('2026-09-28 21:38:00', 'fa5afff6', 'MCEND', 'x'),
			row('2026-09-28 21:38:00', 'b3a2c705', '1', 'y'),
		];
		// clock day 29 Sep; the new MC owns 29 Sep, the closing one 28 Sep: not "every candidate earlier".
		expect(decide(rows, '2026-09-28T21:38:00+00:00')).toMatchObject({
			clockDay: '2026-09-29',
			ownerDay: '2026-09-29',
			moved: false,
			reason: 'kept-owner-not-earlier',
		});
	});

	it('moves the record when every candidate agrees on one earlier owner day', () => {
		const rows = [
			row('2026-10-15 20:00:00', 'x'),
			row('2026-10-15 21:00:00', 'z'),
			row('2026-10-17 03:00:00', 'x', 'MCEND', 'e1'),
			row('2026-10-17 03:00:00', 'z', '1', 'e2'),
		];
		expect(decide(rows, '2026-10-17T03:00:00+00:00')).toMatchObject({
			moved: true,
			ownerDay: '2026-10-16',
		});
	});

	it('keeps the record when the earlier candidates disagree on the owner day', () => {
		const rows = [
			row('2026-10-14 20:00:00', 'x'),
			row('2026-10-15 21:00:00', 'z'),
			row('2026-10-17 03:00:00', 'x', 'MCEND', 'e1'),
			row('2026-10-17 03:00:00', 'z', '1', 'e2'),
		];
		expect(decide(rows, '2026-10-17T03:00:00+00:00')).toMatchObject({
			moved: false,
			reason: 'kept-disagree',
			ownerDay: '2026-10-17',
		});
	});
});

describe('createOwnerIndex().decide: no pipeline row at the minute (FSP / regSVA records)', () => {
	const A = [row('2026-10-16 10:00:00', 'a'), row('2026-10-17 08:00:00', 'a')];

	it('moves the record when exactly ONE MC span of the chart covers the minute', () => {
		expect(decide(A, '2026-10-17T06:55:00+00:00')).toMatchObject({
			moved: true,
			ownerDay: '2026-10-16',
			mcId: 'a',
			reason: 'moved',
		});
	});

	it('keeps the clock day (own) when the one covering MC started in the record own trading day', () => {
		const rows = [row('2026-10-17 01:00:00', 'a'), row('2026-10-17 08:00:00', 'a')];
		expect(decide(rows, '2026-10-17T06:55:00+00:00')).toMatchObject({
			moved: false,
			reason: 'own',
			ownerDay: '2026-10-17',
		});
	});

	it('keeps the clock day when no MC span covers the minute', () => {
		expect(decide(A, '2026-10-17T09:00:00+00:00')).toMatchObject({
			moved: false,
			reason: 'kept-no-mc',
		});
	});

	it('keeps the clock day when two MC spans cover the minute', () => {
		const rows = [...A, row('2026-10-16 12:00:00', 'b'), row('2026-10-17 07:30:00', 'b')];
		expect(decide(rows, '2026-10-17T06:55:00+00:00')).toMatchObject({
			moved: false,
			reason: 'kept-ambiguous',
		});
	});
});

describe('createOwnerIndex().decide: incomplete data falls back to the clock day', () => {
	const A = [row('2026-10-16 10:00:00', 'a'), row('2026-10-17 06:55:00', 'a', 'MCEND', 'cMCE')];

	it('keeps the clock day when the MC first row lies on the first loaded date (its start may be earlier)', () => {
		expect(decide(A, '2026-10-17T06:55:00+00:00', { loadedFrom: '2026-10-16' })).toMatchObject({
			moved: false,
			reason: 'kept-open-start',
		});
		expect(decide(A, '2026-10-17T06:55:00+00:00', { loadedFrom: '2026-10-10' })).toMatchObject({
			moved: true,
		});
	});

	it('keeps the clock day for a truncated chart (the load hit the row limit)', () => {
		expect(decide(A, '2026-10-17T06:55:00+00:00', { truncated: true })).toMatchObject({
			moved: false,
			ownerDay: '2026-10-17',
			reason: 'kept-truncated',
		});
	});

	it('keeps the clock day while the pipeline rows are not loaded (rows null)', () => {
		expect(decide(null, '2026-10-17T06:55:00+00:00')).toMatchObject({
			moved: false,
			ownerDay: '2026-10-17',
			reason: 'kept-no-rows',
		});
	});

	it('keeps an unparseable timestamp (nothing hide): no clock day, no owner day', () => {
		expect(decide(A, 'garbage')).toEqual({
			clockDay: null,
			ownerDay: null,
			moved: false,
			reason: 'kept-unparsed',
			mcId: '',
			mcStart: null,
		});
	});
});

describe('ownerSpanOf', () => {
	it('loads the pipeline from 5 calendar dates before the first day to the last clock window the page reads', () => {
		expect(OWNER_LOOKAHEAD_DAYS).toBe(3);
		expect(ownerSpanOf({ start: '2026-10-16', end: '2026-10-16' })).toEqual({
			from: '2026-10-11',
			to: '2026-10-19',
		});
		expect(ownerSpanOf({ start: '2026-10-16', end: '2026-10-18' })).toEqual({
			from: '2026-10-11',
			to: '2026-10-21',
		});
	});
});

describe('createOwnerIndex().decide: the move is capped by the clock windows the owner day page reads (F1)', () => {
	// MC a starts 10 Oct 10:00 (trading day 10 Oct) and runs for days. The page of 10 Oct reads the clock windows 10..13 Oct
	// (OWNER_LOOKAHEAD_DAYS = 3), so a record of the 14 Oct window must stay on 14 Oct: 10 Oct never loads it.
	const LONG = [
		row('2026-10-10 10:00:00', 'a'),
		row('2026-10-13 06:55:00', 'a'),
		row('2026-10-14 06:55:00', 'a', 'MCEND', 'cMCE'),
	];

	it('moves a record whose clock day is exactly OWNER_LOOKAHEAD_DAYS after the owner day', () => {
		expect(decide(LONG, '2026-10-13T06:55:00+00:00')).toMatchObject({
			clockDay: '2026-10-13',
			ownerDay: '2026-10-10',
			moved: true,
			reason: 'moved',
		});
	});

	it('keeps a record whose gap is one day more (candidate path): clock day, reason kept-beyond-lookahead', () => {
		expect(decide(LONG, '2026-10-14T06:55:00+00:00')).toEqual({
			clockDay: '2026-10-14',
			ownerDay: '2026-10-14',
			moved: false,
			reason: 'kept-beyond-lookahead',
			mcId: '',
			mcStart: null,
		});
	});

	it('keeps it on the span path too (no pipeline row at the minute)', () => {
		expect(decide(LONG, '2026-10-14T05:00:00+00:00')).toMatchObject({
			ownerDay: '2026-10-14',
			moved: false,
			reason: 'kept-beyond-lookahead',
		});
		expect(decide(LONG, '2026-10-13T05:00:00+00:00')).toMatchObject({
			ownerDay: '2026-10-10',
			moved: true,
		});
	});
});

describe('createOwnerIndex().decide: the span path keeps an open start (F2 a)', () => {
	// No pipeline row at 17 Oct 06:55, one MC span covers it, and its first row lies on the first loaded date.
	const SPAN = [row('2026-10-16 10:00:00', 'a'), row('2026-10-17 08:00:00', 'a')];

	it('keeps the clock day when the covering span starts on the first loaded date', () => {
		expect(
			decide(SPAN, '2026-10-17T06:55:00+00:00', { loadedFrom: '2026-10-16' }),
		).toMatchObject({
			moved: false,
			reason: 'kept-open-start',
			ownerDay: '2026-10-17',
		});
	});

	it('moves it when the load reaches back before the MC start', () => {
		expect(
			decide(SPAN, '2026-10-17T06:55:00+00:00', { loadedFrom: '2026-10-15' }),
		).toMatchObject({
			moved: true,
			ownerDay: '2026-10-16',
		});
	});
});

describe('createOwnerIndex keeps the FIRST-ROW owner day even when the rows carry a TpPdLtime (D45 does not reach D44)', () => {
	// The Single Story lists this MC on 26-27 Oct (its TpPdL 16:47); Set Story (D44, pending the operator, PROGRESS F5) keeps the first row, so a Set Story
	// record of the MC stays on 27-28 Oct.
	const tp = '2026-10-27 16:47:00';
	const ROWS: McRowInput[] = [
		{ time: '2026-10-26 10:00:00', mcId: 'prev', mr: 'MCEND', exitType: 'cMCE' },
		{ time: '2026-10-27 17:12:00', mcId: 'm', mr: '1', tpPdLtime: tp },
		{ time: '2026-10-28 01:10:00', mcId: 'm', mr: 'MCEND', exitType: 'cMCE', tpPdLtime: tp },
	];

	it('a record at the cMCE minute stays on its clock day', () => {
		expect(decide(ROWS, '2026-10-28T01:10:00+00:00')).toMatchObject({
			clockDay: '2026-10-28',
			ownerDay: '2026-10-28',
			moved: false,
			reason: 'own',
		});
	});
});
