import type { SstRecord } from '@/schemas/sst';

/**
 * Set Story display rule (user 2026-12-05, "RT scan belong to 0SP"): System C writes the RT Scan outcome of a
 * `pink normal xPip | nonPersonal-0.SP AQH xPip` entry on the `RT ...` record and the RTQ on the `nP-0SP` record of the
 * same chart and minute. The page shows the RT Scan entry on the 0SP row, right before its RTQ (RT -> RTQ), like the
 * 1SP / P-offPost rows that C already writes that way. Display only: nothing is dropped, the API, the stored glossary and
 * the CSV export keep the raw text. Records of ONE chart in; a new array of the same length and order out.
 */
const RT_SCAN = '{RT Scan}';
const RTQ = / RTQ - /;
const ZERO_SP = /\b0SP\b/;

const hasRtScan = (record: SstRecord): boolean =>
	record.glossary.some((entry) => entry.includes(RT_SCAN));

function minuteOf(record: SstRecord): number | null {
	const ms = Date.parse(record.timestamp);
	return Number.isNaN(ms) ? null : ms - (ms % 60_000);
}

const isRtRow = (record: SstRecord): boolean =>
	(record.story_action ?? '').startsWith('RT ') && hasRtScan(record);

const isZeroSpRtq = (record: SstRecord): boolean =>
	ZERO_SP.test(record.story_action ?? '') &&
	record.glossary.some((entry) => RTQ.test(entry)) &&
	!hasRtScan(record);

/** Index pairs (RT row, 0SP row) of the same minute; each 0SP row is used once. */
function pairsOf(records: readonly SstRecord[]): Map<number, number> {
	const pairs = new Map<number, number>();
	const used = new Set<number>();
	records.forEach((record, index) => {
		const minute = minuteOf(record);
		if (minute === null || !isRtRow(record)) return;
		const target = records.findIndex(
			(other, at) =>
				!used.has(at) && at !== index && minuteOf(other) === minute && isZeroSpRtq(other),
		);
		if (target === -1) return;
		used.add(target);
		pairs.set(index, target);
	});
	return pairs;
}

export function rtScanOnZeroSp(records: readonly SstRecord[]): SstRecord[] {
	const pairs = pairsOf(records);
	if (pairs.size === 0) return [...records];
	const moved = new Map<number, string[]>();
	for (const [from, to] of pairs) {
		moved.set(
			to,
			records[from].glossary.filter((entry) => entry.includes(RT_SCAN)),
		);
	}
	return records.map((record, index) => {
		if (pairs.has(index)) {
			return {
				...record,
				glossary: record.glossary.filter((entry) => !entry.includes(RT_SCAN)),
			};
		}
		const incoming = moved.get(index);
		return incoming ? { ...record, glossary: [...incoming, ...record.glossary] } : record;
	});
}
