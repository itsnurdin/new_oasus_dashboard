import type { ChartMarker, MarkerKind } from '@/lib/chart-view/markers';
import { stampOf } from './chart-markers';

/**
 * Tab and search of the marker table (workbench UX, D28). The tab narrows to one layer; the search
 * matches, case-insensitively, the time (YYYY-MM-DD HH:MM ET), the row context, the layer, the
 * event / transaction / story action, status / AQ, MC, MR and TpPdL number / time. Filtering only
 * narrows the view: the table always says "N of M", every record stays reachable by clearing it.
 */
export const MARKER_LAYERS = ['all', 'cycle', 'pipe', 'sst'] as const;
export type MarkerLayer = (typeof MARKER_LAYERS)[number];

export const KIND_LABEL: Readonly<Record<MarkerKind, string>> = {
	sst: 'SST',
	pipe: 'PIPE',
	cycle: 'Cycle',
};

function haystackOf(marker: ChartMarker): string {
	return [
		stampOf(marker.ms) ?? 'unparsed time',
		marker.ref,
		KIND_LABEL[marker.kind],
		marker.text,
		marker.detail ?? '',
		marker.mc ?? '',
		marker.mr ?? '',
		marker.origin?.num ?? '',
		marker.origin?.clock ?? '',
	]
		.join('\n')
		.toLowerCase();
}

export function filterMarkers(
	markers: readonly ChartMarker[],
	layer: MarkerLayer,
	query: string,
): ChartMarker[] {
	const needle = query.trim().toLowerCase();
	return markers.filter(
		(marker) =>
			(layer === 'all' || marker.kind === layer) &&
			(needle === '' || haystackOf(marker).includes(needle)),
	);
}

export type LayerCounts = Readonly<Record<MarkerLayer, number>>;

export function layerCounts(markers: readonly ChartMarker[]): LayerCounts {
	const count = (kind: MarkerKind) => markers.filter((marker) => marker.kind === kind).length;
	return { all: markers.length, cycle: count('cycle'), pipe: count('pipe'), sst: count('sst') };
}
