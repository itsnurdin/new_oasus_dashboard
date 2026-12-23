import type { ChartId } from '@/config/charts';
import { type DataGap, mcGapOf } from '@/lib/data-gaps';
import {
	closuresOf,
	type McClosure,
	mcAfterEnd,
	mcAfterEndTitle,
	mcClosureTitle,
	mcEndText,
} from '@/lib/mc-closure';
import {
	assignMcOwnership,
	type DayRange,
	dayOfClock,
	type McOwnedRow,
	normaliseClock,
	type RowKind,
	rowsInRange,
} from '@/lib/mc-ownership';
import { isGreyRow, type PrezoneIndex } from '@/lib/prezone-grey';
import {
	dayCutText,
	formatEtDateTime,
	labelOf,
	nonDefaultZone,
	type TradingDay,
	windowOf,
	ZONE_NOT_CONFIGURED_TEXT,
} from '@/lib/trading-day';
import { rangeLabel } from '@/lib/trading-range';
import { dateSeparatorLabel } from '../../set-story/_lib/view-model';

/**
 * View model of the Single Story pipeline section: the rows of ONE chart in a trading-day range,
 * each with its MC ownership kind (own / tail / carry), the "not in Prezone yet" grey flag and a
 * context ref; then grouped by Magnetic Cycle (MC). Pure, no cap: every row of the range appears in
 * exactly one group. Clock values are ET, as-is (D19).
 *
 * A row whose MC_id is empty is adopted by the MC of its same-minute MCEND row (D35, `lib/mc-adoption.ts`):
 * `groupId` is the MC it is listed with and `adopted` flags it; `mcId` stays the stored value.
 *
 * Every row that carries the MC_id is listed with the day the MC started, also the rows that follow its MCEND row (D40):
 * `mcEnd` stays the first MCEND minute, `mcLast` / `last` is the last row of the MC, `mcLastNonEnd` / `lastNonEnd` the
 * last row that is not an MCEND row (the header note "MCEND <minute>" needs such a row after the first MCEND).
 *
 * A row is listed only in the range that holds its owner day (D41): a row of an MC from an earlier day is NOT listed
 * again as `carry` on the later day, it stays on its owner day. `options.carry = 'list'` brings the old listing back
 * (the Chart page, which plots rows by clock time).
 *
 * An MC without MCEND that a LATER MC of the same chart follows carries `mcClosure` (rule S, D36,
 * `lib/mc-closure.ts`): a display label only. `mcEnd`, `running`, ownership and every count stay as they were.
 *
 * D45: the MC starts at its TpPdL. The owner day is the trading day of the earlier of its first row and its TpPdLtime
 * (`ownerStart`), and the card span reads TpPdL -> cMCE; `firstRow` keeps the first detection row (title text).
 *
 * An MC whose interval [first row, MCEND or last row] overlaps a documented candle hole of the chart carries `mcGaps`
 * (D39, `lib/data-gaps.ts`): a display pill only, same guarantees.
 */
export interface PipelineInput {
	/** Clock text "YYYY-MM-DD HH:MM[:SS]". */
	readonly time: string;
	/** MC_id; '' when the row belongs to no MC. */
	readonly mcId: string;
	readonly mr: string;
	readonly action: string;
	readonly entryType: string;
	readonly exitType: string;
	/** TpPdLtime clock text; '' when none. */
	readonly tpPdLtime?: string;
}

export interface PipelineViewRow<T> {
	readonly row: T;
	readonly input: PipelineInput;
	readonly kind: RowKind;
	/** Prezone-clock row of a chart that has not entered Prezone yet (never a Postzone row). */
	readonly grey: boolean;
	/** MC_id as stored; '' for an id-less row, also when it is adopted. */
	readonly mcId: string;
	/** MC the row is listed with: `mcId`, or the adopted MC for an id-less row; '' = no owner. */
	readonly groupId: string;
	/** MC_id is empty in the data and the row is listed with the MC of its same-minute MCEND row. */
	readonly adopted: boolean;
	readonly mcStart: string | null;
	/** D45: the earlier of the MC's first row and its TpPdLtime (decides the owner day); null without an MC. */
	readonly ownerStart: string | null;
	readonly mcEnd: string | null;
	/** Clock of the last row of the MC (D40: rows of the same MC_id may follow its MCEND row); null without an MC. */
	readonly mcLast: string | null;
	/** Clock of the last row of the MC that is not an MCEND row; null when there is none. */
	readonly mcLastNonEnd: string | null;
	/** Rule S: the MC has no MCEND row but a later MC follows (searched in every row of the chart table given); else null. */
	readonly mcClosure: McClosure | null;
	/** D39: documented candle holes the MC spans (empty for most MCs) and the pill note; display only. */
	readonly mcGaps: readonly DataGap[];
	readonly mcGapNote: string | null;
	/** Trading day the row is listed under (its window day for a `carry` row); null when the clock does not parse. */
	readonly day: TradingDay | null;
	/** The day whose page lists the row when no page lists it as own / tail (`McOwnedRow.fallbackDay`); else null. */
	readonly fallbackDay: TradingDay | null;
	/** `peth · 1-2 Sep · 2026-09-01 15:27 ET`: title, aria-label and data-ref of the row. */
	readonly ref: string;
	/** Position after the stable time sort. */
	readonly index: number;
}

const MINUTE = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/;
const etMinute = (clock: string) => `${clock.slice(0, 16)} ET`;

/** Singular or plural count text: "1 row", "2 rows". The one helper of every row count on the page. */
export function pluralise(count: number, noun: string): string {
	return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export const rowCountText = (count: number): string => pluralise(count, 'row');

interface RefParts {
	readonly chart: ChartId;
	readonly time: string;
	readonly day: TradingDay | null;
	readonly kind: RowKind;
	/** MC the row is listed with. */
	readonly mcId: string;
	readonly adopted: boolean;
	/** The zone of a non-default zone view (Zone 1 refs carry none). */
	readonly zone?: string;
}

function refOf({ chart, time, day, kind, mcId, adopted, zone }: RefParts): string {
	const where = zone === undefined ? '' : ` · ${zone}`;
	const match = MINUTE.exec(time.trim());
	if (!match) return `${chart} · ${time} (unparsed time)${where}`;
	const tag = kind === '' ? '' : ` · ${kind} of MC ${mcId}`;
	const note = adopted ? ` · MC_id empty, listed with MC ${mcId}` : '';
	// A row of an unconfigured zone has no trading day to name.
	const dayText = day === null ? '' : ` · ${labelOf(day, zone)}`;
	return `${chart}${dayText} · ${match[1]} ${match[2]} ET${tag}${note}${where}`;
}

/** Options of `buildPipelineView`. */
export interface PipelineViewOptions {
	/** Adopt id-less rows into the MC of their same-minute MCEND row. Default true (TSP Log passes false). */
	readonly adopt?: boolean;
	/** Compute rule S (closed without MCEND). Default true; false gives `mcClosure` null everywhere. */
	readonly closure?: boolean;
	/** `hide` (default, D41) lists a row only on its owner day; `list` also lists rows of an earlier day's MC as carry. */
	readonly carry?: 'hide' | 'list';
	/**
	 * The zone of the view (default Zone 1): its clock decides the owner day, the day end and the grey rule, and a non-default
	 * zone is named in the row ref.
	 */
	readonly zone?: string | null;
}

/** MC id -> holes + pill note, for the MCs whose [first row, MCEND or last row] overlaps a hole of `chart` (D39). */
function gapsOfMcs<T>(
	chart: ChartId,
	owned: readonly McOwnedRow<T>[],
	timeOf: (row: T) => string,
	zone: string | null | undefined,
) {
	const last = new Map<string, string>();
	for (const entry of owned) {
		const clock = entry.mcId === '' ? null : normaliseClock(timeOf(entry.row));
		if (clock !== null && clock > (last.get(entry.mcId) ?? '')) last.set(entry.mcId, clock);
	}
	const found = new Map<string, NonNullable<ReturnType<typeof mcGapOf>>>();
	for (const entry of owned) {
		if (entry.mcId === '' || found.has(entry.mcId) || entry.mcStart === null) continue;
		// The interval ends where the card header ends: the last row when non-MCEND rows follow the MCEND (D40).
		const until = mcAfterEnd(entry.mcEnd, entry.mcLast, entry.mcLastNonEnd)?.last;
		const gap = mcGapOf(
			chart,
			entry.mcStart,
			until ?? entry.mcEnd ?? last.get(entry.mcId) ?? entry.mcStart,
			zone,
		);
		if (gap) found.set(entry.mcId, gap);
	}
	return found;
}

const NO_GAPS: readonly DataGap[] = [];

/** The rows of `range` for one chart, ownership + grey applied, in time order. */
export function buildPipelineView<T>(
	chart: ChartId,
	rows: readonly T[],
	read: (row: T) => PipelineInput,
	prezone: PrezoneIndex,
	range: DayRange,
	options: PipelineViewOptions = {},
): PipelineViewRow<T>[] {
	const adopt = options.adopt !== false;
	const refZone = nonDefaultZone(options.zone);
	const owned = assignMcOwnership(
		rows,
		(row) => {
			const input = read(row);
			return {
				time: input.time,
				mcId: input.mcId,
				mr: input.mr,
				exitType: adopt ? input.exitType : undefined,
				tpPdLtime: input.tpPdLtime,
			};
		},
		options.zone,
	);
	// Rule S looks at every row of the chart table given, not only at the rows of `range`.
	const closures =
		options.closure === false
			? new Map<string, McClosure>()
			: closuresOf(owned, (row) => read(row).time);
	const mcGaps = gapsOfMcs(chart, owned, (row) => read(row).time, options.zone);
	// A row without a TpPdLtime of its own (an entry, exit or close row) takes the latest TpPdLtime of the
	// same MC above it, so an MC that already entered Prezone does not turn grey again.
	const lastTp = new Map<string, string>();
	const tpOf = new Map<number, string>();
	for (const entry of owned) {
		const input = read(entry.row);
		if (input.tpPdLtime && entry.mcId) lastTp.set(entry.mcId, input.tpPdLtime);
		const known = input.tpPdLtime || (entry.mcId ? lastTp.get(entry.mcId) : undefined);
		if (known) tpOf.set(entry.index, known);
	}
	return rowsInRange(owned, range, { carry: options.carry, zone: options.zone }).map(
		({ owned: entry, kind, day: listedDay }) => {
			const input = read(entry.row);
			return {
				row: entry.row,
				input,
				kind,
				grey: isGreyRow(
					prezone,
					chart,
					{
						time: input.time,
						day: kind === '' ? entry.ownerDay : entry.windowDay,
						phase: entry.phase,
						tpPdLtime: tpOf.get(entry.index),
					},
					options.zone,
				),
				mcId: input.mcId,
				groupId: entry.mcId,
				adopted: entry.adopted,
				mcStart: entry.mcStart,
				ownerStart: entry.ownerStart,
				mcEnd: entry.mcEnd,
				mcLast: entry.mcLast,
				mcLastNonEnd: entry.mcLastNonEnd,
				mcClosure: entry.mcEnd === null ? (closures.get(entry.mcId) ?? null) : null,
				mcGaps: mcGaps.get(entry.mcId)?.gaps ?? NO_GAPS,
				mcGapNote: mcGaps.get(entry.mcId)?.note ?? null,
				day: listedDay,
				fallbackDay: entry.fallbackDay,
				ref: refOf({
					chart,
					time: input.time,
					day: listedDay,
					kind,
					mcId: entry.mcId,
					adopted: entry.adopted,
					zone: refZone,
				}),
				index: entry.index,
			};
		},
	);
}

export interface McGroup<T> {
	/** Stable key: the MC id, or `none` for the group of rows without an MC id. */
	readonly key: string;
	readonly mcId: string;
	/** 1-based position of the MC among the MCs of the range (card title MC-n); 0 for the no-MC-id group. */
	readonly ordinal: number;
	readonly rows: readonly PipelineViewRow<T>[];
	/** D45: the MC start shown in the span, its TpPdL (`ownerStart`); the first row for an MC without TpPdLtime. */
	readonly start: string | null;
	/** Clock of the MC's first (detection) row; equals `start` unless the TpPdL formed earlier. */
	readonly firstRow: string | null;
	/** Clock of the first MCEND row of the MC (the MCEND fact); null while it has none. */
	readonly end: string | null;
	/** Clock of the last row of the MC; later than `end` when rows of the same MC_id follow the MCEND row (D40). */
	readonly last: string | null;
	/** Clock of the last row of the MC that is not an MCEND row (a later second MCEND row is no note); null when none. */
	readonly lastNonEnd: string | null;
	/** No MCEND row yet. */
	readonly running: boolean;
	/** Rule S: no MCEND row, but a later MC follows; null for every other group. */
	readonly closure: McClosure | null;
	/** D39: documented candle holes the MC spans, and the pill note (null when none). */
	readonly gaps: readonly DataGap[];
	readonly gapNote: string | null;
	readonly carry: number;
	readonly tail: number;
	readonly grey: number;
	/** Rows listed here although their MC_id is empty in the data (same-minute adoption). */
	readonly adopted: number;
}

/** One group per MC (first row order); rows without an owner MC form one fallback group. */
export function groupByMc<T>(rows: readonly PipelineViewRow<T>[]): McGroup<T>[] {
	const order: string[] = [];
	const byKey = new Map<string, PipelineViewRow<T>[]>();
	for (const entry of rows) {
		const key = entry.groupId === '' ? 'none' : entry.groupId;
		const bucket = byKey.get(key);
		if (bucket) bucket.push(entry);
		else {
			order.push(key);
			byKey.set(key, [entry]);
		}
	}
	let ordinal = 0;
	return order.map((key) => {
		const members = byKey.get(key) ?? [];
		const mcId = key === 'none' ? '' : key;
		if (mcId !== '') ordinal += 1;
		return {
			key,
			mcId,
			ordinal: mcId === '' ? 0 : ordinal,
			rows: members,
			start: mcId === '' ? null : (members[0]?.ownerStart ?? null),
			firstRow: mcId === '' ? null : (members[0]?.mcStart ?? null),
			end: mcId === '' ? null : (members[0]?.mcEnd ?? null),
			last: mcId === '' ? null : (members[0]?.mcLast ?? null),
			lastNonEnd: mcId === '' ? null : (members[0]?.mcLastNonEnd ?? null),
			running: mcId !== '' && (members[0]?.mcEnd ?? null) === null,
			closure: mcId === '' ? null : (members[0]?.mcClosure ?? null),
			gaps: mcId === '' ? NO_GAPS : (members[0]?.mcGaps ?? NO_GAPS),
			gapNote: mcId === '' ? null : (members[0]?.mcGapNote ?? null),
			carry: members.filter((member) => member.kind === 'carry').length,
			tail: members.filter((member) => member.kind === 'tail').length,
			grey: members.filter((member) => member.grey).length,
			adopted: members.filter((member) => member.adopted).length,
		};
	});
}

const endTextOf = <T>(group: McGroup<T>) =>
	mcEndText(group.end, group.closure, group.last, group.lastNonEnd);

/** Span text of an MC (card header and Trading day result list item): `<TpPdL> ET -> <cMCE> ET` (D45). */
export function mcSpanText<T>(group: McGroup<T>): string {
	if (group.start === null) return 'start unknown';
	return `${group.start.slice(0, 16)} ET -> ${endTextOf(group)}`;
}

/** D45: chart, TpPdL trading day, TpPdL and first detection row of an MC whose TpPdL lies before its first row; else null. */
export function mcStartNote<T>(
	chart: string,
	group: McGroup<T>,
	zone?: string | null,
): string | null {
	if (group.start === null || group.firstRow === null || group.start === group.firstRow)
		return null;
	const day = dayOfClock(group.start, zone);
	const where = day === null ? chart : `${chart} · ${labelOf(day, zone)}`;
	return `${where} · MC ${group.mcId}: TpPdL ${etMinute(group.start)} (TpPdLtime), first row ${etMinute(group.firstRow)} -> ${endTextOf(group)}`;
}

/**
 * Title of the span text of an MC (card header and Trading day result list item, one text): the D45 start note (the
 * first detection row), then the rule S closure sentence, or the D40 sentence naming the day the MC started when rows
 * follow its MCEND row; undefined when none applies.
 */
export function mcSpanTitle<T>(
	chart: string,
	group: McGroup<T>,
	zone?: string | null,
): string | undefined {
	const after = mcAfterEnd(group.end, group.last, group.lastNonEnd);
	const rest = group.closure
		? mcClosureTitle(chart, group.closure, zone)
		: after && group.start !== null
			? mcAfterEndTitle(chart, group.start, after.end, after.last, zone)
			: null;
	const parts = [mcStartNote(chart, group, zone), rest].filter((part) => part !== null);
	return parts.length === 0 ? undefined : parts.join('; ');
}

export type DatedRow<T> =
	| { readonly kind: 'sep'; readonly date: string; readonly label: string }
	| { readonly kind: 'row'; readonly row: PipelineViewRow<T> };

/** D46: the rows of one MC card with a full ET date row before the first row and whenever the calendar date changes. */
export function withDateRows<T>(rows: readonly PipelineViewRow<T>[]): DatedRow<T>[] {
	let current = '';
	return rows.flatMap((row): DatedRow<T>[] => {
		const date = MINUTE.exec(row.input.time.trim())?.[1] ?? '';
		if (date === '' || date === current) return [{ kind: 'row', row }];
		current = date;
		return [
			{ kind: 'sep', date, label: dateSeparatorLabel(date) },
			{ kind: 'row', row },
		];
	});
}

/**
 * Card title: "MC-1", "MC-2" ... in the order the cycles appear in the range (the unique id stays in
 * the MC_id column). Rows without an owner say so instead of showing an empty id (council 24); the
 * row count sits next to the title (`rowCountText`).
 */
export function mcGroupTitle<T>(group: McGroup<T>): string {
	return group.mcId === '' ? 'No MC id' : `MC-${group.ordinal}`;
}

/** The rows of a `carry: 'list'` view split into what the page lists and the carry rows it does not (D41). */
export function splitCarry<T>(listed: readonly PipelineViewRow<T>[]) {
	return {
		shown: listed.filter((entry) => entry.kind !== 'carry'),
		hidden: listed.filter((entry) => entry.kind === 'carry'),
	};
}

/** Rows of ONE MC of the previous day that fall in the clock window of the range and are listed on another day. */
export interface CarryPointer {
	readonly mcId: string;
	readonly count: number;
	/**
	 * Trading day of the page that lists these rows: the day the MC started, or, for an MC that outlives the span its
	 * start day loads, the fallback day (D41 amendment 2, P3).
	 */
	readonly ownerDay: TradingDay;
	/** D45: the MC start (its TpPdL, else its first row); its trading day is the day the MC started (named in the line). */
	readonly start: string;
	readonly first: string;
	readonly last: string;
}

/** One pointer per MC and listing day of the hidden carry rows (time order), see `splitCarry`. */
export function carryPointersOf<T>(
	hidden: readonly PipelineViewRow<T>[],
	zone?: string | null,
): CarryPointer[] {
	const groups = new Map<
		string,
		{ mcId: string; ownerDay: TradingDay; rows: PipelineViewRow<T>[] }
	>();
	for (const entry of hidden) {
		const ownerDay = entry.fallbackDay ?? dayOfClock(entry.ownerStart, zone);
		if (ownerDay === null) continue;
		const key = `${entry.groupId}|${ownerDay}`;
		const group = groups.get(key) ?? { mcId: entry.groupId, ownerDay, rows: [] };
		groups.set(key, { ...group, rows: [...group.rows, entry] });
	}
	return [...groups.values()].flatMap(({ mcId, ownerDay, rows }) => {
		const first = rows[0];
		const last = rows[rows.length - 1];
		const start = first?.ownerStart ?? null;
		const firstClock = first ? normaliseClock(first.input.time) : null;
		const lastClock = last ? normaliseClock(last.input.time) : null;
		if (start === null || firstClock === null || lastClock === null) return [];
		return [{ mcId, count: rows.length, ownerDay, start, first: firstClock, last: lastClock }];
	});
}

/** The line is `lead` + `label`; `day` is the trading day `label` names (the page that lists the rows). */
export function carryPointerParts(pointer: CarryPointer, zone?: string | null) {
	const label = labelOf(pointer.ownerDay, zone);
	const started = labelOf(dayOfClock(pointer.start, zone) ?? pointer.ownerDay, zone);
	return {
		lead: `${rowCountText(pointer.count)} of MC ${pointer.mcId} (started ${started}) fall in this clock window, listed under `,
		label,
		day: pointer.ownerDay,
	};
}

/**
 * Chart + trading day + clock window of a range: `17-18 Oct · clock window 2026-10-16 17:00 ET -> 2026-10-17 17:00 ET`
 * (default Zone 1). A zone without a configured window names none.
 */
export function pointerContextOf(
	range: { readonly start: TradingDay; readonly end: TradingDay },
	zone?: string | null,
) {
	const first = windowOf(range.start, zone);
	const last = windowOf(range.end, zone);
	if (!first || !last) return `${rangeLabel(range, zone)} · ${zone}: ${ZONE_NOT_CONFIGURED_TEXT}`;
	return `${rangeLabel(range, zone)} · clock window ${formatEtDateTime(first.start)} -> ${formatEtDateTime(last.end)}`;
}

/** Title of a pointer line: chart, trading day + clock window (`pointerContextOf`), the MC start and the rows. */
export function carryPointerTitle(
	chart: string,
	context: string,
	pointer: CarryPointer,
	zone?: string | null,
): string {
	const label = labelOf(pointer.ownerDay, zone);
	return `${chart} · ${context} · MC ${pointer.mcId} started ${etMinute(pointer.start)}; rows ${etMinute(pointer.first)} .. ${etMinute(pointer.last)} are listed under ${label} (${pointer.ownerDay})`;
}

export interface TradingDayVerdict {
	/** MCs that cross the day cut of the zone (17:00 ET in Zone 1): they own a tail row in this range (a carry row only with `carry: 'list'`, D41). */
	readonly crossing: number;
	readonly text: string;
}

/**
 * One-line answer of the "Trading day result" card. `carried` = MCs of the previous day whose rows fall in the clock
 * window (`carryPointersOf`): the day then does not "cut cleanly" although it owns no crossing MC.
 */
export function verdictOf<T>(
	chart: ChartId,
	groups: readonly McGroup<T>[],
	carried = 0,
	zone?: string | null,
): TradingDayVerdict {
	const cut = dayCutText(zone);
	const crossing = groups.filter(
		(group) => group.mcId !== '' && (group.carry > 0 || group.tail > 0),
	).length;
	return {
		crossing,
		text:
			crossing > 0
				? `${crossing} MC cross ${cut} in this range`
				: carried > 0
					? `${chart}: no MC of this range crosses ${cut}, ${carried} MC from the day before ${carried === 1 ? 'runs' : 'run'} into its window`
					: `${chart} cuts cleanly at ${cut} in this range`,
	};
}
