import type { ChartId } from '@/config/charts';

export type MarkerKind = 'sst' | 'pipe' | 'cycle';

/** One named value of a record for the bar tooltip; every value is text exactly as stored. */
export interface MarkerField {
	readonly name: string;
	/** One entry per token (a glossary holds several); '—' when the cell is empty. */
	readonly values: readonly string[];
}

/**
 * One story record on the chart: an sst record (SST marker above the bar), a pipeline transaction
 * row (PIPE marker below the bar) or a cycle event of the pipeline (Cycle marker above the bar:
 * TpPdL, MRnE, MRn+0, MCEND, cMCE). `ms` is null when the stored time does not parse: the record is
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
	/** Verbatim story action (sst), action / entry / exit text (pipe) or the event label (cycle). */
	readonly text: string;
	/** Verbatim status (sst), AQ text (pipe) or MC id + TpPdLnum (cycle); '' when none. */
	readonly detail?: string;
	/** The values the bar tooltip lists for this record, in display order. */
	readonly fields?: readonly MarkerField[];
	/** Pipeline row of a chart that is not in Prezone yet (neutral marker). */
	readonly grey: boolean;
}
