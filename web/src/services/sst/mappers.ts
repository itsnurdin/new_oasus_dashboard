import { CHARTS, chartBySstPair, chartOrderOfSstPair } from '@/config/charts';
import type { TradingDay } from '@/lib/trading-day';
import { DEFAULT_ZONE_NAME, isTradingDay, labelOf, nonDefaultZone } from '@/lib/trading-day';
import type {
	SstDates,
	SstGrouped,
	SstLiveDayWire,
	SstLiveStatusWire,
	SstPairGroup,
	SstRecord,
	SstZones,
} from '@/schemas/sst';
import type {
	SetStoryChart,
	SstLiveDay,
	SstLiveStatus,
	TradingDayOption,
	ZoneOption,
} from '@/types/sst';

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

function toOptions(days: readonly string[], zone?: string | null): TradingDayOption[] {
	const unique = [...new Set(days.filter(isTradingDay))].sort((a, b) => b.localeCompare(a));
	return unique.map((day) => ({ day, label: labelOf(day, zone) }));
}

/**
 * Valid trading days, newest first, without duplicates, named in the zone (default Zone 1). D54: the live trading days of `live` are merged in ONLY while
 * serving is enabled (ops review O7), so with serving off the list and its default (latest) day stay the batch ones.
 */
export function toTradingDayOptions(
	body: SstDates,
	live?: SstLiveStatus,
	zone?: string | null,
): TradingDayOption[] {
	return toOptions([...body.dates, ...liveDaysOf(live).map((day) => day.tradingDay)], zone);
}

/** D54: the day options plus the live trading days (serving on only), de-duplicated, newest first. */
export function withLiveTradingDays(
	options: readonly TradingDayOption[],
	live: SstLiveStatus | undefined,
	zone?: string | null,
): TradingDayOption[] {
	const liveDays = liveDaysOf(live);
	if (liveDays.length === 0) return [...options];
	return toOptions(
		[...options.map((option) => option.day), ...liveDays.map((day) => day.tradingDay)],
		zone,
	);
}

/** One live day wire -> domain; shared with the live Single Story status (D-48). */
export function toLiveDay(day: SstLiveDayWire, zone?: string | null): SstLiveDay {
	return {
		tradingDay: day.trading_day,
		zone: nonDefaultZone(zone),
		runStatus: day.run_status,
		isFinal: day.is_final,
		rowsServed: day.rows_served,
		rowsProvisional: day.rows_provisional,
		rowsWithdrawn: day.rows_withdrawn,
		lastCycleAtEt: day.last_cycle_at_et,
		lastClosedMinuteEt: day.last_closed_minute_et,
		coverageComplete: day.coverage_complete,
		coverage: day.coverage.map((entry) => ({ chart: entry.chart, state: entry.state })),
		dataAgeSeconds: day.data_age_seconds,
		outcome: day.outcome,
		charts: day.charts.map((chart) => ({
			chart: chart.chart,
			pair: chart.pair,
			state: chart.state,
			reason: chart.reason,
			lastBarEt: chart.last_bar_et,
			srAddedBelow: chart.sr_added_below ?? null,
			srAddedAbove: chart.sr_added_above ?? null,
		})),
		alerts: [...day.alerts],
	};
}

/**
 * True when a live-status answer is about the zone that was asked for. An API before v0.1.49 ignores `?zone=` and names no
 * zone: its answer is Zone 1. Days of another zone must never show as live days of this one.
 */
export function isLiveAnswerOf(
	meta: { readonly zone?: string | undefined },
	zone: string | null | undefined,
): boolean {
	return (meta.zone ?? DEFAULT_ZONE_NAME) === (nonDefaultZone(zone) ?? DEFAULT_ZONE_NAME);
}

/**
 * Live status wire -> domain. With serving off the days are dropped even if a payload lists one (O7, enforced again); an
 * answer about another zone than `zone` (default Zone 1) counts as not serving.
 */
export function toSstLiveStatus(body: SstLiveStatusWire, zone?: string | null): SstLiveStatus {
	const servingEnabled = body.data.serving_enabled && isLiveAnswerOf(body.meta, zone);
	return {
		servingEnabled,
		days: servingEnabled ? body.data.days.map((day) => toLiveDay(day, zone)) : [],
		asOfEt: body.meta.as_of_et,
	};
}

/** The live days to show: none while the status is unknown (loading, 503 ledger not installed) or serving is off. */
export function liveDaysOf(live: SstLiveStatus | undefined): readonly SstLiveDay[] {
	return live?.servingEnabled ? live.days.filter((day) => isTradingDay(day.tradingDay)) : [];
}

/** The live day of `day` (serving on only), or undefined for a batch-history day. */
export function liveDayOf(
	live: SstLiveStatus | undefined,
	day: TradingDay,
): SstLiveDay | undefined {
	return liveDaysOf(live).find((entry) => entry.tradingDay === day);
}

/** Live trading days that are not final yet: only their queries poll (LIVE_REFETCH_MS). */
export function openLiveDaysOf(live: SstLiveStatus | undefined): ReadonlySet<TradingDay> {
	return new Set(
		liveDaysOf(live)
			.filter((day) => !day.isFinal)
			.map((day) => day.tradingDay),
	);
}

/** Selectable zones: the empty zone `''` is not a tab (D10); its rows still appear in every zone's day. */
export function toZoneOptions(body: SstZones): ZoneOption[] {
	return body.zones
		.filter((entry) => entry.zone.trim() !== '')
		.map((entry) => ({ zone: entry.zone, count: entry.count }))
		.sort((a, b) => a.zone.localeCompare(b.zone, 'en', { numeric: true }));
}

/** Zone 1 stays the default of every page and path (the name comes from `lib/trading-day`, the zone table). */
export const DEFAULT_ZONE: string = DEFAULT_ZONE_NAME;

export function defaultZoneOf(options: readonly ZoneOption[]): string {
	return (
		options.find((option) => option.zone === DEFAULT_ZONE)?.zone ??
		options[0]?.zone ??
		DEFAULT_ZONE
	);
}

/**
 * `params` plus `zone` when the zone is not the default (verbatim); the same object for Zone 1 / none, so a Zone 1 request
 * and its query key stay exactly what they were.
 */
export function withActiveZone<T extends object>(
	params: T,
	zone: string | null | undefined,
): T | (T & { zone: string }) {
	const active = nonDefaultZone(zone);
	return active === undefined ? params : { ...params, zone: active };
}

/** Latest trading day of the list (the page default), or undefined when the table is empty. */
export function latestDayOf(options: readonly TradingDayOption[]): string | undefined {
	return options[0]?.day;
}
