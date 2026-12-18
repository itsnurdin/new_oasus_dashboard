import { type ChartId, isChartId } from '@/config/charts';
import { type StatusClass, statusClassesOf } from '@/lib/status-class';
import { zoneOf } from '@/lib/trading-day';
import type { SstRecord } from '@/schemas/sst';
import type { SetStoryChart } from '@/types/sst';
import type { ShownRecord } from './rt-scan';

/**
 * Toolbar filters of the Set Story page. Filtering is an explicit user view: the toolbar shows how
 * many of the day's records are visible, and an emptied chart says "No rows match" (not "No data").
 */
export interface SetStoryFilters {
	readonly q: string;
	readonly statuses: readonly StatusClass[];
	readonly chart: ChartId | 'all';
	/** Detection-zone pill: `pre` / `post`; absent or null = all zones. */
	readonly zone?: ZoneFilter | null;
	/** "With status" pill: only records whose status is not None. */
	readonly withStatus?: boolean;
	/** The dataset zone on show (`Zone 1` / `Zone 2`); sets the clock boundaries of the detection-zone fallback. Default Zone 1. */
	readonly datasetZone?: string;
}

export type ZoneFilter = 'pre' | 'post';

export const STATUS_CLASSES: readonly StatusClass[] = [
	'tsp',
	'egva',
	'isp',
	'deprio',
	'isoegva',
	'shadowvoid',
	'none',
	'legacy',
];

/**
 * Search haystack: story_action, status, glossary, type, aq_type and action (verbatim text). The D37 copies on an AQH
 * row (`displayCopied`) and its display status are not part of it: search reads the stored text. The entries D38
 * moved off the normal row (`displayMoved`) are part of it again (their stored text), so a search still finds the pair.
 */
function haystackOf(record: ShownRecord): string {
	const copied = new Set(record.displayCopied);
	return [
		record.story_action,
		record.status,
		record.type,
		record.aq_type,
		record.action,
		record.detection_zone,
		...record.glossary.filter((_, at) => !copied.has(at)),
		...(record.displayMoved?.entries ?? []),
	]
		.filter((value): value is string => typeof value === 'string')
		.join('\n')
		.toLocaleLowerCase('en');
}

/**
 * Detection zone of a record: its stored text, else the clock zone of the dataset zone (ET, as-is, default Zone 1);
 * null if unknown, or for a clock inside the dead window of Zone 2 (17:00-22:59).
 */
export function zoneKindOf(record: SstRecord, datasetZone?: string): ZoneFilter | null {
	const stored = (record.detection_zone ?? '').trim().toLocaleLowerCase('en');
	if (stored.startsWith('pre')) return 'pre';
	if (stored.startsWith('post')) return 'post';
	const time = Date.parse(record.timestamp);
	if (Number.isNaN(time)) return null;
	const clockZone = zoneOf(time, datasetZone);
	if (clockZone === null) return null;
	return clockZone === 'PreZone' ? 'pre' : 'post';
}

export function hasStatus(status: string | null | undefined): boolean {
	const text = (status ?? '').trim().toLocaleLowerCase('en');
	return text !== '' && text !== 'none';
}

export function recordMatches(record: ShownRecord, filters: SetStoryFilters): boolean {
	if (filters.zone && zoneKindOf(record, filters.datasetZone) !== filters.zone) return false;
	if (filters.withStatus && !hasStatus(record.status)) return false;
	const needle = filters.q.trim().toLocaleLowerCase('en');
	if (needle !== '' && !haystackOf(record).includes(needle)) return false;
	if (filters.statuses.length === 0) return true;
	return statusClassesOf(record.status).some((statusClass) =>
		filters.statuses.includes(statusClass),
	);
}

export function chartSelected(entry: SetStoryChart, chart: SetStoryFilters['chart']): boolean {
	if (chart === 'all') return true;
	return entry.chart?.id === chart;
}

export interface VisibleChart {
	readonly entry: SetStoryChart;
	/** Records after the search and status filters (all records when no filter is active). */
	readonly records: readonly SstRecord[];
}

/** Charts selected by the chart filter, each with its filtered records (order kept). */
export function applyFilters(
	charts: readonly SetStoryChart[],
	filters: SetStoryFilters,
): VisibleChart[] {
	return charts
		.filter((entry) => chartSelected(entry, filters.chart))
		.map((entry) => ({
			entry,
			records: entry.records.filter((record) => recordMatches(record, filters)),
		}));
}

export function hasActiveRecordFilter(filters: SetStoryFilters): boolean {
	return (
		filters.q.trim() !== '' ||
		filters.statuses.length > 0 ||
		Boolean(filters.zone) ||
		Boolean(filters.withStatus)
	);
}

export function toChartFilter(value: string | null | undefined): ChartId | 'all' {
	return isChartId(value) ? value : 'all';
}
