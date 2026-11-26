import { type ChartId, isChartId } from '@/config/charts';
import { type StatusClass, statusClassesOf } from '@/lib/status-class';
import type { SstRecord } from '@/schemas/sst';
import type { SetStoryChart } from '@/services/sst/types';

/**
 * Toolbar filters of the Set Story page. Filtering is an explicit user view: the toolbar shows how
 * many of the day's records are visible, and an emptied chart says "No rows match" (not "No data").
 */
export interface SetStoryFilters {
	readonly q: string;
	readonly statuses: readonly StatusClass[];
	readonly chart: ChartId | 'all';
}

export const STATUS_CLASSES: readonly StatusClass[] = [
	'tsp',
	'egva',
	'isp',
	'deprio',
	'isoegva',
	'none',
	'legacy',
];

/** Search haystack: story_action, status, glossary, type, aq_type and action (verbatim text). */
function haystackOf(record: SstRecord): string {
	return [
		record.story_action,
		record.status,
		record.type,
		record.aq_type,
		record.action,
		record.detection_zone,
		...record.glossary,
	]
		.filter((value): value is string => typeof value === 'string')
		.join('\n')
		.toLocaleLowerCase('en');
}

export function recordMatches(record: SstRecord, filters: SetStoryFilters): boolean {
	const needle = filters.q.trim().toLocaleLowerCase('en');
	if (needle !== '' && !haystackOf(record).includes(needle)) return false;
	if (filters.statuses.length === 0) return true;
	return statusClassesOf(record.status).some((statusClass) =>
		filters.statuses.includes(statusClass),
	);
}

function chartSelected(entry: SetStoryChart, chart: SetStoryFilters['chart']): boolean {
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
	return filters.q.trim() !== '' || filters.statuses.length > 0;
}

export function toChartFilter(value: string | null | undefined): ChartId | 'all' {
	return isChartId(value) ? value : 'all';
}
