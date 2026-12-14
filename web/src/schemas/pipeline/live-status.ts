import { z } from 'zod';
import { liveDayWireSchema } from '@/schemas/sst';

/**
 * Wire schema of `GET /api/v2/pipeline/live-status` (contract `PipelineLiveStatusV2`, D-48): the live Single Story
 * switch, the api_v1 pipeline release horizon (`horizon_td`, null while serving is off) and the live trading days in
 * the shape of the sst live status (row counts are pipeline rows). Keys stay snake_case as on the wire.
 */
export const pipelineLiveStatusWireSchema = z.object({
	data: z.object({
		serving_enabled: z.boolean(),
		horizon_td: z.string().nullable(),
		days: z.array(liveDayWireSchema).max(3),
	}),
	meta: z.object({
		total: z.number().int().nonnegative(),
		as_of_et: z.string(),
	}),
});

export type PipelineLiveStatusWire = z.infer<typeof pipelineLiveStatusWireSchema>;
