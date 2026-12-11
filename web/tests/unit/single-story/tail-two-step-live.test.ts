import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildPipelineView } from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { CHART_IDS, type ChartId } from '@/config/charts';
import {
	assignMcOwnership,
	dayOfClock,
	detectionPhaseOf,
	ownerDayOfMc,
	tailPlacementOf,
} from '@/lib/mc-ownership';
import { pipelineTag } from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { chartOfSstPair } from '../lib/oracle-fixtures';
import { readSstDump } from '../set-story/owner-day-helpers';
import {
	dayRows,
	inputOf,
	readLiveRows,
	toPipelineRows,
	tradingDaysOfSeptOct,
} from './nomcid-helpers';

/**
 * D48 (F4) over the REAL data (`NOMCID_LIVE_DIR` rows of 2026-12-11 + `OWNER_SST_DUMP` for the Prezone index; skipped
 * without both): the tail rule as two explicit steps changes no label. The counts below were measured at 0636257 (the
 * kind-based rule) over every chart, every trading day of Sept + Oct 2026, single-day views (Single Story `carry: 'hide'`
 * compact tags, TSP Log `carry: 'list'` full tags) and the whole-range view: 64,853 rows, 0 labels changed.
 */
const DIR = process.env.NOMCID_LIVE_DIR ?? '';
const DUMP = process.env.OWNER_SST_DUMP ?? '';
const hasLive =
	DIR !== '' && existsSync(`${DIR}/pbtc_V5_maincrypto.csv`) && DUMP !== '' && existsSync(DUMP);

describe.skipIf(!hasLive)('real data: the tail label comes from the two steps (D48)', () => {
	const days = tradingDaysOfSeptOct();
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
	const index = createPrezoneIndex(
		hasLive
			? readSstDump(DUMP).map((record) => ({
					chart: chartOfSstPair(record.pair),
					timestamp: record.timestamp,
					detectionZone: record.detection_zone,
				}))
			: [],
	);
	const dayView = (chart: ChartId, day: string, carry: 'hide' | 'list') =>
		buildPipelineView(
			chart,
			dayRows(tables[chart], day),
			inputOf,
			index,
			{ from: day, to: day },
			{ carry },
		);
	const count = (tags: readonly string[]) => {
		const counts: Record<string, number> = {};
		for (const tag of tags) counts[tag] = (counts[tag] ?? 0) + 1;
		return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1)));
	};

	it('Single Story (hide, compact): 20,876 rows with the same tag counts as the kind-based rule', () => {
		const tags = CHART_IDS.flatMap((chart) =>
			days.flatMap((day) =>
				dayView(chart, day, 'hide').map((row) =>
					pipelineTag(row.kind, row.grey, row.input.time, { compact: true }),
				),
			),
		);
		expect(tags).toHaveLength(20876);
		expect(count(tags)).toEqual({
			Postzone: 14273,
			Prezone: 4303,
			noPZ: 75,
			'tail · Postzone': 58,
			'tail · noPZ': 2167,
		});
	});

	it('TSP Log (list, full text): 23,101 listings with the same tag counts', () => {
		const tags = CHART_IDS.flatMap((chart) =>
			days.flatMap((day) =>
				dayView(chart, day, 'list').map((row) =>
					pipelineTag(row.kind, row.grey, row.input.time),
				),
			),
		);
		expect(tags).toHaveLength(23101);
		expect(count(tags)).toEqual({
			Postzone: 14273,
			Prezone: 4303,
			'carry · Postzone': 58,
			'carry · not in Prezone yet': 2167,
			'not in Prezone yet': 75,
			'tail · Postzone': 58,
			'tail · not in Prezone yet': 2167,
		});
	});

	it('every listed row is a tail / carry row exactly when its detection is at or after the 17:00 that ends its owner day', () => {
		let checked = 0;
		for (const chart of CHART_IDS) {
			for (const day of days) {
				for (const row of dayView(chart, day, 'list')) {
					const placed = tailPlacementOf(row.input.time, row.ownerStart);
					expect(row.kind !== '', `${chart} ${day} ${row.input.time}`).toBe(
						placed.phase === 'after',
					);
					checked++;
				}
			}
			// the whole range reads the same
			for (const row of buildPipelineView(
				chart,
				tables[chart],
				inputOf,
				index,
				{ from: days[0], to: days[days.length - 1] },
				{ carry: 'list' },
			)) {
				const placed = tailPlacementOf(row.input.time, row.ownerStart);
				expect(row.kind !== '', `${chart} whole ${row.input.time}`).toBe(
					placed.phase === 'after',
				);
				checked++;
			}
		}
		expect(checked).toBe(23101 + 20876);
	});

	it('STEP 1 read from the raw cells: the owner day of every MC is the day of its TpPdLtime (the first row without one)', () => {
		let mcs = 0;
		for (const chart of CHART_IDS) {
			const owned = assignMcOwnership(tables[chart], inputOf);
			const front = (tables[chart][0]?.cells.time ?? '').slice(0, 10);
			const seen = new Set<string>();
			for (const entry of owned) {
				if (entry.mcId === '' || seen.has(entry.mcId)) continue;
				seen.add(entry.mcId);
				const first = entry.mcStart ?? '';
				// the TpPdLtime the page reads: the earliest one on a row dated like the MC's first row
				const tp = owned
					.filter(
						(other) =>
							other.mcId === entry.mcId &&
							(inputOf(other.row).time ?? '').slice(0, 10) === first.slice(0, 10) &&
							(inputOf(other.row).tpPdLtime ?? '') !== '',
					)
					.map((other) => (inputOf(other.row).tpPdLtime ?? '').replace('T', ' '))
					.sort()[0];
				if (tp !== undefined && tp.slice(0, 10) < front) continue; // before the first loaded date: not read
				expect(entry.ownerDay, `${chart} ${entry.mcId}`).toBe(ownerDayOfMc(first, tp));
				mcs++;
			}
		}
		expect(mcs).toBeGreaterThan(780);
	});

	it('fxeth 2cf66c58 (TpPdL 27 Oct 16:47): 45 rows on 26-27 Oct, 43 `tail · noPZ` and 2 `tail · Postzone`, unchanged', () => {
		const rows = dayView('fxeth', '2026-10-27', 'hide').filter(
			(row) => row.groupId === '2cf66c58',
		);
		expect(rows).toHaveLength(45);
		expect(
			count(
				rows.map((row) =>
					pipelineTag(row.kind, row.grey, row.input.time, { compact: true }),
				),
			),
		).toEqual({ 'tail · Postzone': 2, 'tail · noPZ': 43 });
		for (const row of rows) {
			const placed = tailPlacementOf(row.input.time, row.ownerStart);
			expect(placed.ownerDay).toBe('2026-10-27');
			expect(placed.phase).toBe('after');
			expect(detectionPhaseOf(row.input.time, '2026-10-27')).toBe('after');
		}
		expect(dayOfClock(rows[0]?.ownerStart ?? null)).toBe('2026-10-27');
	});
});
