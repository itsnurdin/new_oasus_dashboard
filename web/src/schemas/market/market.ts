import { z } from 'zod';

/**
 * Wire schemas for pair history, crypto-test and pipeline (v1). Result rows have lowercased keys
 * (Postgres folds identifiers) and many nullable text columns; unknown columns pass through so a
 * new column is shown, not dropped.
 */
const cell = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const resultRowSchema = z.record(z.string(), cell);

export const pipelineChartSchema = z.object({
	pair: z.string(),
	data: z.array(resultRowSchema),
	columns: z.array(z.string()),
	date_from: z.string().nullable().optional(),
	date_to: z.string().nullable().optional(),
	count: z.number().int().nonnegative(),
});

export type ResultRow = z.infer<typeof resultRowSchema>;
export type PipelineChart = z.infer<typeof pipelineChartSchema>;
