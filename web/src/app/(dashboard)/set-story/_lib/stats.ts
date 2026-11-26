import { type StatusClass, statusClassesOf } from '@/lib/status-class';
import type { SetStoryChart } from '@/services/sst/types';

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
