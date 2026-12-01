/** TanStack Query timing presets (milliseconds). Routes pick a preset; never inline a number. */
export const QUERY_STALE_TIME = 60 * 1000;
export const QUERY_GC_TIME = 10 * 60 * 1000;

/** sst changes only when a guarded SQL migration is applied by hand: long stale time + refetch on focus. */
export const SST_STALE_TIME = 5 * 60 * 1000;

/** Trading-day and zone lists change at most once per load. */
export const SST_LOOKUP_STALE_TIME = 10 * 60 * 1000;

/** Live result tables change every minute: Crypto Test and Single Story poll on their own route only. */
export const LIVE_STALE_TIME = 15 * 1000;
export const LIVE_REFETCH_MS = 30 * 1000;

/** Pipeline CSVs are rebuilt offline; a month query is heavy, so keep it longer. */
export const PIPELINE_STALE_TIME = 10 * 60 * 1000;

/** Candles (`candles_m1`) are loaded month by month by a guarded migration flow (D23): never poll. */
export const CANDLES_STALE_TIME = 10 * 60 * 1000;
