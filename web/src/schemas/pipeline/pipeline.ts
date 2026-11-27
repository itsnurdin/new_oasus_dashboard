import { z } from 'zod';
import { resultRowSchema } from '@/schemas/market';

/**
 * `GET /api/v1/pipeline/all?date_from&date_to&limit` (FastAPI `pipeline.py`, CSV source):
 * `{data: {<chart>: row[]}, pairs, columns, date_from, date_to, total}`. Older deployments sent no
 * `columns`; the mapper then derives them from the rows.
 */
export const pipelineAllWireSchema = z.object({
	data: z.record(z.string(), z.array(resultRowSchema)),
	pairs: z.array(z.string()).optional(),
	columns: z.array(z.string()).optional(),
	date_from: z.string().nullable().optional(),
	date_to: z.string().nullable().optional(),
	total: z.number().int().nonnegative().optional(),
});

export type PipelineAllWire = z.infer<typeof pipelineAllWireSchema>;
