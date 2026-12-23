import {
	assignMcOwnership,
	dayOfClock,
	type McRowInput,
	type RangedRow,
	rowsInRange,
} from '@/lib/mc-ownership';
import { addTradingDays } from '@/lib/trading-day';
import { calendarSpanOf, type TradingRange } from '@/lib/trading-range';

/**
 * Simulation of the pages of ONE chart, shared by the D41 proof tests. A page loads only `calendarSpanOf` of its
 * range, then the app runs `assignMcOwnership` + `rowsInRange` on what it loaded; `viewOf` does exactly that. A
 * partition is the walk a user makes with Prev / Next (ranges of k days) or 'Full Month': consecutive ranges of k
 * days, the first one starting at any offset before the data.
 */
export interface ChartRow {
	/** The identity of the physical row. */
	readonly id: string;
	readonly input: McRowInput;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** Clock text of a start date + an offset in minutes (UTC container only, no clock is converted). */
export function clockAt(startDate: string, minutes: number): string {
	const date = new Date(Date.parse(`${startDate}T00:00:00Z`) + minutes * 60_000);
	return `${date.toISOString().slice(0, 10)} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:00`;
}

/** One chart: an MC `m` of `days` calendar days (row every `stepHours`, last row MCEND) between two short MCs. */
export function chartWith(
	startDate: string,
	startHour: number,
	days: number,
	stepHours: number,
): ChartRow[] {
	const rows: ChartRow[] = [];
	const push = (time: string, mcId: string, mr = '1') =>
		rows.push({ id: `r${rows.length}`, input: { time, mcId, mr } });
	push(clockAt(startDate, -600), 'before');
	push(clockAt(startDate, -590), 'before', 'MCEND');
	const total = days * 24 * 60;
	for (let at = startHour * 60; at < startHour * 60 + total; at += stepHours * 60)
		push(clockAt(startDate, at), 'm');
	push(clockAt(startDate, startHour * 60 + total), 'm', 'MCEND');
	push(clockAt(startDate, startHour * 60 + total + 30), 'after');
	return rows;
}

/** A chart with background rows: other short MCs every 3 hours around the MC `m` (so the loaded span never starts on `m`). */
export function chartWithBackground(
	startDate: string,
	startHour: number,
	days: number,
	stepHours: number,
	jitter: (index: number) => number = () => 0,
): ChartRow[] {
	const rows: ChartRow[] = [];
	const span = 15 * 24 * 60;
	const from = -3 * 24 * 60;
	for (let at = from, index = 0; at < span; at += 180, index++) {
		const last = index % 8 === 7;
		rows.push({
			id: '',
			input: {
				time: clockAt(startDate, at),
				mcId: `bg${Math.floor(index / 8)}`,
				mr: last ? 'MCEND' : '1',
			},
		});
	}
	const total = days * 24 * 60;
	let at = startHour * 60;
	for (let index = 0; at < startHour * 60 + total; index++) {
		rows.push({ id: '', input: { time: clockAt(startDate, at + 1), mcId: 'm', mr: '1' } });
		at += stepHours * 60 + jitter(index);
	}
	rows.push({
		id: '',
		input: {
			time: clockAt(startDate, Math.min(at, startHour * 60 + total) + 1),
			mcId: 'm',
			mr: 'MCEND',
		},
	});
	return rows
		.sort((a, b) => (a.input.time < b.input.time ? -1 : a.input.time > b.input.time ? 1 : 0))
		.map((row, index) => ({ ...row, id: `r${index}` }));
}

/** The rows a page for `range` loads: calendar dates start-2 .. end+1 in Zone 1 (`calendarSpanOf` of the zone). */
export function loadedRows(
	rows: readonly ChartRow[],
	range: TradingRange,
	zone?: string,
): ChartRow[] {
	const span = calendarSpanOf(range, zone);
	return rows.filter((row) => {
		const date = row.input.time.slice(0, 10);
		return date >= span.from && date <= span.to;
	});
}

/** The rows the page for `range` lists (`carry: 'hide'`, the default) or lists with their kind (`'list'`). */
export function viewOf(
	rows: readonly ChartRow[],
	range: TradingRange,
	carry: 'hide' | 'list' = 'hide',
	zone?: string,
): RangedRow<ChartRow>[] {
	const owned = assignMcOwnership(loadedRows(rows, range, zone), (row) => row.input, zone);
	return rowsInRange(owned, { from: range.start, to: range.end }, { carry, zone });
}

/** Consecutive ranges of `length` days over `first .. last`; the first starts `offset` days before `first`. */
export function partitionOf(
	first: string,
	last: string,
	length: number,
	offset: number,
): TradingRange[] {
	const ranges: TradingRange[] = [];
	for (let start = addTradingDays(first, -offset); start <= last; ) {
		const end = addTradingDays(start, length - 1);
		ranges.push({
			start: start < first ? first : start,
			end: end > last ? last : end,
		});
		start = addTradingDays(end, 1);
	}
	return ranges;
}

export interface PartitionReport {
	/** Rows listed on no view of the partition. */
	readonly missing: string[];
	/** Rows listed twice within ONE view. */
	readonly twiceInView: string[];
	/** Rows listed on two or more different views of the partition (accepted, but counted). */
	readonly onSeveralViews: string[];
	/** Hidden carry rows whose pointer ('listed under <owner day>') leads to a single-day page that does not list them. */
	readonly falsePointers: string[];
}

/** Lists every view of the partition and checks the rules of D41: at least once, at most once per view, true pointer. */
export function checkPartition(
	rows: readonly ChartRow[],
	ranges: readonly TradingRange[],
	singleDay: (day: string) => ReadonlySet<string>,
	zone?: string,
): PartitionReport {
	const views = new Map<string, number>();
	const twiceInView: string[] = [];
	const falsePointers: string[] = [];
	for (const range of ranges) {
		const label = `${range.start}..${range.end}`;
		const listed = viewOf(rows, range, 'list', zone);
		const seen = new Set<string>();
		for (const entry of listed) {
			const id = entry.owned.row.id;
			if (seen.has(id)) twiceInView.push(`${id} twice in ${label}`);
			seen.add(id);
			if (entry.kind === 'carry') {
				// The pointer of the page code (`carryPointersOf`): the fallback day, else the owner day (D45: the TpPdL day).
				const owner = entry.owned.fallbackDay ?? dayOfClock(entry.owned.ownerStart, zone);
				if (owner === null || !singleDay(owner).has(id))
					falsePointers.push(
						`${id} ${entry.owned.row.input.time} in ${label} points to ${owner}`,
					);
			} else views.set(id, (views.get(id) ?? 0) + 1);
		}
	}
	return {
		missing: rows
			.filter((row) => !views.has(row.id))
			.map((row) => `${row.id} ${row.input.time}`),
		twiceInView,
		onSeveralViews: [...views].filter(([, count]) => count > 1).map(([id]) => id),
		falsePointers,
	};
}

/** The rows the single-day page of `day` lists (default view), cached per chart. */
export function singleDayLister(
	rows: readonly ChartRow[],
	zone?: string,
): (day: string) => ReadonlySet<string> {
	const cache = new Map<string, ReadonlySet<string>>();
	return (day) => {
		const known = cache.get(day);
		if (known) return known;
		const ids = new Set(
			viewOf(rows, { start: day, end: day }, 'hide', zone).map((entry) => entry.owned.row.id),
		);
		cache.set(day, ids);
		return ids;
	};
}

/** Every partition of `first .. last` into ranges of `lengths` days at every offset, checked. */
export function checkAllPartitions(
	rows: readonly ChartRow[],
	first: string,
	last: string,
	lengths: readonly number[],
	/**
	 * Pointer truth is checked for ranges of at least this many days. Default 1 (the live data). A single-day page names
	 * the owner day it perceives, and an MC longer than the span of its start day (more than SPAN_DAYS_AFTER days)
	 * is listed on its fallback day, not on that owner day: a D41 (amendment 1) limit that no live MC reaches.
	 */
	pointersFromLength = 1,
	zone?: string,
) {
	const singleDay = singleDayLister(rows, zone);
	const failures: string[] = [];
	/** Per range length: the largest number of rows one partition lists on two or more of its views. */
	const onSeveralViews = new Map<number, number>();
	for (const length of lengths)
		for (let offset = 0; offset < length; offset++) {
			const report = checkPartition(
				rows,
				partitionOf(first, last, length, offset),
				singleDay,
				zone,
			);
			const tag = `k=${length} offset=${offset}`;
			for (const problem of report.missing) failures.push(`${tag}: lost ${problem}`);
			for (const problem of report.twiceInView) failures.push(`${tag}: ${problem}`);
			if (length >= pointersFromLength)
				for (const problem of report.falsePointers)
					failures.push(`${tag}: false pointer ${problem}`);
			onSeveralViews.set(
				length,
				Math.max(onSeveralViews.get(length) ?? 0, report.onSeveralViews.length),
			);
		}
	return { failures, onSeveralViews };
}
