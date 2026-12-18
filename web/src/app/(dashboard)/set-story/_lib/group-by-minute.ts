import { type DayZone, formatEtTime, zoneOf } from '@/lib/trading-day';
import type { ShownRecord } from './rt-scan';

/**
 * Groups the records of one chart into one row per clock minute (ET, D19). Every record becomes one sub-row
 * (nothing merged, nothing dropped): `sum(row.records.length) === records.length` always holds.
 * Input order is kept inside a minute, so pass records already sorted timestamp ASC, id ASC.
 * A record whose timestamp cannot be parsed gets its own row keyed by the raw text.
 * `datasetZone` (default Zone 1) sets the PreZone / PostZone boundaries of `MinuteRow.zone`; a Zone 2 minute in the dead
 * window (17:00-22:59) has `zone: null`.
 */
export interface MinuteRow {
	/** `YYYY-MM-DDTHH:MM` clock value as stored (ET, D19), or `raw:<timestamp>` for an unparseable timestamp. */
	readonly key: string;
	/** `HH:MM` ET, or the raw timestamp text. */
	readonly time: string;
	/** `YYYY-MM-DD` calendar date of the minute (ET clock). */
	readonly date: string;
	readonly zone: DayZone | null;
	/** ISO instant of the minute start (for `<time dateTime>`), null when unparseable. */
	readonly instant: string | null;
	readonly records: readonly ShownRecord[];
}

interface MinuteParts {
	key: string;
	time: string;
	date: string;
	zone: DayZone | null;
	instant: string | null;
}

function minutePartsOf(timestamp: string, datasetZone?: string): MinuteParts {
	const time = Date.parse(timestamp);
	if (Number.isNaN(time)) {
		return { key: `raw:${timestamp}`, time: timestamp, date: '', zone: null, instant: null };
	}
	const minute = new Date(time - (time % 60_000));
	const iso = minute.toISOString();
	return {
		key: iso.slice(0, 16),
		time: formatEtTime(minute),
		date: iso.slice(0, 10),
		zone: zoneOf(minute, datasetZone),
		instant: iso,
	};
}

export function groupByMinute(records: readonly ShownRecord[], datasetZone?: string): MinuteRow[] {
	const rows: MinuteRow[] = [];
	const indexByKey = new Map<string, number>();
	for (const record of records) {
		const parts = minutePartsOf(record.timestamp, datasetZone);
		const index = indexByKey.get(parts.key);
		if (index === undefined) {
			indexByKey.set(parts.key, rows.length);
			rows.push({ ...parts, records: [record] });
		} else {
			const row = rows[index];
			rows[index] = { ...row, records: [...row.records, record] };
		}
	}
	return rows;
}

/** Total sub-rows of a grouping (equals the input record count). */
export function countSubRows(rows: readonly MinuteRow[]): number {
	return rows.reduce((total, row) => total + row.records.length, 0);
}
