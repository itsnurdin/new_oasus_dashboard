import { z } from 'zod';
import { resultRowSchema } from '@/schemas/market';

/**
 * `GET /api/v1/crypto-test/{tz}` (FastAPI `crypto_test.py`): `{data: {<key>: row[]}, timezone,
 * timestamp, count}`. Keys are history pair names with `_` (e.g. `poly_ethusd`); a key outside
 * the six charts is kept, never dropped.
 */
export const cryptoTestWireSchema = z.object({
	data: z.record(z.string(), z.array(resultRowSchema)),
	timezone: z.string(),
	timestamp: z.string().nullable().optional(),
	count: z.number().int().nonnegative(),
});

export type CryptoTestWire = z.infer<typeof cryptoTestWireSchema>;
