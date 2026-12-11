import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { groupByMc, mcSpanText } from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { assignMcOwnership, dayOfClock } from '@/lib/mc-ownership';
import {
	dayView,
	inputOf,
	rangeView,
	readLiveRows,
	toPipelineRows,
	tradingDaysOfSeptOct,
} from './nomcid-helpers';

/**
 * D40 over the REAL live pipeline rows (Sept + Oct 2026, six charts, 61 trading days). Set NOMCID_LIVE_DIR to the folder
 * holding `<chart>_V5_maincrypto.csv` (rows live after the OA-INC-21 reload, fxeth md5 16e14131...); without it this
 * suite is skipped. Across the six charts exactly the 14 rows of fxeth MC 9b6b902a that follow its MCEND row (17 Oct
 * 07:36 .. 09:37, left there when OA-INC-21 moved the MCEND from 09:48 to 06:55) are rows of an MC id after its first MCEND.
 */
const DIR = process.env.NOMCID_LIVE_DIR ?? '';
const hasLive = DIR !== '' && existsSync(`${DIR}/pbtc_V5_maincrypto.csv`);

describe.skipIf(!hasLive)('real live rows: rows of an MC id after its first MCEND (D40)', () => {
	const tables = (
		hasLive
			? Object.fromEntries(
					CHART_IDS.map((chart) => [
						chart,
						toPipelineRows(chart, readLiveRows(DIR, chart)),
					]),
				)
			: {}
	) as Record<ChartId, ReturnType<typeof toPipelineRows>>;
	const owned = (chart: ChartId) => assignMcOwnership(tables[chart], inputOf);

	it('rows of an MC id after its MCEND minute: the 14 rows of fxeth 9b6b902a (17 Oct 07:36 .. 09:37) and 1 of pbtc 5012cb07 (second MCEND row, same trading day)', () => {
		const found: string[] = [];
		for (const chart of CHART_IDS)
			for (const entry of owned(chart))
				if (
					!entry.adopted &&
					entry.mcEnd !== null &&
					(entry.row.cells.time ?? '').slice(0, 16) > entry.mcEnd.slice(0, 16)
				)
					found.push(`${chart}|${entry.mcId}|${entry.row.cells.time}`);
		const by = (key: string) => found.filter((item) => item.startsWith(key));
		expect(found).toHaveLength(15);
		expect(by('fxeth|9b6b902a|')).toHaveLength(14);
		expect(by('pbtc|5012cb07|2026-09-28 11:16')).toHaveLength(1);
		expect(by('fxeth|9b6b902a|')[0]?.endsWith('2026-10-17 07:36:00')).toBe(true);
		expect(by('fxeth|9b6b902a|').at(-1)?.endsWith('2026-10-17 09:37:00')).toBe(true);
	});

	it('every row that carries an MC id is owned by the day its MC started, its TpPdL (D45) (all six charts)', () => {
		for (const chart of CHART_IDS) {
			const startDay = new Map<string, string | null>();
			for (const entry of owned(chart))
				if (entry.mcId !== '' && !startDay.has(entry.mcId))
					startDay.set(entry.mcId, dayOfClock(entry.ownerStart));
			for (const entry of owned(chart))
				if (entry.mcId !== '')
					expect(entry.ownerDay, `${chart} ${entry.row.cells.time}`).toBe(
						startDay.get(entry.mcId),
					);
		}
	});

	it('D45 moves 6 MCs (169 rows) to the trading day of their TpPdL, one day before their first row', () => {
		const moved: string[] = [];
		let rows = 0;
		for (const chart of CHART_IDS) {
			owned(chart).forEach((entry) => {
				// before D45 an MC row was owned by the trading day of its first row (`mcStart`)
				const firstRowDay = entry.mcId === '' ? entry.ownerDay : dayOfClock(entry.mcStart);
				if (entry.ownerDay === firstRowDay) return;
				rows += 1;
				const key = `${chart} ${entry.mcId} ${entry.ownerStart} ${firstRowDay} -> ${entry.ownerDay}`;
				if (!moved.includes(key)) moved.push(key);
			});
		}
		expect(moved).toEqual([
			'peth a81b4b32 2026-10-10 16:28:00 2026-10-11 -> 2026-10-10',
			'fxeth ea53f878 2026-10-26 16:56:00 2026-10-27 -> 2026-10-26',
			'fxeth 2cf66c58 2026-10-27 16:47:00 2026-10-28 -> 2026-10-27',
			'aeth e3ba38e2 2026-10-26 16:56:00 2026-10-27 -> 2026-10-26',
			'aeth cadc5cb2 2026-10-27 16:47:00 2026-10-28 -> 2026-10-27',
			'abtc 9d7d8f9a 2026-09-23 16:31:00 2026-09-24 -> 2026-09-23',
		]);
		expect(rows).toBe(169);
	});

	it('UI-2 (rows of 2026-12-11): the span starts at the TpPdL for 740 of 790 MCs (45 have the TpPdL = first row, 5 no TpPdL)', () => {
		const count = { mcs: 0, beforeFirst: 0, equalFirst: 0, afterFirst: 0, none: 0 };
		for (const chart of CHART_IDS) {
			const firstRow = new Map<string, string>();
			const earliestTp = new Map<string, string>();
			for (const entry of owned(chart)) {
				if (entry.mcId === '') continue;
				firstRow.set(entry.mcId, entry.mcStart ?? '');
				const tp = (inputOf(entry.row).tpPdLtime ?? '').replace('T', ' ').slice(0, 19);
				if (tp !== '' && tp < (earliestTp.get(entry.mcId) ?? '9'))
					earliestTp.set(entry.mcId, tp);
			}
			for (const [mcId, first] of firstRow) {
				count.mcs += 1;
				const tp = earliestTp.get(mcId);
				if (tp === undefined) count.none += 1;
				else if (tp < first) count.beforeFirst += 1;
				else if (tp === first) count.equalFirst += 1;
				else count.afterFirst += 1;
			}
		}
		expect(count).toEqual({
			mcs: 790,
			beforeFirst: 740,
			equalFirst: 45,
			afterFirst: 0,
			none: 5,
		});
	});

	it('operator item 8: fxeth 9b6b902a (rows after its MCEND) reads TpPdL -> cMCE, last row after it', () => {
		const [mc] = groupByMc(dayView('fxeth', tables.fxeth, '2026-10-16')).filter(
			(group) => group.mcId === '9b6b902a',
		);
		expect(mc ? mcSpanText(mc) : '').toBe(
			'2026-10-16 08:19 ET -> 2026-10-17 06:55 ET, last row 2026-10-17 09:37 ET',
		);
	});

	it('fxeth 26-27 Oct lists MC 2cf66c58 (image 41): 45 rows, all tail, 43 "noPZ" in the Prezone clock and 2 Postzone; 27-28 Oct no longer lists it', () => {
		const [mc] = groupByMc(dayView('fxeth', tables.fxeth, '2026-10-27')).filter(
			(group) => group.mcId === '2cf66c58',
		);
		expect(mc?.rows).toHaveLength(45);
		expect(mc).toMatchObject({
			start: '2026-10-27 16:47:00',
			firstRow: '2026-10-27 17:12:00',
			tail: 45,
		});
		expect(mc?.rows.filter((entry) => entry.grey)).toHaveLength(43);
		expect(mc ? mcSpanText(mc) : '').toBe('2026-10-27 16:47 ET -> 2026-10-28 01:10 ET');
		expect(
			dayView('fxeth', tables.fxeth, '2026-10-28').some(
				(entry) => entry.groupId === '2cf66c58',
			),
		).toBe(false);
	});

	it('fxeth 15-16 Oct = 98 rows (9b6b902a: 68 rows, 17 of them tail), 16-17 Oct = 6 rows from 11:37 (D41: the 17 carry rows are not listed again)', () => {
		const days = tradingDaysOfSeptOct();
		expect(days).toContain('2026-10-16');
		const first = dayView('fxeth', tables.fxeth, '2026-10-16');
		expect(first).toHaveLength(98);
		const [mc] = groupByMc(first).filter((group) => group.mcId === '9b6b902a');
		expect(mc?.rows).toHaveLength(68);
		expect(mc?.tail).toBe(17);
		expect(mc).toMatchObject({
			// D45: the span starts at the TpPdL 08:19 (same trading day, owner day unchanged); the first row stays firstRow.
			start: '2026-10-16 08:19:00',
			firstRow: '2026-10-16 08:38:00',
			end: '2026-10-17 06:55:00',
			last: '2026-10-17 09:37:00',
		});
		const second = dayView('fxeth', tables.fxeth, '2026-10-17');
		expect(second).toHaveLength(6);
		expect(second.filter((entry) => entry.kind === 'carry')).toHaveLength(0);
		expect(second.filter((entry) => entry.kind === '')).toHaveLength(6);
		expect(second.every((entry) => entry.groupId === '31470553')).toBe(true);
		expect(second[0]?.input.time.slice(0, 16)).toBe('2026-10-17 11:37');
		const both = rangeView('fxeth', tables.fxeth, { from: '2026-10-16', to: '2026-10-17' });
		expect(both).toHaveLength(104);
	});
});
