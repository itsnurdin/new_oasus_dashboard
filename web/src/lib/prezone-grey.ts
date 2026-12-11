import type { ChartId } from '@/config/charts';
import type { DetectionPhase } from '@/lib/mc-ownership';
import { type TradingDay, tradingDayOf } from '@/lib/trading-day';

/**
 * Prezone entry and the "not in Prezone yet" grey rule (ET clock, as-is, D19).
 *
 * grey(row) = clockInPrezone(time) AND (the row is a tail row OR (the row's own TpPdLtime is not a Prezone
 * clock of the same trading day, at or before the row AND (the chart has no Prezone detection that day OR
 * the row is before the first Prezone detection))). A Postzone-clock row is never grey.
 *
 * D48 (F4): a tail row is not read from the listing kind. It follows two steps (`ownerDayOfMc`, `detectionPhaseOf`; the ownership pass hands the result over as `phase`): the owner
 * trading day of the row's MC is the day of its TpPdLtime (STEP 1), and the row is a tail row when its detection time
 * is at or after the 17:00 that ends that day (STEP 2). In the Prezone clock it reads `tail · noPZ`, from 01:00
 * (never grey) `tail · Postzone`.
 *
 * The rule is for PIPELINE rows only. There is deliberately no grey path for sst rows: a Set Story
 * record is itself a detection, so it is never "not in Prezone yet" (council #4, operator decision).
 */
const CLOCK = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/;
const PREZONE_START_HOUR = 17;
const POSTZONE_START_HOUR = 1;

export interface PreDetectionInput {
	readonly chart: ChartId;
	/** sst `timestamp`, e.g. `2026-09-08T02:55:00+00:00`; the clock part is used as-is. */
	readonly timestamp: string;
	readonly detectionZone: string | null | undefined;
}

export interface PrezoneIndex {
	/** Earliest Prezone detection of the chart on the trading day as "YYYY-MM-DD HH:MM", or null. */
	firstPreDetection(day: TradingDay, chart: ChartId): string | null;
}

export interface GreyCandidate {
	/** Clock text of the pipeline row. */
	readonly time: string;
	/** Trading day the row is listed under (owner day for a normal row, window day for a tail / carry row). */
	readonly day: TradingDay | null;
	/** STEP 2 of the tail rule (`McOwnedRow.phase`): `after` = a tail row; the same value that sets the listing kind. */
	readonly phase: DetectionPhase | null;
	/** TpPdLtime of the row (clock text), '' or absent when the row has none. */
	readonly tpPdLtime?: string;
}

/** Row clock normalised to "YYYY-MM-DD HH:MM" (minute precision), or null when unparseable. */
export function minuteOf(time: string): string | null {
	const match = CLOCK.exec(time.trim());
	return match ? `${match[1]} ${match[2]}:${match[3]}` : null;
}

/** True for a clock between 17:00 and 00:59. Unparseable text is not Prezone. */
export function clockInPrezone(time: string): boolean {
	const match = CLOCK.exec(time.trim());
	if (!match) return false;
	const hour = Number(match[2]);
	return hour >= PREZONE_START_HOUR || hour < POSTZONE_START_HOUR;
}

function dayOfMinute(minute: string): TradingDay | null {
	try {
		return tradingDayOf(`${minute.slice(0, 10)}T${minute.slice(11)}:00Z`);
	} catch {
		return null;
	}
}

export function createPrezoneIndex(records: readonly PreDetectionInput[]): PrezoneIndex {
	const first = new Map<string, string>();
	for (const record of records) {
		if ((record.detectionZone ?? '').trim().toLowerCase() !== 'prezone') continue;
		const minute = minuteOf(record.timestamp);
		const day = minute === null ? null : dayOfMinute(minute);
		if (minute === null || day === null) continue;
		const key = `${record.chart}|${day}`;
		const known = first.get(key);
		if (known === undefined || minute < known) first.set(key, minute);
	}
	return {
		firstPreDetection: (day, chart) => first.get(`${chart}|${day}`) ?? null,
	};
}

/** Grey = a pipeline row in the Prezone clock while the chart has not entered Prezone (see header). */
export function isGreyRow(index: PrezoneIndex, chart: ChartId, row: GreyCandidate): boolean {
	if (!clockInPrezone(row.time)) return false;
	if (row.phase === 'after') return true;
	if (row.day === null) return false;
	const first = index.firstPreDetection(row.day, chart);
	const minute = minuteOf(row.time);
	if (tpPdLtimeInPrezone(row)) return false;
	if (first === null) return true;
	return minute !== null && minute < first;
}

/** The row's own TpPdLtime is a Prezone clock of the same trading day and not later than the row. */
function tpPdLtimeInPrezone(row: GreyCandidate): boolean {
	const tp = row.tpPdLtime === undefined ? null : minuteOf(row.tpPdLtime);
	const at = minuteOf(row.time);
	if (tp === null || at === null || tp > at || !clockInPrezone(tp)) return false;
	return dayOfMinute(tp) === row.day;
}
