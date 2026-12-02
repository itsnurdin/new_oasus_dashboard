import type { ChartMarker } from '@/lib/chart-view/markers';
import { TPPDL } from './cycle-events';
import { cycleFamilyOf, type FamilyTone, familyTone } from './cycle-family';
import { cycleMarkerText } from './price-series';

/**
 * Layout of the two detection lanes under the candles (workbench UX, D28), as pure data:
 * - the Cycle lane: one labelled pill per bar (its events collapsed, `MR1E ×2`, at most three
 *   labels then `+N`), placed greedily in the first of `rows` sub-rows where it does not touch its
 *   left neighbour; a pill that fits nowhere becomes a compact dot (the inspector, the hover card
 *   and the marker table still name every event);
 * - the SST / PIPE lane: per bar the SST and PIPE record counts.
 * `x` is the bar centre in px inside the plot; only bars inside [0, width] are laid out.
 */
export interface LaneBar {
	readonly time: number;
	readonly x: number;
	readonly records: readonly ChartMarker[];
}

export interface CyclePill {
	readonly time: number;
	readonly x: number;
	readonly text: string;
	readonly tone: FamilyTone;
	readonly row: number;
	/** No room for the label: drawn as a dot; the hover card and the inspector name its events. */
	readonly compact: boolean;
	readonly width: number;
	readonly count: number;
}

export interface LaneMetrics {
	/** Sub-rows of the Cycle lane. */
	readonly rows: number;
	/** Width of one monospace glyph of the pill label, px. */
	readonly glyph: number;
	/** Horizontal padding of a pill (both sides), px. */
	readonly padding: number;
	/** Minimum gap between two pills of one row, px. */
	readonly gap: number;
	/** Diameter of a compact dot, px. */
	readonly dot: number;
}

export const LANE_METRICS: LaneMetrics = { rows: 3, glyph: 6.6, padding: 12, gap: 4, dot: 8 };

const TONE_RANK: Readonly<Record<FamilyTone, number>> = { anchor: 0, mr: 1, end: 2 };

/** The strongest tone of a bar's events: an MC end wins over an MR, an MR over the anchor. */
function toneOf(records: readonly ChartMarker[]): FamilyTone {
	return records
		.map((record) => familyTone(cycleFamilyOf(record.text)))
		.reduce<FamilyTone>(
			(best, tone) => (TONE_RANK[tone] > TONE_RANK[best] ? tone : best),
			'anchor',
		);
}

/** Lane label of one event: a TpPdL anchor carries its number (`TpPdL #6`) as in the mockup. */
export function pillLabel(record: ChartMarker): string {
	const num = record.origin?.num ?? '';
	return record.text === TPPDL && num !== '' ? `${TPPDL} #${num}` : record.text;
}

export function pillWidth(text: string, metrics: LaneMetrics = LANE_METRICS): number {
	return Math.ceil(text.length * metrics.glyph + metrics.padding);
}

export function layoutCyclePills(
	bars: readonly LaneBar[],
	width: number,
	metrics: LaneMetrics = LANE_METRICS,
): CyclePill[] {
	const rightEdge = Array.from({ length: metrics.rows }, () => Number.NEGATIVE_INFINITY);
	const pills: CyclePill[] = [];
	const ordered = [...bars]
		.filter((bar) => bar.x >= 0 && bar.x <= width && bar.records.length > 0)
		.sort((a, b) => a.x - b.x);
	for (const bar of ordered) {
		const text = cycleMarkerText(bar.records.map(pillLabel));
		const full = pillWidth(text, metrics);
		const fits = (row: number, size: number) =>
			bar.x - size / 2 >= rightEdge[row] + metrics.gap;
		let row = rightEdge.findIndex((_, index) => fits(index, full));
		let compact = false;
		if (row === -1) {
			compact = true;
			row = rightEdge.findIndex((_, index) => fits(index, metrics.dot));
			if (row === -1) row = rightEdge.indexOf(Math.min(...rightEdge));
		}
		const size = compact ? metrics.dot : full;
		rightEdge[row] = Math.max(rightEdge[row], bar.x + size / 2);
		pills.push({
			time: bar.time,
			x: bar.x,
			text,
			tone: toneOf(bar.records),
			row,
			compact,
			width: size,
			count: bar.records.length,
		});
	}
	return pills;
}

export interface DensityMark {
	readonly time: number;
	readonly x: number;
	readonly sst: number;
	readonly pipe: number;
	/** Every PIPE record of the bar is not in Prezone yet (the grey setting decides the colour). */
	readonly pipeGrey: boolean;
}

/** SST and PIPE counts per bar inside the plot, for the SST / PIPE lane. */
export function layoutDensity(bars: readonly LaneBar[], width: number): DensityMark[] {
	return bars
		.filter((bar) => bar.x >= 0 && bar.x <= width)
		.map((bar) => {
			const pipe = bar.records.filter((record) => record.kind === 'pipe');
			return {
				time: bar.time,
				x: bar.x,
				sst: bar.records.filter((record) => record.kind === 'sst').length,
				pipe: pipe.length,
				pipeGrey: pipe.length > 0 && pipe.every((record) => record.grey),
			};
		})
		.filter((mark) => mark.sst + mark.pipe > 0);
}
