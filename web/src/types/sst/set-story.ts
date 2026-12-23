import type { ChartDef } from '@/config/charts';
import type { TradingDay } from '@/lib/trading-day';
import type { SstRecord } from '@/schemas/sst';
import type { PipelineChunkPart } from '@/types/pipeline';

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

/**
 * D44: the mark of a record that is listed on its OWNER day, the trading day its MC started, instead of its clock day.
 * The record keeps its stored text; the page shows a `clock day` pill. `mcStart` is the clock the MC started at (D49: its TpPdL, else its first row).
 */
export interface OwnerMark {
	/** Chart id (or the raw pair of a pair outside the six). */
	readonly chart: string;
	readonly clockDay: TradingDay;
	readonly ownerDay: TradingDay;
	readonly mcId: string;
	/** `YYYY-MM-DD HH:MM:SS`, the stored clock (ET, D19). */
	readonly mcStart: string;
	/** Zone of the page when it is not Zone 1: the day names of the texts. */
	readonly zone?: string;
}

/** A stored sst record, plus the owner mark of D44 when the page lists it on a day other than its clock day. */
export type SstOwnedRecord = SstRecord & { readonly displayOwner?: OwnerMark };

/**
 * D44: records of this chart whose clock window is this day but that are listed on an earlier owner day (one MC, one
 * owner day). The page shows one pointer line per entry: nothing is hidden, the records stay reachable there.
 */
export interface OwnerPointer {
	readonly chartKey: string;
	readonly chartLabel: string;
	readonly clockDay: TradingDay;
	readonly ownerDay: TradingDay;
	readonly mcId: string;
	/** `YYYY-MM-DD HH:MM:SS`, the clock the MC started at (D49: its TpPdL, else its first row). */
	readonly mcStart: string;
	readonly count: number;
	/** Stored clocks (`YYYY-MM-DD HH:MM:SS`) of the first and the last record. */
	readonly first: string;
	readonly last: string;
	readonly recordIds: readonly number[];
	/** Zone of the page when it is not Zone 1: the day names of the texts. */
	readonly zone?: string;
}

/** One chart card of the page: one of the six fixed charts, or an unknown pair (shown raw, last). */
export interface SetStoryChart {
	/** Stable key: the chart id, or `pair:<raw pair>` for a pair outside the six. */
	readonly key: string;
	readonly chart: ChartDef | undefined;
	/** Raw `sst.pair` value as stored (e.g. `fx-ethusd`). */
	readonly pair: string;
	/** Records sorted timestamp ASC, id ASC (the API sends DESC). */
	readonly records: readonly SstOwnedRecord[];
	/** Latest non-None status of the pair as computed upstream ("None" when there is none); D44: from the owner-day records. */
	readonly latestStatus: string;
	/** D44: records of this clock window listed on an earlier owner day (absent = none). */
	readonly pointers?: readonly OwnerPointer[];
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

/** D44: what one requested trading day lists once the owner day replaces the clock day (`lib/sst-owner-days.ts`). */
export interface OwnerDayResult {
	readonly charts: readonly SetStoryChart[];
	/** Records of later clock windows that this day lists. */
	readonly movedIn: number;
	/** Records of this day's clock window that an earlier day lists. */
	readonly movedOut: number;
}

/** One cached sst clock window, reduced to what the owner-day state needs. */
export interface SstQueryPart {
	readonly data: readonly SetStoryChart[] | undefined;
	readonly isPending: boolean;
	readonly isError: boolean;
	readonly error: Error | null;
}

/** Inputs of `resolveOwnerDays` (`services/sst/get-sst-owner-days.ts`). */
export interface OwnerDaysParts {
	/** The requested trading days. */
	readonly days: readonly TradingDay[];
	/** The clock windows read: each requested day and the `OWNER_LOOKAHEAD_DAYS` after it, ascending. */
	readonly clockDays: readonly TradingDay[];
	/** Parallel to `clockDays`. */
	readonly sst: readonly SstQueryPart[];
	readonly chunks: readonly PipelineChunkPart[];
	/** False while the zone is not known (nothing is requested yet). */
	readonly zoneKnown: boolean;
	/** False for a zone without a pipeline stream (an unconfigured zone): no join, every record stays on its clock window. Default true. */
	readonly ownerJoin?: boolean;
	/** Zone of the page (default Zone 1): its day cut. */
	readonly zone?: string | null;
}

/** State of `useSstOwnerDays`. */
export interface SstOwnerDays {
	readonly status: 'pending' | 'error' | 'ready';
	readonly byDay: ReadonlyMap<TradingDay, OwnerDayResult>;
	/** Plain-text note when a fallback to the clock day applies; null otherwise. */
	readonly notice: string | null;
	readonly error: Error | null;
}
