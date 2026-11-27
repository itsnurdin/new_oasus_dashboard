/** Page sizes for the shared DataTable and the server-limited endpoints. */
export const DEFAULT_PAGE_SIZE = 20;
export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

/** Upstream caps (FastAPI v1): pair history `limit <= 1000`, pipeline `limit <= 5000`. */
export const PAIR_HISTORY_MAX_LIMIT = 1000;
export const PIPELINE_MAX_LIMIT = 5000;

/** Rows the Single Story page fetches per chart (it pages and filters them on the client). */
export const PAIR_HISTORY_WINDOW = 100;
