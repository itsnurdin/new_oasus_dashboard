import { CHARTS, type ChartId } from '@/config/charts';
import { tradingDayOf } from '@/lib/trading-day';
import { FIXTURE_ROOT, hasFixtures, readFixture } from '../set-story/fixtures';

export { FIXTURE_ROOT, hasFixtures };

export interface FixturePipelineRow {
	readonly time: string;
	readonly MC_id: string;
	readonly MR: string;
	readonly action: string;
	readonly EntryType: string;
	readonly ExitType: string;
	readonly TpPdLtime: string;
}

export interface FixtureSstRow {
	readonly id: number;
	readonly timestamp: string;
	readonly pair: string;
	readonly detection_zone: string;
	readonly story_action: string;
	readonly status: string;
	readonly glossary: readonly string[];
}

/** Sept 2026 pipeline rows of one chart (golden fixture, file order). */
export function pipelineRows(chart: ChartId): FixturePipelineRow[] {
	const body = readFixture(`pipeline-pair/${chart}__sept-2026.json`) as {
		data: FixturePipelineRow[];
	};
	return body.data;
}

/** Sept 2026 sst records: trading day 2026-09-01 .. 2026-09-30 (889 incl. 3 rows of 31 Aug 17:00+). */
export function septSstRows(): FixtureSstRow[] {
	const body = readFixture('sst-list/_.json') as { data: FixtureSstRow[] };
	return body.data.filter((row) => {
		const day = tradingDayOf(row.timestamp);
		return day >= '2026-09-01' && day <= '2026-09-30';
	});
}

export function chartOfSstPair(pair: string): ChartId {
	const chart = CHARTS.find((entry) => entry.sstPair === pair);
	if (!chart) throw new Error(`unknown sst pair ${pair}`);
	return chart.id;
}
