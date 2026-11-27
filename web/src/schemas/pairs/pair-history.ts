import { z } from 'zod';
import { resultRowSchema } from '@/schemas/market';

/** `GET /api/v1/pairs/{pair}/history?limit` (FastAPI `pairs.py`): `{pair, data, timestamp, count}`. */
export const pairHistoryWireSchema = z.object({
	pair: z.string(),
	data: z.array(resultRowSchema),
	timestamp: z.string().nullable().optional(),
	count: z.number().int().nonnegative(),
});

export type PairHistoryWire = z.infer<typeof pairHistoryWireSchema>;
