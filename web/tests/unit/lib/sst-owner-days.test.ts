import { describe, expect, it } from 'vitest';
import type { ChartId } from '@/config/charts';
import type { McRowInput } from '@/lib/mc-ownership';
import { ownerDaysOf } from '@/lib/sst-owner-days';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import type { SetStoryChart } from '@/types/sst';

/**
 * D44 assembly: which records each requested trading day lists once the owner day replaces the clock day. The scenario
 * is the operator case: fxeth 17 Oct 06:55 `0SP pink cMCE #Set=1` (trading day 16-17 by the clock) closes an MC that
 * started on 16 Oct 09:00 (trading day 15-16).
 */
const D0 = '2026-10-16';
const D1 = '2026-10-17';

function rec(id: number, timestamp: string, story: string, status = 'None'): SstRecord {
	return {
		id,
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
		glossary: [],
	};
}

function day(
	groups: readonly { pair: string; records: SstRecord[]; status: string | null }[],
): SetStoryChart[] {
	return toSetStoryCharts({
		success: true,
		pairs_count: groups.length,
		data: groups.map((group) => ({
			pair: group.pair,
			zone: 'Zone 1',
			status: group.status,
			count: group.records.length,
			records: group.records,
		})),
	});
}

const row = (time: string, mcId: string, mr = '1', exitType = ''): McRowInput => ({
	time,
	mcId,
	mr,
	exitType,
});

const CLOSE = rec(42125, '2026-10-17T06:55:00+00:00', '0SP pink cMCE #Set=1', '#dePrio #iSP');
const OPEN = rec(100, '2026-10-16T09:43:00+00:00', 'Inversion-nP-1SP', '#iSP');
const MIDDAY = rec(101, '2026-10-16T16:30:00+00:00', 'xPip');
const NEW_MC = rec(200, '2026-10-17T11:37:00+00:00', 'nP-0SP AQH xPip');
const PBTC = rec(300, '2026-10-17T06:55:00+00:00', 'xPip');

const CLOCK = new Map<string, SetStoryChart[]>([
	[
		D0,
		day([
			{ pair: 'fx-ethusd', records: [OPEN, MIDDAY], status: '#iSP' },
			{ pair: 'poly-btcusd', records: [], status: null },
		]),
	],
	[
		D1,
		day([
			{ pair: 'fx-ethusd', records: [CLOSE, NEW_MC], status: '#dePrio #iSP' },
			{ pair: 'poly-btcusd', records: [PBTC], status: null },
			{
				pair: 'mystery-pair',
				records: [rec(900, '2026-10-17T06:55:00+00:00', 'raw')],
				status: null,
			},
		]),
	],
]);

const ROWS: Partial<Record<ChartId, McRowInput[]>> = {
	fxeth: [
		row('2026-10-16 09:00:00', 'a'),
		row('2026-10-16 09:43:00', 'a'),
		row('2026-10-17 06:55:00', 'a', 'MCEND', 'cMCE'),
		row('2026-10-17 11:37:00', 'c'),
	],
	pbtc: [row('2026-10-16 18:00:00', 'p'), row('2026-10-17 06:55:00', 'p')],
};

const input = (days: string[], rows: typeof ROWS | null = ROWS, capped: ChartId[] = []) => ({
	days,
	clock: CLOCK,
	rows,
	loadedFrom: '2026-10-10',
	capped,
});

const fx = (charts: readonly SetStoryChart[]) => {
	const entry = charts.find((chart) => chart.key === 'fxeth');
	if (!entry) throw new Error('fxeth card missing');
	return entry;
};

describe('ownerDaysOf: the moved record is listed on its owner day only', () => {
	const result = ownerDaysOf(input([D0, D1]));

	it('lists the record on 15-16 (owner day), in time order, with an owner mark that keeps the stored record', () => {
		const entry = fx(result.get(D0)?.charts ?? []);
		expect(entry.records.map((record) => record.id)).toEqual([100, 101, 42125]);
		const moved = entry.records[2];
		expect(moved.displayOwner).toEqual({
			chart: 'fxeth',
			clockDay: D1,
			ownerDay: D0,
			mcId: 'a',
			mcStart: '2026-10-16 09:00:00',
		});
		expect({ ...moved, displayOwner: undefined }).toEqual({
			...CLOSE,
			displayOwner: undefined,
		});
		expect(result.get(D0)?.movedIn).toBe(1);
	});

	it('removes it from 16-17 and leaves one pointer for the clock window (nothing hide)', () => {
		const entry = fx(result.get(D1)?.charts ?? []);
		expect(entry.records.map((record) => record.id)).toEqual([200]);
		expect(entry.pointers).toEqual([
			{
				chartKey: 'fxeth',
				chartLabel: 'fxeth',
				clockDay: D1,
				ownerDay: D0,
				mcId: 'a',
				mcStart: '2026-10-16 09:00:00',
				count: 1,
				first: '2026-10-17 06:55:00',
				last: '2026-10-17 06:55:00',
				recordIds: [42125],
			},
		]);
		expect(result.get(D1)?.movedOut).toBe(1);
	});

	it('recomputes the latest status from the listed records (the status moves with the record)', () => {
		expect(fx(result.get(D0)?.charts ?? []).latestStatus).toBe('#dePrio #iSP');
		expect(fx(result.get(D1)?.charts ?? []).latestStatus).toBe('None');
	});

	it('lists every record exactly once over the requested days', () => {
		const ids = [...result.values()].flatMap((entry) =>
			entry.charts.flatMap((chart) => chart.records.map((record) => record.id)),
		);
		expect(ids.slice().sort((a, b) => a - b)).toEqual([100, 101, 200, 300, 900, 42125]);
	});

	it('leaves an untouched chart and an unknown pair as the same objects', () => {
		const before = CLOCK.get(D1) ?? [];
		const after = result.get(D1)?.charts ?? [];
		for (const key of ['pbtc', 'pair:mystery-pair']) {
			expect(after.find((chart) => chart.key === key)).toBe(
				before.find((chart) => chart.key === key),
			);
		}
	});

	it('does not mutate the loaded records', () => {
		expect(CLOSE).not.toHaveProperty('displayOwner');
		expect(fx(CLOCK.get(D1) ?? []).records[0]).toBe(CLOSE);
	});
});

describe('ownerDaysOf: one day asked alone', () => {
	it('16-17 alone: the record leaves, the pointer names 15-16, no moved-in record', () => {
		const result = ownerDaysOf(input([D1]));
		expect([...result.keys()]).toEqual([D1]);
		expect(fx(result.get(D1)?.charts ?? []).records.map((record) => record.id)).toEqual([200]);
		expect(fx(result.get(D1)?.charts ?? []).pointers?.[0]).toMatchObject({
			ownerDay: D0,
			count: 1,
		});
	});

	it('15-16 alone: the record of the LATER clock window is listed (the day reads the clock windows after it)', () => {
		const result = ownerDaysOf(input([D0]));
		expect(fx(result.get(D0)?.charts ?? []).records.map((record) => record.id)).toEqual([
			100, 101, 42125,
		]);
		// the own records of the later window (200) are not listed here
		expect(fx(result.get(D0)?.charts ?? []).pointers ?? []).toEqual([]);
	});

	it('returns no entry for a requested day whose clock window is not loaded', () => {
		expect(ownerDaysOf(input(['2026-10-15'])).size).toBe(0);
	});
});

describe('ownerDaysOf: every doubt falls back to the clock day', () => {
	it.each([
		['a truncated pipeline load of the chart', input([D0, D1], ROWS, ['fxeth'])],
		['pipeline rows not loaded', input([D0, D1], null)],
	])('%s', (_name, args) => {
		const result = ownerDaysOf(args);
		expect(fx(result.get(D0)?.charts ?? []).records.map((record) => record.id)).toEqual([
			100, 101,
		]);
		expect(fx(result.get(D1)?.charts ?? []).records.map((record) => record.id)).toEqual([
			42125, 200,
		]);
		expect(fx(result.get(D1)?.charts ?? []).pointers ?? []).toEqual([]);
		expect(fx(result.get(D1)?.charts ?? []).latestStatus).toBe('#dePrio #iSP');
		expect(result.get(D0)?.movedIn).toBe(0);
	});

	it('keeps the other charts of a truncated load resolved', () => {
		const rows = {
			...ROWS,
			pbtc: [row('2026-10-15 18:00:00', 'p'), row('2026-10-17 06:55:00', 'p')],
		};
		const result = ownerDaysOf(input([D0, D1], rows, ['fxeth']));
		const pbtc = result.get(D0)?.charts.find((chart) => chart.key === 'pbtc');
		// pbtc 17 Oct 06:55 belongs to an MC that started 15 Oct 18:00 (trading day 16-... = 2026-10-16): it moves
		expect(pbtc?.records.map((record) => record.id)).toEqual([300]);
	});
});

describe('ownerDaysOf: latest status follows the rule of the Go API (F3: model.Record.HasStatus)', () => {
	// The API counts as "no status" exactly NULL, '' and 'None' (case and spaces matter); the page must agree with it.
	const latestOf = (status: string | null) => {
		const close = { ...CLOSE, status } as SstRecord;
		const clock = new Map<string, SetStoryChart[]>([
			[D0, day([{ pair: 'fx-ethusd', records: [OPEN], status: '#iSP' }])],
			[D1, day([{ pair: 'fx-ethusd', records: [close], status: null }])],
		]);
		const result = ownerDaysOf({ ...input([D0]), clock });
		return fx(result.get(D0)?.charts ?? []).latestStatus;
	};

	it('skips NULL, the empty string and exactly "None"', () => {
		expect(latestOf(null)).toBe('#iSP');
		expect(latestOf('')).toBe('#iSP');
		expect(latestOf('None')).toBe('#iSP');
	});

	it('keeps any other text as a status, stored verbatim ("NONE", "none", " None", "  ")', () => {
		expect(latestOf('NONE')).toBe('NONE');
		expect(latestOf('none')).toBe('none');
		expect(latestOf(' None')).toBe(' None');
		expect(latestOf('  ')).toBe('  ');
	});
});
