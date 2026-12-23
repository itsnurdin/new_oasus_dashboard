import type { ChartId } from '@/config/charts';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { clockMs } from '@/lib/chart-view/time-axis';
import type { TradingDay } from '@/lib/trading-day';
import type { PipelineRow } from '@/types/pipeline';
import { dayAndRef, fieldOf, originOf } from './chart-markers';

/**
 * Cycle events of one chart, derived from its pipeline rows (user decision B, 2026-12-01):
 * - `TpPdL` at the TpPdLtime clock, one per distinct (MC_id, TpPdLtime) pair;
 * - `MRnE` at a row whose MR is `MRnEND`; `MRn+0` (the MR text verbatim); `MCEND`;
 * - every AQGTAtype part (split on ' | ') that is exactly `cMCE` or ends with ' cMCE', verbatim
 *   (never `cMCEhit`, never `cMCE-Landing`).
 * Only exact duplicates (same MC_id, label and minute) collapse; every distinct time stays.
 * Clock values are ET as stored (D19).
 */
export interface CycleEvent {
	readonly label: string;
	/** Clock text of the event as stored (the row time, or TpPdLtime for TpPdL). */
	readonly clock: string;
	/** Dedupe key within one MC and label: TpPdLtime in full, else the minute of the row time. */
	readonly key: string;
}

const MR_END = /^MR(\d+)END$/;
const MR_PLUS_ZERO = /^MR\d+\+0$/;
const AQ_PART_SEPARATOR = ' | ';
const CMCE = 'cMCE';
export const TPPDL = 'TpPdL';
const MINUTE_LENGTH = 16;

const minuteOf = (clock: string) => clock.trim().slice(0, MINUTE_LENGTH);

function mrLabel(mr: string): string | null {
	const end = MR_END.exec(mr);
	if (end) return `MR${end[1]}E`;
	if (MR_PLUS_ZERO.test(mr) || mr === 'MCEND') return mr;
	return null;
}

const isCmcePart = (part: string) => part === CMCE || part.endsWith(` ${CMCE}`);

/** The cycle events one pipeline row carries, in a fixed order: TpPdL, MR event, cMCE parts. */
export function cycleEventsOf(cells: Readonly<Record<string, string>>): CycleEvent[] {
	const time = cells.time ?? '';
	const events: CycleEvent[] = [];
	const tpPdLtime = (cells.TpPdLtime ?? '').trim();
	if (tpPdLtime !== '') events.push({ label: TPPDL, clock: tpPdLtime, key: tpPdLtime });
	const mr = mrLabel((cells.MR ?? '').trim());
	if (mr !== null) events.push({ label: mr, clock: time, key: minuteOf(time) });
	for (const part of (cells.AQGTAtype ?? '').split(AQ_PART_SEPARATOR)) {
		if (isCmcePart(part)) events.push({ label: part, clock: time, key: minuteOf(time) });
	}
	return events;
}

/**
 * Cycle markers of `chart` whose trading day in `zone` (default Zone 1) is in `range`. An event without a trading day is
 * kept: an unparsed clock (table only), and every event of a zone without a configured window.
 */
export function cycleMarkersOf(
	chart: ChartId,
	rows: readonly PipelineRow[],
	range: { readonly from: TradingDay; readonly to: TradingDay },
	zone?: string | null,
): ChartMarker[] {
	const byId = new Map<string, ChartMarker>();
	for (const row of rows) {
		const mcId = row.cells.MC_id ?? '';
		const tpPdLnum = row.cells.TpPdLnum ?? '';
		for (const event of cycleEventsOf(row.cells)) {
			const id = `cycle#${chart}#${mcId}#${event.label}#${event.key}`;
			if (byId.has(id)) continue;
			const ms = clockMs(event.clock);
			// A TpPdL anchor belongs to the MC, not to the MR of the row it was read from.
			const mr = event.label === TPPDL ? '' : (row.cells.MR ?? '');
			const context = dayAndRef(chart, ms, event.clock, zone);
			const { tradingDay } = context;
			if (tradingDay !== '' && (tradingDay < range.from || tradingDay > range.to)) continue;
			byId.set(id, {
				id,
				kind: 'cycle',
				ms,
				chart,
				...context,
				text: event.label,
				detail: `MC ${mcId === '' ? '—' : mcId} · TpPdLnum ${tpPdLnum === '' ? '—' : tpPdLnum}`,
				grey: false,
				mc: mcId,
				mr,
				origin: originOf(row.cells),
				fields: [
					fieldOf('event', event.label),
					fieldOf('MC', mcId),
					fieldOf('MR', mr),
					fieldOf('TpPdLnum', tpPdLnum),
					fieldOf('TpPdLtime', row.cells.TpPdLtime),
				],
			});
		}
	}
	return [...byId.values()];
}
