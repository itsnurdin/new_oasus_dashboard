import type { ChartId } from '@/config/charts';

export type MarkerKind = 'sst' | 'pipe';

/**
 * One story record on the chart: an sst record (SST marker above the bar) or a pipeline transaction
 * row (PIPE marker below the bar). `ms` is null when the stored time does not parse: the record is
 * then listed in the marker table only, never dropped. `text` is the token text exactly as stored.
 */
export interface ChartMarker {
	readonly id: string;
	readonly kind: MarkerKind;
	readonly ms: number | null;
	readonly chart: ChartId;
	/** ISO trading day the record belongs to, '' when unknown. */
	readonly tradingDay: string;
	/** `peth · 7-8 Sep · 2026-09-08 02:55 ET`: title, aria-label and data-ref (context on every row). */
	readonly ref: string;
	/** Verbatim story action (sst) or action / entry / exit text (pipe). */
	readonly text: string;
	/** Verbatim status (sst) or AQ text (pipe); '' when none. */
	readonly detail?: string;
	/** Pipeline row of a chart that is not in Prezone yet (neutral marker). */
	readonly grey: boolean;
}
