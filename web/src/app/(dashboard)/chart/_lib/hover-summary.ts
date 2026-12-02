import type { ChartMarker, MarkerKind } from '@/lib/chart-view/markers';
import { KIND_RANK, stampOf } from './chart-markers';

/**
 * Content of the hover card (stage 1 of the workbench, D28) as pure data: the counts per layer,
 * the cycle event names and the first detections of the bar, each with its layer and verbatim
 * text, then how many more the inspector holds. The card never claims to be complete: `more`
 * names the records it does not list.
 */
export interface HoverLine {
	readonly id: string;
	readonly kind: MarkerKind;
	/** HH:MM ET of the record (a bar of 5 min or more spans several minutes). */
	readonly time: string;
	readonly text: string;
}

export interface HoverSummary {
	readonly total: number;
	readonly counts: Readonly<Record<MarkerKind, number>>;
	/** Distinct cycle event labels, first-seen order. */
	readonly events: readonly string[];
	readonly lines: readonly HoverLine[];
	readonly more: number;
}

export const HOVER_LINE_LIMIT = 4;

export function hoverSummaryOf(
	records: readonly ChartMarker[],
	limit: number = HOVER_LINE_LIMIT,
): HoverSummary {
	const ordered = [...records].sort(
		(a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || (a.ms ?? 0) - (b.ms ?? 0),
	);
	const count = (kind: MarkerKind) => records.filter((record) => record.kind === kind).length;
	const events = [
		...new Set(
			records.filter((record) => record.kind === 'cycle').map((record) => record.text),
		),
	];
	const lines = ordered.slice(0, limit).map((record) => ({
		id: record.id,
		kind: record.kind,
		time: `${stampOf(record.ms)?.slice(11) ?? '--:--'} ET`,
		text: record.text === '' ? '—' : record.text,
	}));
	return {
		total: records.length,
		counts: { sst: count('sst'), cycle: count('cycle'), pipe: count('pipe') },
		events,
		lines,
		more: records.length - lines.length,
	};
}

/** Card width and its margins to the figure edges / gap to the cursor, px. */
export const HOVER_CARD_WIDTH = 248;
const CARD_MARGIN = 8;
const CURSOR_GAP = 18;

/**
 * Left / top of the hover card inside a figure: right of the cursor, flipped to its left near the
 * right edge, clamped inside the figure so it never covers the cursor or leaves the plot.
 */
export function hoverCardBox(
	x: number,
	y: number,
	figure: { readonly width: number; readonly height: number },
	cardHeight: number,
): { left: number; top: number; width: number } {
	const width = Math.min(HOVER_CARD_WIDTH, figure.width - 2 * CARD_MARGIN);
	const right = x + CURSOR_GAP;
	const left = right + width <= figure.width - CARD_MARGIN ? right : x - CURSOR_GAP - width;
	const maxLeft = Math.max(CARD_MARGIN, figure.width - width - CARD_MARGIN);
	const maxTop = Math.max(CARD_MARGIN, figure.height - cardHeight - CARD_MARGIN);
	return {
		left: Math.min(Math.max(left, CARD_MARGIN), maxLeft),
		top: Math.min(Math.max(y - 20, CARD_MARGIN), maxTop),
		width,
	};
}
