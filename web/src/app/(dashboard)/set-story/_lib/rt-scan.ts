import type { DataGapMark } from '@/lib/data-gaps';
import type { SstRecord } from '@/schemas/sst';
import type { SstOwnedRecord } from '@/types/sst';

/**
 * A record as the page shows it: the stored record, plus the marks of the display rules below. The CSV export and the
 * API never see these fields.
 * - `displayAdded`: indexes of the shown `glossary` entries that D34 added (the stored record has no such entry).
 * - `displayCopied`: indexes of the shown `glossary` entries that D37 copied from the pink row of the pair (stored on
 *   the pink row only). Search skips them (it reads the stored text).
 * - `displayStatus`: status tokens of the pink row shown as a badge on the AQH row (D37; `status` stays the stored value).
 * - `displayFrom`: the `story_action` of the pink row the D37 copies come from.
 * - `displayMoved`: D38, the normal row only: the stored chain entries that the page shows on the AQH row instead
 *   (`entries`, stored text and order) and the index in the shown `glossary` where the one `moved` marker stands
 *   (`at`, the place of the first moved entry). Search still reads their stored text.
 * - `displayStatusMoved`: D42, the normal row only: its stored status is shown on the AQH row of the pair instead (the
 *   page shows one `moved` pill in the Status column; `status` stays the stored value).
 * - `displayOwner`: D44, set on the records the owner-day listing moved (`lib/sst-owner-days.ts`); the page shows one
 *   `clock day` pill. The stored record is the same.
 * - `displayGap`: D39, set by `buildDayView` (it knows the chart): the row lies inside a documented candle hole, or is
 *   the iSP opening / MC close row of an MC that spans one; the page shows one `data gap` pill. Nothing stored changes.
 */
export type MovedEntries = {
	readonly at: number;
	readonly entries: readonly string[];
};

export type ShownRecord = SstOwnedRecord & {
	readonly displayAdded?: readonly number[];
	readonly displayCopied?: readonly number[];
	readonly displayStatus?: string;
	readonly displayFrom?: string;
	readonly displayMoved?: MovedEntries;
	readonly displayStatusMoved?: true;
	readonly displayGap?: DataGapMark;
};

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
 * D37 (operator 2026-12-08, "chain tokens and status badge on the AQH row"): the AQH row of a pair reads RT -> Gate -> RTQ
 * -> btSP -> atSP -> IQ. The chain entries of the normal row after its RT Scan (` btSP - `, ` atSP - `, ` interrupt - `,
 * ` IQ - `, ` InV - `, stored order) are COPIED onto the AQH row right after its last RTQ entry, and the status tokens
 * of the normal row (`#tSP-N`, `#isoeGVA`, ...) that the AQH row does not store are shown there as a badge. The AQH
 * copies are marked (`displayCopied`, `displayStatus`, `displayFrom`). Stored text, status, search, status filter, CSV,
 * TSP and KPI counts keep reading the stored values.
 *
 * D38 (operator 2026-12-09, "kenapa normal xpip masih ada pass btsp"; amends D37 from COPY to MOVE): the chain entries
 * that D37 copies are no longer listed on the normal row. Its glossary reads its remaining entries (`fail RT`, entries
 * stored before the RT Scan, `{MaxCap +V}`, eGVA, ...) and ONE `moved` marker (`displayMoved`) where the first moved
 * entry stood; the marker carries the stored text. The status stays visible on both rows. Search keeps reading the
 * stored text of the moved entries.
 *
 * D42 (operator 2026-12-10, "kenapa double status #tsp, harusnya milik nP-0SP AQH xPip"; amends D37 / D38): the status
 * of a split pair is stored once, on the normal row. The page shows it on the AQH row only: there the status badge(s)
 * stand in place of the stored `None` (still marked `display`, the stored text stays in its title); the normal row shows
 * one `moved` marker where its status badge stood (`displayStatusMoved`). Only a normal row that HAS an AQH partner and a
 * status moves it. Status filter, status counts, KPIs, CSV and the TSP Log keep reading the stored `status`.
 *
 * Display only: nothing is dropped, the API, the stored glossary and the CSV export keep the raw text. Records of ONE
 * chart in; a new array of the same length and order out. A row outside a pair is returned as the same object.
 */
const RT_SCAN = '{RT Scan}';
export const FAIL_RT_SCAN = `fail RT - ${RT_SCAN}`;
const RTQ = / RTQ - /;
const ZERO_SP = /\b0SP\b/;
/** D37 chain entries of the pink row: btSP / atSP / interrupt / IQ / InV (the action word sits between spaces). */
const CHAIN_ENTRY = /\s(?:btSP|atSP|interrupt|IQ|InV) - /;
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

/** D37 / D38: indexes of the chain entries stored on the normal row after its RT Scan entry (all of them when it has none, Blue VA2). */
function chainIndexesOf(record: SstRecord): number[] {
	const scanAt = record.glossary.findIndex((entry) => entry.includes(RT_SCAN));
	const indexes: number[] = [];
	record.glossary.forEach((entry, at) => {
		if (at > scanAt && CHAIN_ENTRY.test(entry)) indexes.push(at);
	});
	return indexes;
}

const chainEntriesOf = (record: SstRecord): string[] =>
	chainIndexesOf(record).map((at) => record.glossary[at]);

/**
 * The normal row: every RT Scan entry reads `fail RT` (same place), else one `fail RT` entry leads (D34). The chain
 * entries are left out and one marker records them where the first stood (D38).
 */
function failedNormalRow(record: SstRecord): ShownRecord {
	const movedAt = new Set(chainIndexesOf(record));
	const glossary: string[] = [];
	const displayAdded: number[] = [];
	const entries: string[] = [];
	let markerAt = -1;
	if (!hasRtScan(record)) {
		glossary.push(FAIL_RT_SCAN);
		displayAdded.push(0);
	}
	record.glossary.forEach((entry, at) => {
		if (movedAt.has(at)) {
			if (markerAt === -1) markerAt = glossary.length;
			entries.push(entry);
			return;
		}
		if (entry.includes(RT_SCAN)) displayAdded.push(glossary.length);
		glossary.push(entry.includes(RT_SCAN) ? FAIL_RT_SCAN : entry);
	});
	return {
		...record,
		glossary,
		displayAdded,
		...(entries.length > 0 ? { displayMoved: { at: markerAt, entries } } : {}),
	};
}

const statusTokens = (status: string | null): string[] =>
	(status ?? '').split(/\s+/).filter((token) => token !== '' && token.toLowerCase() !== 'none');

/** D37: the status tokens of the normal row that the AQH row does not store itself. */
function statusToShow(normal: SstRecord, zero: SstRecord): string | undefined {
	const own = new Set(statusTokens(zero.status));
	const tokens = statusTokens(normal.status).filter((token) => !own.has(token));
	return tokens.length > 0 ? tokens.join(' ') : undefined;
}

function lastRtqAt(glossary: readonly string[]): number {
	for (let at = glossary.length - 1; at >= 0; at -= 1) if (RTQ.test(glossary[at])) return at;
	return glossary.length - 1;
}

/** The AQH row: the moved RT Scan first (D32), the D37 copies right after its last RTQ entry, then its own rest. */
function zeroSpRow(
	record: SstRecord,
	moved: readonly string[],
	normal: SstRecord | undefined,
): ShownRecord {
	const entries = normal ? chainEntriesOf(normal) : [];
	const displayStatus = normal ? statusToShow(normal, record) : undefined;
	if (moved.length === 0 && entries.length === 0 && displayStatus === undefined) return record;
	const base = [...moved, ...record.glossary];
	if (entries.length === 0 && displayStatus === undefined) return { ...record, glossary: base };
	const at = lastRtqAt(base) + 1;
	const glossary = [...base.slice(0, at), ...entries, ...base.slice(at)];
	return {
		...record,
		glossary,
		...(entries.length > 0 ? { displayCopied: entries.map((_, i) => at + i) } : {}),
		...(displayStatus === undefined ? {} : { displayStatus }),
		displayFrom: normal?.story_action ?? undefined,
	};
}

export function rtScanOnZeroSp(records: readonly SstRecord[]): ShownRecord[] {
	const pairs = pairsOf(records);
	if (pairs.size === 0) return [...records];
	const incoming = new Map<number, { moved: string[]; from: SstRecord }>();
	for (const [from, { to, kind }] of pairs) {
		incoming.set(to, {
			moved:
				kind === 'moved'
					? records[from].glossary.filter((entry) => entry.includes(RT_SCAN))
					: [],
			from: records[from],
		});
	}
	return records.map((record, index) => {
		if (pairs.has(index)) {
			const shown = failedNormalRow(record);
			return statusTokens(record.status).length > 0
				? { ...shown, displayStatusMoved: true }
				: shown;
		}
		const pair = incoming.get(index);
		return pair ? zeroSpRow(record, pair.moved, pair.from) : record;
	});
}
