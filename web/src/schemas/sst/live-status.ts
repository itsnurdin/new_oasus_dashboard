import { z } from 'zod';

/**
 * Wire schema of `GET /api/v2/sst/live-status` (contract `SstLiveStatusV2`, P3, D-43, D54). Keys stay snake_case as on
 * the wire. State, outcome, chart and pair tokens are passed through as stored (the contract says so), so an unknown
 * token still renders verbatim instead of failing the payload (nothing hide). Instants are ISO-8601 ET with offset.
 */
const etInstant = z.string().nullable();

const count = z.number().int().nonnegative();

/**
 * D-44: SR levels the worker added by the set's edge pattern. Required (nullable) in the contract; optional here so a
 * payload of an API before v0.1.29 still parses (the mapper reads a missing key as null).
 */
const srAdded = count.nullable().optional();

const liveChartWireSchema = z.object({
	chart: z.string().min(1),
	pair: z.string(),
	state: z.string(),
	reason: z.string().nullable(),
	last_bar_et: etInstant,
	sr_added_below: srAdded,
	sr_added_above: srAdded,
});

const liveCoverageWireSchema = z.object({
	chart: z.string().min(1),
	state: z.string(),
});

/** One live trading day; shared with the live Single Story status (D-48, `schemas/pipeline/live-status.ts`). */
export const liveDayWireSchema = z.object({
	trading_day: z.string(),
	run_status: z.enum(['loading', 'complete']),
	is_final: z.boolean(),
	rows_served: count,
	rows_provisional: count,
	rows_withdrawn: count,
	last_cycle_at_et: etInstant,
	last_closed_minute_et: etInstant,
	coverage_complete: z.boolean().nullable(),
	coverage: z.array(liveCoverageWireSchema),
	data_age_seconds: count.nullable(),
	outcome: z.string().nullable(),
	charts: z.array(liveChartWireSchema),
	alerts: z.array(z.string()),
});

/**
 * Meta of both live-status answers. `zone` (the zone the days belong to) is required in the contract; optional here so a
 * payload of an API before v0.1.49 still parses. That API ignores `?zone=`, so the mapper takes a missing zone as Zone 1.
 */
export const liveStatusMetaWireSchema = z.object({
	total: count,
	as_of_et: z.string(),
	zone: z.string().optional(),
});

export const sstLiveStatusWireSchema = z.object({
	data: z.object({
		serving_enabled: z.boolean(),
		days: z.array(liveDayWireSchema).max(3),
	}),
	meta: liveStatusMetaWireSchema,
});

export type SstLiveStatusWire = z.infer<typeof sstLiveStatusWireSchema>;
export type SstLiveDayWire = z.infer<typeof liveDayWireSchema>;
