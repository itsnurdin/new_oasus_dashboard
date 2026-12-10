import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { createOwnerIndex, OWNER_LOOKAHEAD_DAYS } from '@/lib/sst-owner';
import { addTradingDays, tradingDayOf } from '@/lib/trading-day';
import { readLiveRows, tradingDaysOfSeptOct } from '../single-story/nomcid-helpers';
import {
	chartOf,
	clockChartsOf,
	type DumpRecord,
	idsOf,
	pageOf,
	pipelineTablesOf,
	readSstDump,
} from './owner-day-helpers';

/**
 * D44 over the REAL data: the live sst table (read-only dump, `OWNER_SST_DUMP`, 1,884 rows after migration 102) and the
 * live pipeline rows (`NOMCID_LIVE_DIR`, six charts); skipped without both. Every page is built from what the hook
 * loads for its day: the clock windows D..D+3 and the chunked pipeline span (`pageOf`).
 * Scope: Sept + Oct 2026 = 61 trading days, 1,614 sst records.
 */
const DIR = process.env.NOMCID_LIVE_DIR ?? '';
const DUMP = process.env.OWNER_SST_DUMP ?? '';
const hasLive =
	DIR !== '' && existsSync(`${DIR}/pbtc_V5_maincrypto.csv`) && DUMP !== '' && existsSync(DUMP);

const EXPECTED_MOVES: Readonly<
	Record<number, { chart: ChartId; clockDay: string; ownerDay: string }>
> = {
	38908: { chart: 'fxeth', clockDay: '2026-09-23', ownerDay: '2026-09-22' },
	38909: { chart: 'aeth', clockDay: '2026-09-23', ownerDay: '2026-09-22' },
	39144: { chart: 'fxbtc', clockDay: '2026-09-29', ownerDay: '2026-09-28' },
	39152: { chart: 'aeth', clockDay: '2026-09-29', ownerDay: '2026-09-28' },
	39153: { chart: 'aeth', clockDay: '2026-09-29', ownerDay: '2026-09-28' },
	42125: { chart: 'fxeth', clockDay: '2026-10-17', ownerDay: '2026-10-16' },
};

describe.skipIf(!hasLive)('real data: the owner day of every sst record (D44)', () => {
	const days = tradingDaysOfSeptOct();
	const records: DumpRecord[] = hasLive
		? readSstDump(DUMP).filter((record) => {
				const day = tradingDayOf(record.timestamp);
				return day >= days[0] && day <= days[days.length - 1];
			})
		: [];
	const tables = hasLive
		? pipelineTablesOf(
				Object.fromEntries(
					CHART_IDS.map((chart) => [chart, readLiveRows(DIR, chart)]),
				) as unknown as Parameters<typeof pipelineTablesOf>[0],
			)
		: null;
	const pages = new Map(
		hasLive ? days.map((day) => [day, pageOf(day, records, tables)] as const) : [],
	);
	const clockIds = (day: string) => idsOf(clockChartsOf(records, day));
	const ownerIds = (day: string) => idsOf(pages.get(day)?.charts ?? []);

	it('reads 1,614 sst records of Sept + Oct over 61 trading days', () => {
		expect(days).toHaveLength(61);
		expect(records).toHaveLength(1614);
	});

	it('moves EXACTLY six records, each to the day its MC started, and nothing else', () => {
		const moved = [...pages.entries()].flatMap(([day, page]) =>
			page.charts.flatMap((entry) =>
				entry.records.flatMap((record) =>
					record.displayOwner ? [{ ...record.displayOwner, id: record.id, day }] : [],
				),
			),
		);
		expect(moved.map((entry) => entry.id).sort((a, b) => a - b)).toEqual(
			Object.keys(EXPECTED_MOVES).map(Number),
		);
		for (const entry of moved) {
			const expected = EXPECTED_MOVES[entry.id];
			expect(entry.chart).toBe(expected.chart);
			expect(entry.clockDay).toBe(expected.clockDay);
			expect(entry.ownerDay).toBe(expected.ownerDay);
			expect(entry.day).toBe(expected.ownerDay);
		}
	});

	it('lists every sst record on exactly one day of the whole range (or as a pointer on its clock day)', () => {
		const listed = days.flatMap((day) => ownerIds(day));
		expect(listed).toHaveLength(records.length);
		expect(new Set(listed).size).toBe(records.length);
		expect([...listed].sort((a, b) => a - b)).toEqual(
			records.map((record) => record.id).sort((a, b) => a - b),
		);
		const pointed = days.flatMap((day) =>
			(pages.get(day)?.charts ?? []).flatMap((entry) =>
				(entry.pointers ?? []).flatMap((pointer) => pointer.recordIds),
			),
		);
		expect(pointed.sort((a, b) => a - b)).toEqual(Object.keys(EXPECTED_MOVES).map(Number));
	});

	it('peth 28 Sep 21:38 (id 39139, two MC ids at the minute) stays on 28-29 Sep', () => {
		const entry = chartOf(pages.get('2026-09-29')?.charts ?? [], 'peth');
		const record = entry.records.find((candidate) => candidate.id === 39139);
		expect(record).toBeDefined();
		expect(record?.displayOwner).toBeUndefined();
	});

	it('the sheet days 4-5 .. 9-10 Sep and 15-16 Sep are identical to the clock listing', () => {
		for (const day of [
			'2026-09-05',
			'2026-09-06',
			'2026-09-07',
			'2026-09-08',
			'2026-09-09',
			'2026-09-10',
			'2026-09-16',
		]) {
			expect(ownerIds(day), day).toEqual(clockIds(day));
			const clock = clockChartsOf(records, day);
			expect(
				(pages.get(day)?.charts ?? []).map((entry) => [
					entry.key,
					entry.latestStatus,
					entry.pointers,
				]),
				day,
			).toEqual(clock.map((entry) => [entry.key, entry.latestStatus, undefined]));
		}
	});

	it('changes the record count of exactly six day pages (the days that lose or gain a record)', () => {
		const changed = days.flatMap((day) => {
			const before = clockIds(day).length;
			const after = ownerIds(day).length;
			return before === after ? [] : [[day, before, after]];
		});
		expect(changed).toEqual([
			['2026-09-22', 42, 44],
			['2026-09-23', 15, 13],
			['2026-09-28', 46, 49],
			['2026-09-29', 21, 18],
			['2026-10-16', 31, 32],
			['2026-10-17', 44, 43],
		]);
	});

	it('aeth: 27-28 Sep now ends with "eGVA #tSP-1" (6 records), 28-29 Sep with "None" (1 record)', () => {
		const d0 = chartOf(pages.get('2026-09-28')?.charts ?? [], 'aeth');
		expect([d0.records.length, d0.latestStatus]).toEqual([6, 'eGVA #tSP-1']);
		expect(chartOf(clockChartsOf(records, '2026-09-28'), 'aeth').latestStatus).toBe('None');
		const d1 = chartOf(pages.get('2026-09-29')?.charts ?? [], 'aeth');
		expect([d1.records.length, d1.latestStatus]).toEqual([1, 'None']);
		expect(chartOf(clockChartsOf(records, '2026-09-29'), 'aeth').latestStatus).toBe(
			'eGVA #tSP-1',
		);
	});

	it('fxeth: 15-16 Oct lists 12 records and latest status "#dePrio #iSP"; 16-17 Oct lists none, status None, one pointer', () => {
		const d0 = chartOf(pages.get('2026-10-16')?.charts ?? [], 'fxeth');
		expect(d0.records).toHaveLength(12);
		expect(d0.latestStatus).toBe('#dePrio #iSP');
		expect(d0.records[d0.records.length - 1].id).toBe(42125);
		const d1 = chartOf(pages.get('2026-10-17')?.charts ?? [], 'fxeth');
		expect(d1.records).toHaveLength(0);
		expect(d1.latestStatus).toBe('None');
		expect(d1.pointers).toHaveLength(1);
		expect(d1.pointers?.[0]).toMatchObject({
			ownerDay: '2026-10-16',
			count: 1,
			recordIds: [42125],
		});
	});

	it('falls back to the clock day for every record when the pipeline load is truncated or missing', () => {
		for (const day of ['2026-09-22', '2026-09-23', '2026-09-28', '2026-09-29', '2026-10-17']) {
			const truncated = pageOf(day, records, tables, 1);
			expect(idsOf(truncated.charts), day).toEqual(clockIds(day));
			expect(truncated.movedIn + truncated.movedOut).toBe(0);
			const missing = pageOf(day, records, null);
			expect(idsOf(missing.charts), day).toEqual(clockIds(day));
		}
	});

	it('F1: no move reaches past the clock windows the owner page reads (every real pipeline minute taken as a record)', () => {
		const gaps = new Map<number, number>();
		let beyond = 0;
		for (const chart of CHART_IDS) {
			const rows = tables?.[chart] ?? [];
			const index = createOwnerIndex({ rows, loadedFrom: null, truncated: false });
			for (const entry of rows) {
				const decision = index.decide(entry.time.replace(' ', 'T'));
				if (decision.reason === 'kept-beyond-lookahead') beyond++;
				if (!decision.moved || decision.clockDay === null || decision.ownerDay === null)
					continue;
				expect(
					addTradingDays(decision.ownerDay, OWNER_LOOKAHEAD_DAYS) >= decision.clockDay,
				).toBe(true);
				const gap = Math.round(
					(Date.parse(decision.clockDay) - Date.parse(decision.ownerDay)) / 86_400_000,
				);
				gaps.set(gap, (gaps.get(gap) ?? 0) + 1);
			}
		}
		// Real MCs last at most 3 trading days (fxbtc dc048ef6), so the cap never bites on the live data.
		expect(beyond).toBe(0);
		expect(Math.max(...gaps.keys())).toBe(OWNER_LOOKAHEAD_DAYS);
	});
});
