import type { ChartId } from '@/config/charts';
import type { ChartMarker, MarkerField, MarkerKind, MarkerOrigin } from '@/lib/chart-view/markers';
import { clockMs } from '@/lib/chart-view/time-axis';
import { maxCapOf } from '@/lib/max-cap';
import { labelOf, nonDefaultZone, tradingDayOf } from '@/lib/trading-day';
import type { TspRow } from '../../tsp-log/_lib/tsp-view';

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
	readonly glossary?: readonly string[];
	readonly aq_num?: number | null;
	readonly max_cap?: number | null;
	readonly max_cap_cum?: number | null;
}

/** Tooltip placeholder of an empty cell (never 0, never a guess). */
export const EMPTY_VALUE = '—';

/** A tooltip field: the stored text, or the dash when it is empty. */
export function fieldOf(name: string, value: string | null | undefined): MarkerField {
	return {
		name,
		values: [value === null || value === undefined || value === '' ? EMPTY_VALUE : value],
	};
}

function sstFields(record: SstMarkerSource): MarkerField[] {
	const glossary = record.glossary ?? [];
	const cap = maxCapOf({
		max_cap: record.max_cap ?? null,
		max_cap_cum: record.max_cap_cum ?? null,
		glossary: [...glossary],
		story_action: record.story_action,
	});
	const fields = [
		fieldOf('story_action', record.story_action),
		fieldOf('status', record.status),
		glossary.length > 0 ? { name: 'glossary', values: glossary } : fieldOf('glossary', null),
		fieldOf(
			'AQ #',
			record.aq_num === null || record.aq_num === undefined ? null : String(record.aq_num),
		),
	];
	if (cap === null) return fields;
	const sum = cap.cumulative === null ? '' : ` · Σ ${cap.cumulative} / ${cap.goal}p`;
	return [...fields, fieldOf('Max CAP', `${cap.value ?? EMPTY_VALUE}${sum}`)];
}

/** `ref` with ` · <zone>` appended for a zone other than Zone 1 (once); Zone 1 refs stay as they were. */
export function refInZone(ref: string, zone?: string | null): string {
	const named = nonDefaultZone(zone);
	return named === undefined || ref.endsWith(` · ${named}`) ? ref : `${ref} · ${named}`;
}

export function dayAndRef(chart: ChartId, ms: number | null, raw: string, zone?: string | null) {
	if (ms === null) {
		return { tradingDay: '', ref: refInZone(`${chart} · ${raw} (unparsed time)`, zone) };
	}
	// An unconfigured zone has no trading day: the ref then names the minute only.
	const tradingDay = tradingDayOf(new Date(ms), zone) ?? '';
	const date = new Date(ms).toISOString();
	const stamp = `${date.slice(0, 10)} ${date.slice(11, 16)}`;
	const day = tradingDay === '' ? '' : ` · ${labelOf(tradingDay, zone)}`;
	return { tradingDay, ref: refInZone(`${chart}${day} · ${stamp} ET`, zone) };
}

export function sstMarkersOf(
	chart: ChartId,
	records: readonly SstMarkerSource[],
	zone?: string | null,
): ChartMarker[] {
	return records.map((record) => {
		const ms = clockMs(record.timestamp);
		return {
			id: `sst#${chart}#${record.id}`,
			kind: 'sst',
			ms,
			chart,
			...dayAndRef(chart, ms, record.timestamp, zone),
			text: record.story_action ?? '',
			detail: record.status ?? '',
			grey: false,
			fields: sstFields(record),
		};
	});
}

/** Pipeline columns the bar inspector lists for a PIPE record, after the transaction text. */
const PIPE_COLUMNS = [
	'MC_id',
	'MR',
	'TpPdLnum',
	'TpPdLtime',
	'AQGTAtype',
	'DomainName',
	'AQnum',
] as const;

/** Field label of a pipeline column in the inspector (`MC_id` reads as MC). */
const PIPE_LABEL: Readonly<Partial<Record<(typeof PIPE_COLUMNS)[number], string>>> = {
	MC_id: 'MC',
};

/** The TpPdL origin of a pipeline row: its TpPdLtime clock (ET as stored) and TpPdLnum; null when TpPdLtime is empty. */
export function originOf(cells: Readonly<Record<string, string>>): MarkerOrigin | null {
	const clock = (cells.TpPdLtime ?? '').trim();
	if (clock === '') return null;
	return { clock, ms: clockMs(clock), num: (cells.TpPdLnum ?? '').trim() };
}

/** PIPE markers of `chart` from the TSP Log rows (transaction rows with MC ownership and grey applied). */
export function pipeMarkersOf(
	chart: ChartId,
	rows: readonly TspRow[],
	zone?: string | null,
): ChartMarker[] {
	return rows
		.filter((row) => row.chart === chart)
		.map((row) => {
			const ms = clockMs(row.clock ?? row.time);
			const text = [row.action, row.entry, row.exit]
				.filter((part) => part !== '')
				.join(' · ');
			const cells = row.source.cells;
			return {
				id: `pipe#${row.id}`,
				kind: 'pipe',
				ms,
				chart,
				tradingDay: ms === null ? '' : (tradingDayOf(new Date(ms), zone) ?? ''),
				ref: refInZone(row.ref, zone),
				text,
				detail: cells.AQnum ?? '',
				grey: row.grey,
				mc: cells.MC_id ?? '',
				mr: cells.MR ?? '',
				origin: originOf(cells),
				fields: [
					fieldOf('transaction', text),
					...PIPE_COLUMNS.map((column) =>
						fieldOf(PIPE_LABEL[column] ?? column, cells[column]),
					),
				],
			};
		});
}

export interface MarkerCounts {
	readonly sst: number;
	readonly pipe: number;
	readonly cycle: number;
	/** Records without a parseable time: in the table, not on the canvas. */
	readonly unplaced: number;
}

export function markerCounts(markers: readonly ChartMarker[]): MarkerCounts {
	const count = (kind: MarkerKind) => markers.filter((marker) => marker.kind === kind).length;
	return {
		sst: count('sst'),
		pipe: count('pipe'),
		cycle: count('cycle'),
		unplaced: markers.filter((marker) => marker.ms === null).length,
	};
}

/** "YYYY-MM-DD HH:MM" of a marker time (ET clock as stored), or null when it has none. */
export function stampOf(ms: number | null): string | null {
	if (ms === null) return null;
	const iso = new Date(ms).toISOString();
	return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/** Tie-break of one time: SST, then Cycle, then PIPE (the stacking order on the canvas too). */
export const KIND_RANK: Readonly<Record<MarkerKind, number>> = { sst: 0, cycle: 1, pipe: 2 };

/** Table order: time ascending, kind (sst < cycle < pipe) and id as tie-break; markers without a time last. */
export function sortMarkers(markers: readonly ChartMarker[]): ChartMarker[] {
	return [...markers].sort((a, b) => {
		if (a.ms !== b.ms) {
			if (a.ms === null) return 1;
			if (b.ms === null) return -1;
			return a.ms - b.ms;
		}
		return a.kind === b.kind ? a.id.localeCompare(b.id) : KIND_RANK[a.kind] - KIND_RANK[b.kind];
	});
}
