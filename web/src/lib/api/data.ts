/**
 * Envelope types. v1 (FastAPI-compatible) keeps the legacy 200 shapes (`success`, `count`,
 * `pairs_count`, ...), declared per payload in `src/schemas`. v2 endpoints (Go api only) use the
 * reference `{ data, meta }` envelope below.
 */
export interface CursorMeta {
	limit: number;
	nextCursor?: string | null;
	total?: number | null;
}

export interface ListMeta {
	total: number;
	page: number;
	limit: number;
}

export interface ApiData<T> {
	data: T;
	meta?: ListMeta | CursorMeta;
}

export interface ApiPagedData<T> {
	data: T[];
	meta?: ListMeta;
}

/** Shared fields of every FastAPI v1 success envelope. */
export interface LegacyEnvelope {
	success: true;
}
