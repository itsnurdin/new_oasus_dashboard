import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hasStatus } from '@/app/(dashboard)/set-story/_lib/filters';
import { rtScanOnZeroSp, type ShownRecord } from '@/app/(dashboard)/set-story/_lib/rt-scan';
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
 * D44 over the REAL data: the live sst table (read-only dump, `OWNER_SST_DUMP`, 1,883 rows after migration 103) and the
 * live pipeline rows (`NOMCID_LIVE_DIR`, six charts); skipped without both. Every page is built from what the hook
 * loads for its day: the clock windows D..D+3 and the chunked pipeline span (`pageOf`).
 * Scope: Sept + Oct 2026 = 61 trading days, 1,613 sst records.
 */
const DIR = process.env.NOMCID_LIVE_DIR ?? '';
const DUMP = process.env.OWNER_SST_DUMP ?? '';
const hasLive =
	DIR !== '' && existsSync(`${DIR}/pbtc_V5_maincrypto.csv`) && DUMP !== '' && existsSync(DUMP);

const EXPECTED_MOVES: Readonly<
	Record<number, { chart: ChartId; clockDay: string; ownerDay: string }>
> = {
	38921: { chart: 'abtc', clockDay: '2026-09-24', ownerDay: '2026-09-23' },
	39152: { chart: 'aeth', clockDay: '2026-09-29', ownerDay: '2026-09-28' },
	39153: { chart: 'aeth', clockDay: '2026-09-29', ownerDay: '2026-09-28' },
	41517: { chart: 'peth', clockDay: '2026-10-11', ownerDay: '2026-10-10' },
	41518: { chart: 'peth', clockDay: '2026-10-11', ownerDay: '2026-10-10' },
	41519: { chart: 'peth', clockDay: '2026-10-11', ownerDay: '2026-10-10' },
	41520: { chart: 'peth', clockDay: '2026-10-11', ownerDay: '2026-10-10' },
	41521: { chart: 'peth', clockDay: '2026-10-11', ownerDay: '2026-10-10' },
	41522: { chart: 'peth', clockDay: '2026-10-11', ownerDay: '2026-10-10' },
	41879: { chart: 'fxeth', clockDay: '2026-10-27', ownerDay: '2026-10-26' },
	41880: { chart: 'aeth', clockDay: '2026-10-27', ownerDay: '2026-10-26' },
	41884: { chart: 'fxeth', clockDay: '2026-10-27', ownerDay: '2026-10-26' },
	41885: { chart: 'aeth', clockDay: '2026-10-27', ownerDay: '2026-10-26' },
	41887: { chart: 'fxeth', clockDay: '2026-10-27', ownerDay: '2026-10-26' },
	41888: { chart: 'fxeth', clockDay: '2026-10-27', ownerDay: '2026-10-26' },
	41889: { chart: 'aeth', clockDay: '2026-10-27', ownerDay: '2026-10-26' },
	41890: { chart: 'aeth', clockDay: '2026-10-27', ownerDay: '2026-10-26' },
	41918: { chart: 'fxeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	41919: { chart: 'aeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	41920: { chart: 'fxeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	41921: { chart: 'aeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	41922: { chart: 'fxeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	41923: { chart: 'aeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	41924: { chart: 'aeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	41925: { chart: 'aeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	41926: { chart: 'fxeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	42584: { chart: 'aeth', clockDay: '2026-09-23', ownerDay: '2026-09-22' },
	42585: { chart: 'fxeth', clockDay: '2026-09-23', ownerDay: '2026-09-22' },
	42610: { chart: 'fxbtc', clockDay: '2026-09-29', ownerDay: '2026-09-28' },
	42696: { chart: 'fxeth', clockDay: '2026-10-17', ownerDay: '2026-10-16' },
	42764: { chart: 'fxeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
	42765: { chart: 'fxeth', clockDay: '2026-10-28', ownerDay: '2026-10-27' },
};

// D49 (F5, 2026-12-11): Set Story reads the Single Story owner day (the trading day of the MC TpPdLtime). The six D44
// records (42584, 42585, 42610, 42696, 39152, 39153) keep their move; 26 records of the six D45 MCs are added: peth
// a81b4b32 (41517-41522), abtc 9d7d8f9a (38921), fxeth ea53f878 / aeth e3ba38e2 (41879-41890), fxeth 2cf66c58 / aeth
// cadc5cb2 (41918-41926, 42764, 42765). Their max_cap / max_cap_cum are NULL.
// 2026-12-11: repinned from the dump after migration 102 to the dump after migration 103 (297 sst rows reloaded under new
// ids, 1,884 -> 1,883 rows; Sept + Oct 1,614 -> 1,613 records, 357 -> 354 with a glossary). The six moved records are the
// same six events under their new ids: 38908 -> 42585, 38909 -> 42584, 39144 -> 42610, 42125 -> 42696 (39152 / 39153
// kept); the aeth 14-15 Oct pair 41623 / 41624 -> 42681 / 42682. The rules and the other counts are unchanged.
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

	it('reads 1,613 sst records of Sept + Oct over 61 trading days', () => {
		expect(days).toHaveLength(61);
		expect(records).toHaveLength(1613);
	});

	it('moves EXACTLY 32 records (the 6 of D44 + 26 of D49), each to the trading day of its MC TpPdL, and nothing else', () => {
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

	it('F5: fxeth 2cf66c58 (TpPdL 27 Oct 16:47): its six records sit on 26-27 Oct with the Single Story card, 27-28 Oct points to them', () => {
		const ids = [41918, 41920, 41922, 41926, 42764, 42765];
		const own = chartOf(pages.get('2026-10-27')?.charts ?? [], 'fxeth');
		for (const id of ids) {
			const record = own.records.find((candidate) => candidate.id === id);
			expect(record?.displayOwner, String(id)).toMatchObject({
				chart: 'fxeth',
				clockDay: '2026-10-28',
				ownerDay: '2026-10-27',
				mcStart: '2026-10-27 16:47:00',
			});
		}
		const later = chartOf(pages.get('2026-10-28')?.charts ?? [], 'fxeth');
		expect(later.records.filter((record) => ids.includes(record.id))).toHaveLength(0);
		expect(later.pointers?.flatMap((pointer) => pointer.recordIds).sort()).toEqual(
			[...ids].sort(),
		);
	});

	it('KPI / Max CAP (F5): no moved record carries max_cap or max_cap_cum, so the per-day Max CAP totals are unchanged on all 61 days', () => {
		for (const id of Object.keys(EXPECTED_MOVES).map(Number)) {
			const record = records.find((candidate) => candidate.id === id);
			expect(record?.max_cap ?? null, String(id)).toBeNull();
			expect(record?.max_cap_cum ?? null, String(id)).toBeNull();
		}
		const capOf = (charts: Parameters<typeof idsOf>[0]) =>
			charts.reduce(
				(sum, entry) =>
					sum + entry.records.reduce((inner, record) => inner + (record.max_cap ?? 0), 0),
				0,
			);
		for (const day of days)
			expect(capOf(pages.get(day)?.charts ?? []), day).toBeCloseTo(
				capOf(clockChartsOf(records, day)),
				9,
			);
	});

	it('KPI (F5): the Active status count differs from the clock listing on exactly four days, the record totals on twelve', () => {
		const statusOf = (charts: Parameters<typeof idsOf>[0]) =>
			charts.reduce(
				(sum, entry) =>
					sum + entry.records.filter((record) => hasStatus(record.status)).length,
				0,
			);
		const changed = days.flatMap((day) => {
			const before = statusOf(clockChartsOf(records, day));
			const after = statusOf(pages.get(day)?.charts ?? []);
			return before === after ? [] : [[day, before, after]];
		});
		expect(changed).toEqual([
			['2026-09-28', 3, 4],
			['2026-09-29', 1, 0],
			['2026-10-27', 4, 6],
			['2026-10-28', 4, 2],
		]);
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

	it('changes the record count of exactly twelve day pages (the days that lose or gain a record)', () => {
		const changed = days.flatMap((day) => {
			const before = clockIds(day).length;
			const after = ownerIds(day).length;
			return before === after ? [] : [[day, before, after]];
		});
		expect(changed).toEqual([
			['2026-09-22', 42, 44],
			['2026-09-23', 15, 14],
			['2026-09-24', 44, 43],
			['2026-09-28', 46, 49],
			['2026-09-29', 21, 18],
			['2026-10-10', 16, 22],
			['2026-10-11', 33, 27],
			['2026-10-16', 31, 32],
			['2026-10-17', 44, 43],
			['2026-10-26', 6, 14],
			['2026-10-27', 39, 42],
			['2026-10-28', 21, 10],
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
		expect(d0.records[d0.records.length - 1].id).toBe(42696);
		const d1 = chartOf(pages.get('2026-10-17')?.charts ?? [], 'fxeth');
		expect(d1.records).toHaveLength(0);
		expect(d1.latestStatus).toBe('None');
		expect(d1.pointers).toHaveLength(1);
		expect(d1.pointers?.[0]).toMatchObject({
			ownerDay: '2026-10-16',
			count: 1,
			recordIds: [42696],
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

	describe('the display rules of the pairs (D34 / D37 / D38 / D42) on the real glossary', () => {
		const shownOf = (charts: Parameters<typeof idsOf>[0]): ShownRecord[] =>
			charts.flatMap((entry) => rtScanOnZeroSp(entry.records));
		const owner = days.flatMap((day) => shownOf(pages.get(day)?.charts ?? []));
		const clock = days.flatMap((day) => shownOf(clockChartsOf(records, day)));
		const statusMoved = (list: readonly ShownRecord[]) =>
			list.filter((record) => record.displayStatusMoved);
		const chainMarked = (list: readonly ShownRecord[]) =>
			list.filter(
				(record) => record.displayMoved || record.displayCopied || record.displayAdded,
			);

		it('reads the glossary column of the dump (the helper no longer drops it)', () => {
			expect(records.filter((record) => record.glossary.length > 0)).toHaveLength(354);
			expect(records.find((record) => record.id === 42681)?.glossary).toEqual([
				'pass RT - {RT Scan}',
				'pass btSP - {neutral}',
			]);
			expect(records.find((record) => record.id === 42696)?.glossary).toBeDefined();
		});

		it('the owner listing shows 21 `moved` status pills and 91 rows with chain marks, the same records as the clock listing', () => {
			expect(statusMoved(owner)).toHaveLength(21);
			expect(chainMarked(owner)).toHaveLength(91);
			const ids = (list: readonly ShownRecord[]) => list.map((record) => record.id).sort();
			expect(ids(statusMoved(owner))).toEqual(ids(statusMoved(clock)));
			expect(ids(chainMarked(owner))).toEqual(ids(chainMarked(clock)));
		});

		it('every `moved` pill has its status on the AQH row of the same chart and minute (D42)', () => {
			let checked = 0;
			for (const day of days) {
				for (const entry of pages.get(day)?.charts ?? []) {
					const shown = rtScanOnZeroSp(entry.records);
					for (const normal of statusMoved(shown)) {
						checked++;
						const aqh = shown.find(
							(record) =>
								record.timestamp === normal.timestamp &&
								record.story_action === 'nP-0SP AQH xPip',
						);
						expect(aqh?.displayStatus, `${day} ${normal.id}`).toBeDefined();
						expect(normal.status).not.toBe('None');
					}
				}
			}
			expect(checked).toBe(21);
		});

		it('aeth 14-15 Oct 02:03 (ids 42681 / 42682): the pink row stores #tSP-3 and shows `moved`, the AQH row shows it', () => {
			const shown = shownOf([chartOf(pages.get('2026-10-15')?.charts ?? [], 'aeth')]);
			const pink = shown.find((record) => record.id === 42681);
			const aqh = shown.find((record) => record.id === 42682);
			expect(pink?.status).toBe('#tSP-3');
			expect(pink?.displayStatusMoved).toBe(true);
			expect(aqh?.status).toBe('None');
			expect(aqh?.displayStatus).toBe('#tSP-3');
		});
	});
});
