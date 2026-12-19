import { z } from 'zod';

/** Candle sizes in minutes served by `GET /api/v2/pairs/{chart}/candles` (contract `tf` enum, D23). */
export const CANDLE_TIMEFRAMES = [1, 5, 15, 60, 240] as const;
export type CandleTimeframe = (typeof CANDLE_TIMEFRAMES)[number];

/** ET clock as stored and served (D19): `YYYY-MM-DD HH:MM:SS`. */
const etClock = z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

const candleWireSchema = z.object({
	time: etClock,
	open: z.number(),
	high: z.number(),
	low: z.number(),
	close: z.number(),
	volume: z.number().nullable(),
	/** MT5 spread in points of the bucket's last minute (D29); null for Polygon. Absent from an API before D29. */
	spread: z.number().int().nonnegative().nullable().default(null),
});

/** `CandleSeriesV2` of contracts/openapi.yaml: `{data, meta}`; a gap is a missing bucket, never synthesised. */
export const candleSeriesWireSchema = z.object({
	data: z.array(candleWireSchema),
	meta: z.object({
		chart: z.string(),
		tf: z.union(CANDLE_TIMEFRAMES.map((tf) => z.literal(tf))),
		from: z.string(),
		to: z.string(),
		total: z.number().int().nonnegative(),
		first: etClock.nullable(),
		last: etClock.nullable(),
		/** Present only for a non-default zone (D-h M5). */
		zone: z.string().optional(),
	}),
});

export type CandleSeriesWire = z.infer<typeof candleSeriesWireSchema>;
