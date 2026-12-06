import type { SstRecord } from '@/schemas/sst';

/**
 * A record as the page shows it: the stored record, plus `displayAdded` = the indexes of the `glossary` entries that the
 * display rules below added (the stored record has no such entry). The CSV export and the API never see this field.
 */
export type ShownRecord = SstRecord & { readonly displayAdded?: readonly number[] };

/**
 * Set Story display rules for a `RT ... normal xPip` row and the `nP-0SP AQH xPip` row of the same chart and minute.
 *
 * D32 (user 2026-12-05, "RT scan belong to 0SP"): System C writes the RT Scan outcome of a
 * `pink normal xPip | nonPersonal-0.SP AQH xPip` entry on the `RT ...` record and the RTQ on the `nP-0SP` record. The page
 * shows the RT Scan entry on the 0SP row, right before its RTQ (RT -> RTQ).
 *
 * D34 (user 2026-12-07, "RT scan pass ini buat np-0sp ... RT normal pink harusnya yang fail RT scan"): the AQH row shows
 * the real RT Scan verdict of the candidate, and the normal xPip row of that pair (pink, and Blue VA2: AMB-158, a normal
 * xPip never passes the RT Scan) reads `fail RT - {RT Scan}`. That entry is a display addition: it is listed in
 * `displayAdded` so the page can mark it; the stored text is not rewritten.
 *
 * Display only: nothing is dropped, the API, the stored glossary and the CSV export keep the raw text. Records of ONE
 * chart in; a new array of the same length and order out. A row outside a pair is returned as the same object.
 */
const RT_SCAN = '{RT Scan}';
export const FAIL_RT_SCAN = `fail RT - ${RT_SCAN}`;
const RTQ = / RTQ - /;
const ZERO_SP = /\b0SP\b/;
const NORMAL_XPIP = /^RT .+ normal xPip(?! turn eGVA trigger)/;

const hasRtScan = (record: SstRecord): boolean =>
	record.glossary.some((entry) => entry.includes(RT_SCAN));

function minuteOf(record: SstRecord): number | null {
	const ms = Date.parse(record.timestamp);
	return Number.isNaN(ms) ? null : ms - (ms % 60_000);
}

const isNormalRow = (record: SstRecord): boolean => NORMAL_XPIP.test(record.story_action ?? '');

const isZeroSpRtq = (record: SstRecord): boolean =>
	ZERO_SP.test(record.story_action ?? '') && record.glossary.some((entry) => RTQ.test(entry));

/** `moved`: the RT Scan is stored on the normal row (D32). `own`: the 0SP row already stores it (D34, Blue VA2). */
type PairKind = 'moved' | 'own';

/** Index pairs (normal row -> 0SP row) of the same minute where exactly one of the two stores the RT Scan; each 0SP row once. */
function pairsOf(records: readonly SstRecord[]): Map<number, { to: number; kind: PairKind }> {
	const pairs = new Map<number, { to: number; kind: PairKind }>();
	const used = new Set<number>();
	records.forEach((record, index) => {
		const minute = minuteOf(record);
		if (minute === null || !isNormalRow(record)) return;
		const target = records.findIndex(
			(other, at) =>
				!used.has(at) &&
				at !== index &&
				minuteOf(other) === minute &&
				isZeroSpRtq(other) &&
				hasRtScan(other) !== hasRtScan(record),
		);
		if (target === -1) return;
		used.add(target);
		pairs.set(index, { to: target, kind: hasRtScan(record) ? 'moved' : 'own' });
	});
	return pairs;
}

/** The normal row: every RT Scan entry reads `fail RT` (same place), else one `fail RT` entry leads. */
function failedNormalRow(record: SstRecord): ShownRecord {
	if (!hasRtScan(record)) {
		return { ...record, glossary: [FAIL_RT_SCAN, ...record.glossary], displayAdded: [0] };
	}
	const displayAdded: number[] = [];
	const glossary = record.glossary.map((entry, at) => {
		if (!entry.includes(RT_SCAN)) return entry;
		displayAdded.push(at);
		return FAIL_RT_SCAN;
	});
	return { ...record, glossary, displayAdded };
}

export function rtScanOnZeroSp(records: readonly SstRecord[]): ShownRecord[] {
	const pairs = pairsOf(records);
	if (pairs.size === 0) return [...records];
	const incoming = new Map<number, string[]>();
	for (const [from, { to, kind }] of pairs) {
		if (kind === 'moved') {
			incoming.set(
				to,
				records[from].glossary.filter((entry) => entry.includes(RT_SCAN)),
			);
		}
	}
	return records.map((record, index) => {
		if (pairs.has(index)) return failedNormalRow(record);
		const moved = incoming.get(index);
		return moved ? { ...record, glossary: [...moved, ...record.glossary] } : record;
	});
}
