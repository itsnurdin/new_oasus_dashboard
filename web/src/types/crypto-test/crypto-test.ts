import type { ChartId } from '@/config/charts';
import type { QuoteTimezone } from '@/routes';
import type { MarketRow } from '@/services/pairs/types';

/** The three timezone variants the upstream serves (`TIMEZONE_UTC_MAP`), in page order. */
export const QUOTE_TIMEZONES = [
	'newyork',
	'mexico',
	'rio',
] as const satisfies readonly QuoteTimezone[];

export interface UnmappedRows {
	readonly key: string;
	readonly rows: readonly MarketRow[];
}

export interface CryptoTest {
	readonly timezone: string;
	readonly count: number;
	readonly fetchedAt: string | null;
	/** Rows per chart in the fixed chart order; a chart missing upstream has []. */
	readonly byChart: Readonly<Record<ChartId, readonly MarketRow[]>>;
	/** Payload keys that map to no chart (shown in a notice, never dropped). */
	readonly unmapped: readonly UnmappedRows[];
}
