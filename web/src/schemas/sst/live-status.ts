import { z } from 'zod';

/**
 * Wire schema of `GET /api/v2/sst/live-status` (contract `SstLiveStatusV2`, P3, D-43, D54). Keys stay snake_case as on
 * the wire. State, outcome, chart and pair tokens are passed through as stored (the contract says so), so an unknown
 * token still renders verbatim instead of failing the payload (nothing hide). Instants are ISO-8601 ET with offset.
 */
const etInstant = z.string().nullable();

const liveChartWireSchema = z.object({
	chart: z.string().min(1),
	pair: z.string(),
	state: z.string(),
	reason: z.string().nullable(),
	last_bar_et: etInstant,
});

const liveCoverageWireSchema = z.object({
	chart: z.string().min(1),
	state: z.string(),
});

const count = z.number().int().nonnegative();

const liveDayWireSchema = z.object({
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

export const sstLiveStatusWireSchema = z.object({
	data: z.object({
		serving_enabled: z.boolean(),
		days: z.array(liveDayWireSchema).max(3),
	}),
	meta: z.object({
		total: count,
		as_of_et: z.string(),
	}),
});

export type SstLiveStatusWire = z.infer<typeof sstLiveStatusWireSchema>;
export type SstLiveDayWire = z.infer<typeof liveDayWireSchema>;
