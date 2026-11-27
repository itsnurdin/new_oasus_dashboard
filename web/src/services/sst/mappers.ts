import { CHARTS, chartBySstPair, chartOrderOfSstPair } from '@/config/charts';
import { isTradingDay, labelOf } from '@/lib/trading-day';
import type { SstDates, SstGrouped, SstPairGroup, SstRecord, SstZones } from '@/schemas/sst';
import type { SetStoryChart, TradingDayOption, ZoneOption } from '@/types/sst';

/**
 * Wire -> domain mappers of the sst service. Pure functions (unit-tested against the golden
 * fixtures). Nothing hide: every record of every pair group reaches the view model, including
 * pairs outside the six charts, which are appended after them in their raw form.
 */

const NONE_STATUS = 'None';
const UNKNOWN_PAIR_PREFIX = 'pair:';

function timeOf(record: SstRecord): number {
	const time = Date.parse(record.timestamp);
	return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

/** Timestamp ASC, id ASC (the API answers DESC, DESC). Returns a new array. */
export function sortRecordsAsc(records: readonly SstRecord[]): SstRecord[] {
	return [...records].sort((a, b) => timeOf(a) - timeOf(b) || a.id - b.id);
}

function toChart(group: SstPairGroup): SetStoryChart {
	const chart = chartBySstPair(group.pair);
	return {
		key: chart ? chart.id : `${UNKNOWN_PAIR_PREFIX}${group.pair}`,
		chart,
		pair: group.pair,
		records: sortRecordsAsc(group.records),
		latestStatus: group.status ?? NONE_STATUS,
	};
}

function emptyChart(index: number): SetStoryChart {
	const chart = CHARTS[index];
	return { key: chart.id, chart, pair: chart.sstPair, records: [], latestStatus: NONE_STATUS };
}

/**
 * Six chart cards in the fixed order (an absent chart gets an empty card), then every unknown
 * pair in upstream order. Two groups for the same chart (pair case differs) are kept as two cards.
 */
export function toSetStoryCharts(grouped: SstGrouped): SetStoryChart[] {
	const mapped = grouped.data.map(toChart);
	const known = CHARTS.flatMap((chart, index) => {
		const matches = mapped.filter((entry) => entry.chart?.id === chart.id);
		return matches.length > 0 ? matches : [emptyChart(index)];
	});
	const unknown = mapped
		.filter((entry) => entry.chart === undefined)
		.sort((a, b) => chartOrderOfSstPair(a.pair) - chartOrderOfSstPair(b.pair));
	return uniqueKeys([...known, ...unknown]);
}

/** Gives a duplicate key a suffix so React keys stay unique; the records are untouched. */
function uniqueKeys(entries: SetStoryChart[]): SetStoryChart[] {
	const seen = new Set<string>();
	return entries.map((entry, index) => {
		if (!seen.has(entry.key)) {
			seen.add(entry.key);
			return entry;
		}
		return { ...entry, key: `${entry.key}#${index}` };
	});
}

/** Valid trading days, newest first, without duplicates. */
export function toTradingDayOptions(body: SstDates): TradingDayOption[] {
	const days = [...new Set(body.dates.filter(isTradingDay))].sort((a, b) => b.localeCompare(a));
	return days.map((day) => ({ day, label: labelOf(day) }));
}

/** Selectable zones: the empty zone `''` is not a tab (D10); its rows still appear in every zone's day. */
export function toZoneOptions(body: SstZones): ZoneOption[] {
	return body.zones
		.filter((entry) => entry.zone.trim() !== '')
		.map((entry) => ({ zone: entry.zone, count: entry.count }))
		.sort((a, b) => a.zone.localeCompare(b.zone, 'en', { numeric: true }));
}

export const DEFAULT_ZONE = 'Zone 1';

export function defaultZoneOf(options: readonly ZoneOption[]): string {
	return (
		options.find((option) => option.zone === DEFAULT_ZONE)?.zone ??
		options[0]?.zone ??
		DEFAULT_ZONE
	);
}

/** Latest trading day of the list (the page default), or undefined when the table is empty. */
export function latestDayOf(options: readonly TradingDayOption[]): string | undefined {
	return options[0]?.day;
}
