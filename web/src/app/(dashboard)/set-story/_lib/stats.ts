import { type StatusClass, statusClassesOf } from '@/lib/status-class';
import { formatEtTime } from '@/lib/trading-day';
import type { SstRecord } from '@/schemas/sst';
import type { SetStoryChart } from '@/types/sst';
import { hasStatus, zoneKindOf } from './filters';
import { contextRefOf } from './view-model';

/** Figures of the StatStrip for one day + zone (computed from every record, not the filtered view). */
export interface SetStoryStats {
	readonly rows: number;
	/** Charts of the six with at least one record. */
	readonly chartsWithData: number;
	readonly chartsTotal: number;
	/** Records per status class; a record with two classes counts once in each. */
	readonly byClass: Readonly<Record<StatusClass, number>>;
	/** Records of pairs outside the six charts (shown in their own cards). */
	readonly unknownPairRows: number;
}

const ZERO: Record<StatusClass, number> = {
	tsp: 0,
	egva: 0,
	isp: 0,
	deprio: 0,
	isoegva: 0,
	shadowvoid: 0,
	none: 0,
	legacy: 0,
};

export const KNOWN_CHART_COUNT = 6;

export function computeStats(charts: readonly SetStoryChart[]): SetStoryStats {
	const byClass = { ...ZERO };
	let rows = 0;
	let unknownPairRows = 0;
	const withData = new Set<string>();
	for (const entry of charts) {
		rows += entry.records.length;
		if (entry.chart === undefined) unknownPairRows += entry.records.length;
		else if (entry.records.length > 0) withData.add(entry.chart.id);
		for (const record of entry.records) {
			for (const statusClass of statusClassesOf(record.status)) byClass[statusClass] += 1;
		}
	}
	return {
		rows,
		chartsWithData: withData.size,
		chartsTotal: KNOWN_CHART_COUNT,
		byClass,
		unknownPairRows,
	};
}

/** The four KPI tiles of the Set Story page (D22). `shown` is the filtered record count. */
export interface SetStoryKpis {
	readonly total: number;
	readonly shown: number;
	/** Records whose status is not None. */
	readonly active: number;
	readonly pre: number;
	readonly post: number;
	/** Latest record by clock: "HH:MM" ET and chart id (or raw pair); null without records. */
	readonly last: { readonly time: string; readonly chart: string; readonly ref: string } | null;
}

export function computeKpis(
	charts: readonly SetStoryChart[],
	shown: number,
	day: string,
	datasetZone?: string,
): SetStoryKpis {
	let total = 0;
	let active = 0;
	let pre = 0;
	let post = 0;
	let last: { ms: number; chart: string; id: number; record: SstRecord } | null = null;
	for (const entry of charts) {
		const chartLabel = entry.chart?.id ?? entry.pair;
		for (const record of entry.records) {
			total += 1;
			if (hasStatus(record.status)) active += 1;
			const kind = zoneKindOf(record, datasetZone);
			if (kind === 'pre') pre += 1;
			else if (kind === 'post') post += 1;
			const ms = Date.parse(record.timestamp);
			if (!Number.isNaN(ms) && (last === null || ms >= last.ms)) {
				last = { ms, chart: chartLabel, id: record.id, record };
			}
		}
	}
	return {
		total,
		shown,
		active,
		pre,
		post,
		last: last
			? {
					time: formatEtTime(last.ms),
					chart: last.chart,
					ref: contextRefOf(last.chart, day, last.record, datasetZone).text,
				}
			: null,
	};
}
