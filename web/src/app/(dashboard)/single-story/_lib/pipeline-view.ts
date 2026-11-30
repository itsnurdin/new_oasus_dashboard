import type { ChartId } from '@/config/charts';
import { assignMcOwnership, type DayRange, type RowKind, rowsInRange } from '@/lib/mc-ownership';
import { isGreyRow, type PrezoneIndex } from '@/lib/prezone-grey';
import { labelOf, type TradingDay } from '@/lib/trading-day';

/**
 * View model of the Single Story pipeline section: the rows of ONE chart in a trading-day range,
 * each with its MC ownership kind (own / tail / carry), the "not in Prezone yet" grey flag and a
 * context ref; then grouped by Magnetic Cycle (MC). Pure, no cap: every row of the range appears in
 * exactly one group. Clock values are ET, as-is (D19).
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
	readonly mcId: string;
	readonly mcStart: string | null;
	readonly mcEnd: string | null;
	/** `peth · 1-2 Sep · 2026-09-01 15:27 ET`: title, aria-label and data-ref of the row. */
	readonly ref: string;
	/** Position after the stable time sort. */
	readonly index: number;
}

const MINUTE = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/;

function refOf(
	chart: ChartId,
	time: string,
	day: TradingDay | null,
	kind: RowKind,
	mcId: string,
): string {
	const match = MINUTE.exec(time.trim());
	if (!match || day === null) return `${chart} · ${time} (unparsed time)`;
	const tag = kind === '' ? '' : ` · ${kind} of MC ${mcId}`;
	return `${chart} · ${labelOf(day)} · ${match[1]} ${match[2]} ET${tag}`;
}

/** The rows of `range` for one chart, ownership + grey applied, in time order. */
export function buildPipelineView<T>(
	chart: ChartId,
	rows: readonly T[],
	read: (row: T) => PipelineInput,
	prezone: PrezoneIndex,
	range: DayRange,
): PipelineViewRow<T>[] {
	const owned = assignMcOwnership(rows, (row) => {
		const input = read(row);
		return { time: input.time, mcId: input.mcId, mr: input.mr };
	});
	// A row without a TpPdLtime of its own (an entry, exit or close row) takes the latest TpPdLtime of the
	// same MC above it, so an MC that already entered Prezone does not turn grey again.
	const lastTp = new Map<string, string>();
	const tpOf = new Map<number, string>();
	for (const entry of owned) {
		const input = read(entry.row);
		if (input.tpPdLtime) lastTp.set(input.mcId, input.tpPdLtime);
		const known = input.tpPdLtime || (input.mcId ? lastTp.get(input.mcId) : undefined);
		if (known) tpOf.set(entry.index, known);
	}
	return rowsInRange(owned, range).map(({ owned: entry, kind }) => {
		const input = read(entry.row);
		const listedDay = kind === 'carry' ? entry.windowDay : entry.ownerDay;
		return {
			row: entry.row,
			input,
			kind,
			grey: isGreyRow(prezone, chart, {
				time: input.time,
				day: kind === '' ? entry.ownerDay : entry.windowDay,
				kind,
				tpPdLtime: tpOf.get(entry.index),
			}),
			mcId: input.mcId,
			mcStart: entry.mcStart,
			mcEnd: entry.mcEnd,
			ref: refOf(chart, input.time, listedDay, kind, input.mcId),
			index: entry.index,
		};
	});
}

export interface McGroup<T> {
	/** Stable key: the MC id, or `none` for the group of rows without an MC id. */
	readonly key: string;
	readonly mcId: string;
	/** 1-based position of the MC among the MCs of the range (card title MC-n); 0 for the no-MC-id group. */
	readonly ordinal: number;
	readonly rows: readonly PipelineViewRow<T>[];
	readonly start: string | null;
	readonly end: string | null;
	/** No MCEND row yet. */
	readonly running: boolean;
	readonly carry: number;
	readonly tail: number;
	readonly grey: number;
}

/** One group per MC (first row order); rows without an MC id form one fallback group. */
export function groupByMc<T>(rows: readonly PipelineViewRow<T>[]): McGroup<T>[] {
	const order: string[] = [];
	const byKey = new Map<string, PipelineViewRow<T>[]>();
	for (const entry of rows) {
		const key = entry.mcId === '' ? 'none' : entry.mcId;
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
			start: mcId === '' ? null : (members[0]?.mcStart ?? null),
			end: mcId === '' ? null : (members[0]?.mcEnd ?? null),
			running: mcId !== '' && (members[0]?.mcEnd ?? null) === null,
			carry: members.filter((member) => member.kind === 'carry').length,
			tail: members.filter((member) => member.kind === 'tail').length,
			grey: members.filter((member) => member.grey).length,
		};
	});
}

/**
 * Card title: "MC-1", "MC-2" ... in the order the cycles appear in the range (the unique id stays in
 * the MC_id column). Rows without an MC id say so instead of showing an empty id (council 24).
 */
export function mcGroupTitle<T>(group: McGroup<T>): string {
	return group.mcId === '' ? `No MC id (${group.rows.length} rows)` : `MC-${group.ordinal}`;
}

export interface TradingDayVerdict {
	/** MCs that cross 17:00 ET: they own a tail or a carry row in this range. */
	readonly crossing: number;
	readonly text: string;
}

/** One-line answer of the "Trading day result" card. */
export function verdictOf<T>(chart: ChartId, groups: readonly McGroup<T>[]): TradingDayVerdict {
	const crossing = groups.filter(
		(group) => group.mcId !== '' && (group.carry > 0 || group.tail > 0),
	).length;
	return {
		crossing,
		text:
			crossing === 0
				? `${chart} cuts cleanly at 17:00 ET in this range`
				: `${crossing} MC cross 17:00 ET in this range`,
	};
}
