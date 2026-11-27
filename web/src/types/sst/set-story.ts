import type { ChartDef } from '@/config/charts';
import type { TradingDay } from '@/lib/trading-day';
import type { SstRecord } from '@/schemas/sst';

/**
 * Domain view models of the Set Story page. Built by `mappers.ts` from the parsed wire payloads;
 * components only see these shapes. Every sst record survives the mapping (nothing merged or dropped).
 */

/** Request parameters of the day-scoped sst endpoints (FastAPI v1 names). */
export interface SstDayParams {
	readonly day: TradingDay;
	readonly zone: string;
}

/** Optional filters of the flat sst list (GET /sst/). */
export interface SstListParams {
	readonly day?: string;
	readonly zone?: string;
	readonly pair?: string;
}

/** One chart card of the page: one of the six fixed charts, or an unknown pair (shown raw, last). */
export interface SetStoryChart {
	/** Stable key: the chart id, or `pair:<raw pair>` for a pair outside the six. */
	readonly key: string;
	readonly chart: ChartDef | undefined;
	/** Raw `sst.pair` value as stored (e.g. `fx-ethusd`). */
	readonly pair: string;
	/** Records sorted timestamp ASC, id ASC (the API sends DESC). */
	readonly records: readonly SstRecord[];
	/** Latest non-None status of the pair as computed upstream ("None" when there is none). */
	readonly latestStatus: string;
}

export interface TradingDayOption {
	readonly day: TradingDay;
	/** "7-8 Sep" */
	readonly label: string;
}

export interface ZoneOption {
	readonly zone: string;
	readonly count: number;
}

/** Grouped sst of every day of a trading-day range, flattened in day order. */
export interface SstRangeResult {
	readonly charts: readonly SetStoryChart[];
	readonly isPending: boolean;
	readonly isError: boolean;
	/** First failed day's error, null while none failed. */
	readonly error: Error | null;
	/** Retries the failed days only. */
	readonly refetch: () => void;
}
