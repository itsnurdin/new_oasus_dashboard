import { describe, expect, it } from 'vitest';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { assignMcOwnership, detectionPhaseOf, rowsInRange } from '@/lib/mc-ownership';
import { clockInPrezone, createPrezoneIndex, isGreyRow } from '@/lib/prezone-grey';
import { type TradingDay, tradingDayOf } from '@/lib/trading-day';
import { chartOfSstPair, hasFixtures, pipelineRows, septSstRows } from './oracle-fixtures';

describe('clockInPrezone: 17:00-00:59', () => {
	it.each([
		['2026-09-07 16:59:59', false],
		['2026-09-07 17:00:00', true],
		['2026-09-07 23:59:00', true],
		['2026-09-08 00:00:00', true],
		['2026-09-08 00:59:59', true],
		['2026-09-08 01:00:00', false],
		['2026-09-08T12:00:00+00:00', false],
		['garbage', false],
	])('%s -> %s', (time, expected) => {
		expect(clockInPrezone(time)).toBe(expected);
	});
});

describe('createPrezoneIndex.firstPreDetection', () => {
	const index = createPrezoneIndex([
		{ chart: 'peth', timestamp: '2026-09-07T18:30:00+00:00', detectionZone: 'Prezone' },
		{ chart: 'peth', timestamp: '2026-09-07T19:10:00+00:00', detectionZone: 'Prezone' },
		{ chart: 'peth', timestamp: '2026-09-08T02:55:00+00:00', detectionZone: 'Postzone' },
		{ chart: 'pbtc', timestamp: '2026-09-08T02:55:00+00:00', detectionZone: 'Postzone' },
	]);

	it('is the earliest Prezone detection of the chart on that trading day', () => {
		expect(index.firstPreDetection('2026-09-08', 'peth')).toBe('2026-09-07 18:30');
	});

	it('is null without a Prezone detection (Postzone ones do not count)', () => {
		expect(index.firstPreDetection('2026-09-08', 'pbtc')).toBeNull();
		expect(index.firstPreDetection('2026-09-09', 'peth')).toBeNull();
	});
});

describe('isGreyRow', () => {
	const index = createPrezoneIndex([
		{ chart: 'peth', timestamp: '2026-09-07T18:30:00+00:00', detectionZone: 'Prezone' },
	]);
	// D48: a tail / carry row is a row at or after the 17:00 that ends its MC's owner day (the TpPdL day), so the
	// tests give the owner start (the MC started 7 Sep 15:00 = trading day 6-7 Sep) and not a kind.
	const grey = (time: string, kind: '' | 'tail' | 'carry' = '', chart: ChartId = 'peth') =>
		isGreyRow(index, chart, {
			time,
			day: '2026-09-08',
			phase: kind === '' ? 'before' : 'after',
		});

	it('is grey before the first Prezone detection', () => {
		expect(grey('2026-09-07 17:05:00')).toBe(true);
	});
	it('is not grey at or after the first Prezone detection', () => {
		expect(grey('2026-09-07 18:30:00')).toBe(false);
		expect(grey('2026-09-07 18:31:00')).toBe(false);
		expect(grey('2026-09-08 00:30:00')).toBe(false);
	});
	it('is grey for every Prezone-clock row of a chart with no detection that day', () => {
		expect(grey('2026-09-07 23:00:00', '', 'pbtc')).toBe(true);
	});
	it('is not grey when its own TpPdLtime is already in the Prezone window of the same day', () => {
		const ownDay = (time: string, tpPdLtime: string, chart: ChartId = 'pbtc') =>
			isGreyRow(index, chart, { time, day: '2026-09-08', phase: null, tpPdLtime });
		expect(ownDay('2026-09-07 23:58:00', '2026-09-07 23:37:00')).toBe(false);
		expect(ownDay('2026-09-07 23:58:00', '2026-09-07 13:46:00')).toBe(true);
		expect(ownDay('2026-09-07 23:58:00', '')).toBe(true);
		expect(ownDay('2026-09-07 23:58:00', '2026-09-06 23:37:00')).toBe(true);
	});
	it('is grey for tail and carry rows in the Prezone clock', () => {
		expect(grey('2026-09-07 20:00:00', 'tail')).toBe(true);
		expect(grey('2026-09-07 20:00:00', 'carry')).toBe(true);
	});
	it('a Prezone-clock row of an MC that started in its own trading day is judged by the usual rule (phase before)', () => {
		const own = (time: string, ownerDay: TradingDay) =>
			isGreyRow(index, 'peth', {
				time,
				day: '2026-09-08',
				phase: detectionPhaseOf(time, ownerDay),
			});
		// owner day 7-8 Sep (start 17:30): 18:31 is at / after the first Prezone detection 18:30, so not grey
		expect(own('2026-09-07 18:31:00', '2026-09-08')).toBe(false);
		// the same row of an MC owned by 6-7 Sep (TpPdL 15:00) is a tail row of it: grey in the Prezone clock
		expect(own('2026-09-07 18:31:00', '2026-09-07')).toBe(true);
	});
	it('a row exactly at 17:00 of the owner day is already a tail row, 16:59 is not (Postzone clock, never grey)', () => {
		const at = (time: string) =>
			isGreyRow(index, 'pbtc', {
				time,
				day: '2026-09-07',
				phase: detectionPhaseOf(time, '2026-09-07'),
			});
		expect(at('2026-09-07 17:00:00')).toBe(true);
		expect(at('2026-09-07 16:59:00')).toBe(false);
	});
	it('never greys a Postzone-clock row, whatever the kind or detection', () => {
		expect(grey('2026-09-08 03:00:00', 'tail')).toBe(false);
		expect(grey('2026-09-08 03:00:00', 'carry', 'pbtc')).toBe(false);
		expect(grey('2026-09-08 16:59:00', '', 'pbtc')).toBe(false);
	});
});

describe.skipIf(!hasFixtures)('oracle: Sept 2026 fixtures', () => {
	const sst = septSstRows();
	const index = createPrezoneIndex(
		sst.map((row) => ({
			chart: chartOfSstPair(row.pair),
			timestamp: row.timestamp,
			detectionZone: row.detection_zone,
		})),
	);
	const owned = Object.fromEntries(
		CHART_IDS.map((chart) => [
			chart,
			assignMcOwnership(pipelineRows(chart), (row) => ({
				time: row.time,
				mcId: row.MC_id,
				mr: row.MR,
			})),
		]),
	) as Record<
		ChartId,
		ReturnType<typeof assignMcOwnership<ReturnType<typeof pipelineRows>[number]>>
	>;

	function view(chart: ChartId, day: string) {
		return rowsInRange(owned[chart], { from: day, to: day }).map((entry) => ({
			row: entry.owned.row,
			grey: isGreyRow(index, chart, {
				time: entry.owned.row.time,
				day: entry.kind === '' ? entry.owned.ownerDay : entry.owned.windowDay,
				phase: entry.owned.phase,
				tpPdLtime: entry.owned.row.TpPdLtime,
			}),
		}));
	}
	const isTx = (row: { action: string; EntryType: string; ExitType: string }) =>
		Boolean(row.action || row.EntryType || row.ExitType);

	it('sst Sept total = 889 and 62 of 153 chart-days have no Prezone detection', () => {
		expect(sst).toHaveLength(889);
		const chartDays = new Set(
			sst.map((row) => `${chartOfSstPair(row.pair)}|${tradingDayOf(row.timestamp)}`),
		);
		expect(chartDays.size).toBe(153);
		const without = [...chartDays].filter((key) => {
			const [chart, day] = key.split('|') as [ChartId, string];
			return index.firstPreDetection(day, chart) === null;
		});
		expect(without).toHaveLength(62);
	});

	it.each([
		['2026-09-01', 55, 26],
		['2026-09-02', 45, 0],
		['2026-09-08', 47, 1],
	])('peth %s: %i rows, %i grey', (day, rows, grey) => {
		const result = view('peth', day);
		expect(result).toHaveLength(rows);
		expect(result.filter((entry) => entry.grey)).toHaveLength(grey);
	});

	it.each([
		['2026-09-01', 181, 36],
		['2026-09-02', 195, 0],
		['2026-09-08', 455, 4],
	])('transaction rows of all charts %s: %i rows, %i grey', (day, rows, grey) => {
		const tx = CHART_IDS.flatMap((chart) => view(chart, day)).filter((entry) =>
			isTx(entry.row),
		);
		expect(tx).toHaveLength(rows);
		expect(tx.filter((entry) => entry.grey)).toHaveLength(grey);
	});

	it('a Postzone-clock row is never grey (all charts, all of Sept)', () => {
		let seen = 0;
		for (const chart of CHART_IDS) {
			for (let day = 1; day <= 31; day++) {
				const iso = `2026-09-${String(day).padStart(2, '0')}`;
				for (const entry of view(chart, iso)) {
					if (clockInPrezone(entry.row.time)) continue;
					seen++;
					expect(entry.grey).toBe(false);
				}
			}
		}
		expect(seen).toBeGreaterThan(5000);
	});
});
