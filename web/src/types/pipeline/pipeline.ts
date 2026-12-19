import type { ChartId } from '@/config/charts';

/** One CSV row of a chart; every cell is text exactly as served ('' for empty). */
export interface PipelineRow {
	readonly id: string;
	readonly cells: Readonly<Record<string, string>>;
}

export interface PipelineRange {
	/** Calendar dates "YYYY-MM-DD", compared by the upstream on `time[:10]` (inclusive). */
	readonly from: string;
	readonly to: string;
	readonly limit: number;
	/** Dataset zone (verbatim). Sent and keyed ONLY when it is not the default Zone 1, so Zone 1 stays byte-identical. */
	readonly zone?: string;
}

export interface UnmappedPipelineRows {
	readonly key: string;
	readonly count: number;
}

export interface PipelineAll {
	readonly range: PipelineRange;
	/** Column order as served, plus any extra row key appended (nothing hidden). */
	readonly columns: readonly string[];
	readonly byChart: Readonly<Record<ChartId, readonly PipelineRow[]>>;
	readonly total: number;
	/** Charts whose row count reached the request limit (the CSV may hold more). */
	readonly capped: readonly ChartId[];
	readonly unmapped: readonly UnmappedPipelineRows[];
}

/** One cached pipeline chunk, reduced to what a combiner needs (D44; no function, so a combined result stays stable). */
export interface PipelineChunkPart {
	readonly from: string;
	readonly to: string;
	readonly data: PipelineAll | undefined;
	readonly isPending: boolean;
	readonly isError: boolean;
	readonly error: Error | null;
}
