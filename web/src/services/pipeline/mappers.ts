import { CHARTS, type ChartId } from '@/config/charts';
import type { ResultRow } from '@/schemas/market';
import type { PipelineAllWire } from '@/schemas/pipeline';
import type {
	PipelineAll,
	PipelineRange,
	PipelineRow,
	UnmappedPipelineRows,
} from '@/types/pipeline';

/** CSV cell -> text: null -> '', numbers/booleans stringified, strings untouched. */
export function pipelineCellText(value: ResultRow[string] | undefined): string {
	if (value === null || value === undefined) return '';
	return typeof value === 'string' ? value : String(value);
}

export function toPipelineRow(chart: string, row: ResultRow, index: number): PipelineRow {
	const cells = Object.fromEntries(
		Object.entries(row).map(([key, value]) => [key, pipelineCellText(value)]),
	);
	return { id: `${chart}#${index}`, cells };
}

/** Served column order first, then every row key the list lacks, in first-seen order. */
export function pipelineColumns(
	served: readonly string[] | undefined,
	rowSets: readonly (readonly ResultRow[])[],
): string[] {
	const seen = new Set(served ?? []);
	const extra: string[] = [];
	for (const rows of rowSets) {
		for (const row of rows) {
			for (const key of Object.keys(row)) {
				if (seen.has(key)) continue;
				seen.add(key);
				extra.push(key);
			}
		}
	}
	return [...(served ?? []), ...extra];
}

export function toPipelineAll(body: PipelineAllWire, range: PipelineRange): PipelineAll {
	const known = new Set<string>(CHARTS.map((chart) => chart.pipelineKey));
	const byChart = Object.fromEntries(
		CHARTS.map((chart) => [
			chart.id,
			(body.data[chart.pipelineKey] ?? []).map((row, index) =>
				toPipelineRow(chart.id, row, index),
			),
		]),
	) as Record<ChartId, PipelineRow[]>;
	const unmapped: UnmappedPipelineRows[] = Object.entries(body.data)
		.filter(([key]) => !known.has(key))
		.map(([key, rows]) => ({ key, count: rows.length }));
	const total = Object.values(body.data).reduce((sum, rows) => sum + rows.length, 0);
	return {
		range,
		columns: pipelineColumns(body.columns, Object.values(body.data)),
		byChart,
		total,
		capped: CHARTS.filter((chart) => byChart[chart.id].length >= range.limit).map(
			(chart) => chart.id,
		),
		unmapped,
	};
}
