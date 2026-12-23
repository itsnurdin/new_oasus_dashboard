import { CHARTS, type ChartId } from '@/config/charts';
import { dayNameOf, formatEtDateTime, formatEtTime } from '@/lib/trading-day';
import type { SstRecord } from '@/schemas/sst';
import type { SetStoryChart } from '@/types/sst';

/**
 * TelemetryDesk numbers, computed from the sst charts of the active range. Pure functions: the
 * count is every record of the range, the last status is the latest non-None status (verbatim),
 * and latest activity is one row per pair (council #28).
 */
const NONE_STATUS = 'None';

export interface PairSummary {
	readonly id: ChartId;
	readonly count: number;
	readonly lastStatus: string;
	/** "HH:MM" ET of the latest record, null when the pair has none. */
	readonly lastTime: string | null;
}

export interface ActivityRow {
	readonly id: ChartId;
	readonly status: string;
	readonly storyAction: string;
	/** "peth · 7-8 Sep · 2026-09-08 02:55 ET": chart, trading day, full date and time. */
	readonly context: string;
}

function timeOf(record: SstRecord): number {
	const time = Date.parse(record.timestamp);
	return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

function recordsOf(charts: readonly SetStoryChart[], id: ChartId): SstRecord[] {
	return charts.filter((entry) => entry.chart?.id === id).flatMap((entry) => entry.records);
}

/** Latest record; on equal time the higher id wins. */
function latestOf(records: readonly SstRecord[]): SstRecord | undefined {
	return records.reduce<SstRecord | undefined>(
		(best, record) =>
			!best ||
			timeOf(record) > timeOf(best) ||
			(timeOf(record) === timeOf(best) && record.id > best.id)
				? record
				: best,
		undefined,
	);
}

function isActive(record: SstRecord): boolean {
	return Boolean(record.status) && record.status !== NONE_STATUS;
}

export function summarizePairs(charts: readonly SetStoryChart[]): PairSummary[] {
	return CHARTS.map(({ id }) => {
		const records = recordsOf(charts, id);
		const latest = latestOf(records);
		const lastActive = latestOf(records.filter(isActive));
		return {
			id,
			count: records.length,
			lastStatus: lastActive?.status ?? NONE_STATUS,
			lastTime:
				latest && !Number.isNaN(Date.parse(latest.timestamp))
					? formatEtTime(latest.timestamp)
					: null,
		};
	});
}

/** One row per pair that has a record (its day named in the zone, default Zone 1); an unparseable time keeps its raw text. */
export function latestActivity(
	charts: readonly SetStoryChart[],
	zone?: string | null,
): ActivityRow[] {
	return CHARTS.flatMap(({ id }) => {
		const latest = latestOf(recordsOf(charts, id));
		if (!latest) return [];
		const parsed = !Number.isNaN(Date.parse(latest.timestamp));
		const when = parsed
			? [dayNameOf(latest.timestamp, zone), formatEtDateTime(latest.timestamp)]
					.filter((part) => part !== null)
					.join(' · ')
			: `${latest.timestamp} (unparseable time)`;
		return [
			{
				id,
				status: latest.status ?? NONE_STATUS,
				storyAction: latest.story_action ?? '',
				context: `${id} · ${when}`,
			},
		];
	});
}
