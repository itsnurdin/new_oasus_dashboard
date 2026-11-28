import type { ChartId } from '@/config/charts';
import type { ChartMarker, MarkerKind } from '@/lib/chart-view/markers';
import { clockMs } from '@/lib/chart-view/time-axis';
import { labelOf, tradingDayOf } from '@/lib/trading-day';
import type { TspRow } from '../../single-story/_lib/tsp-view';

/**
 * Builds the chart markers of one chart from the story data the other pages already load: every sst
 * record becomes an SST marker, every pipeline transaction row (action, EntryType or ExitType) a
 * PIPE marker. One record = one marker; a record whose time does not parse is kept without a time
 * (listed in the marker table, never dropped). Clock values are ET as stored (D19).
 */
export interface SstMarkerSource {
	readonly id: number;
	readonly timestamp: string;
	readonly story_action: string | null;
	readonly status: string | null;
}

function dayAndRef(chart: ChartId, ms: number | null, raw: string) {
	if (ms === null) {
		return { tradingDay: '', ref: `${chart} · ${raw} (unparsed time)` };
	}
	const tradingDay = tradingDayOf(new Date(ms));
	const date = new Date(ms).toISOString();
	const stamp = `${date.slice(0, 10)} ${date.slice(11, 16)}`;
	return { tradingDay, ref: `${chart} · ${labelOf(tradingDay)} · ${stamp} ET` };
}

export function sstMarkersOf(chart: ChartId, records: readonly SstMarkerSource[]): ChartMarker[] {
	return records.map((record) => {
		const ms = clockMs(record.timestamp);
		return {
			id: `sst#${chart}#${record.id}`,
			kind: 'sst',
			ms,
			chart,
			...dayAndRef(chart, ms, record.timestamp),
			text: record.story_action ?? '',
			detail: record.status ?? '',
			grey: false,
		};
	});
}

/** PIPE markers of `chart` from the Single Story rows (transaction rows with MC ownership and grey applied). */
export function pipeMarkersOf(chart: ChartId, rows: readonly TspRow[]): ChartMarker[] {
	return rows
		.filter((row) => row.chart === chart)
		.map((row) => {
			const ms = clockMs(row.clock ?? row.time);
			const text = [row.action, row.entry, row.exit]
				.filter((part) => part !== '')
				.join(' · ');
			return {
				id: `pipe#${row.id}`,
				kind: 'pipe',
				ms,
				chart,
				tradingDay: ms === null ? '' : tradingDayOf(new Date(ms)),
				ref: row.ref,
				text,
				detail: row.source.cells.AQnum ?? '',
				grey: row.grey,
			};
		});
}

export interface MarkerCounts {
	readonly sst: number;
	readonly pipe: number;
	/** Records without a parseable time: in the table, not on the canvas. */
	readonly unplaced: number;
}

export function markerCounts(markers: readonly ChartMarker[]): MarkerCounts {
	const count = (kind: MarkerKind) => markers.filter((marker) => marker.kind === kind).length;
	return {
		sst: count('sst'),
		pipe: count('pipe'),
		unplaced: markers.filter((marker) => marker.ms === null).length,
	};
}

/** "YYYY-MM-DD HH:MM" of a marker time (ET clock as stored), or null when it has none. */
export function stampOf(ms: number | null): string | null {
	if (ms === null) return null;
	const iso = new Date(ms).toISOString();
	return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/** Table order: time ascending, kind and id as tie-break; markers without a time last. */
export function sortMarkers(markers: readonly ChartMarker[]): ChartMarker[] {
	return [...markers].sort((a, b) => {
		if (a.ms !== b.ms) {
			if (a.ms === null) return 1;
			if (b.ms === null) return -1;
			return a.ms - b.ms;
		}
		return a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind === 'sst' ? -1 : 1;
	});
}
