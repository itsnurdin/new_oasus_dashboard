import { describe, expect, it } from 'vitest';
import { groupByMc } from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { buildTspData, groupTspRows } from '@/app/(dashboard)/tsp-log/_lib/tsp-view';
import { mcEndText } from '@/lib/mc-closure';
import excerpt from './mc-closure-excerpt.json';
import { dayView, NO_INDEX, type StoredRow, toPipelineRows } from './nomcid-helpers';

/**
 * Committed excerpt of the three MCs of the live Sept + Oct 2026 files that never got an MCEND row in
 * the middle of a month file (rule S, D36): each MC from its first row to the first two rows of the MC
 * that follows it. The full replay over the six files is `mc-closure-live.test.ts` (env-gated).
 * Cause: byte-proven for fxeth 3d82ee22 (engine supersede rule); inferred for abtc 1c0ae6a6.
 */
const CASES = [
	{
		key: 'fxeth_27_28',
		chart: 'fxeth',
		day: '2026-09-28',
		mcId: '3d82ee22',
		successor: '189bf33e',
		successorDay: '2026-09-28',
		rows: 7,
		// D45: the span starts at the TpPdL; the first row stays `firstRow`.
		start: '2026-09-28 05:49:00',
		firstRow: '2026-09-28 06:14:00',
		text: 'closed without MCEND, last row 2026-09-28 06:29 ET, replaced by 189bf33e',
	},
	{
		key: 'aeth_30_31',
		chart: 'aeth',
		day: '2026-10-31',
		mcId: '637f8ad6',
		successor: 'ca645737',
		successorDay: '2026-10-31',
		rows: 3,
		// D45: the span starts at the TpPdL; the first row stays `firstRow`.
		start: '2026-10-30 18:01:00',
		firstRow: '2026-10-30 18:15:00',
		text: 'closed without MCEND, last row 2026-10-30 18:46 ET, replaced by ca645737',
	},
	{
		key: 'abtc_14_15',
		chart: 'abtc',
		day: '2026-10-15',
		mcId: '1c0ae6a6',
		successor: 'fa1919f5',
		successorDay: '2026-10-16',
		rows: 33,
		// D45: the span starts at the TpPdL; the first row stays `firstRow`.
		start: '2026-10-15 06:54:00',
		firstRow: '2026-10-15 07:04:00',
		text: 'closed without MCEND, last row 2026-10-15 12:16 ET',
	},
] as const;

describe.each(CASES)('$chart $mcId ($key): closed without MCEND', (item) => {
	const rows = toPipelineRows(
		item.chart,
		(excerpt as Record<string, StoredRow[]>)[item.key] ?? [],
	);
	const view = dayView(item.chart, rows, item.day);
	const groups = groupByMc(view);
	const mine = groups.find((group) => group.mcId === item.mcId);

	it('the card says closed without MCEND instead of still running', () => {
		expect(mine?.rows).toHaveLength(item.rows);
		expect(mine?.end).toBeNull();
		expect(mine?.start).toBe(item.start);
		expect(mine?.firstRow).toBe(item.firstRow);
		expect(mcEndText(mine?.end ?? null, mine?.closure ?? null)).toBe(item.text);
		expect(mine?.closure?.next.mcId).toBe(item.successor);
		expect(mine?.closure?.replaced).toBe(item.text.includes('replaced by'));
	});

	it('the successor is the last MC of the excerpt and keeps still running (no later MC)', () => {
		// abtc fa1919f5 starts 17:34, so it lists in the next trading day: rule S still found it outside the range
		const nextDay =
			item.successorDay === item.day ? view : dayView(item.chart, rows, item.successorDay);
		const next = groupByMc(nextDay).find((group) => group.mcId === item.successor);
		expect(next?.closure).toBeNull();
		expect(mcEndText(next?.end ?? null, next?.closure ?? null)).toBe('still running');
		expect(groups.some((group) => group.mcId === item.successor)).toBe(
			item.successorDay === item.day,
		);
	});

	it('changes nothing else: rows, kinds, carry, tail, grey, adopted, ordinals equal with rule S off', () => {
		const off = dayView(item.chart, rows, item.day, true, false);
		const strip = <T extends { mcClosure: unknown }>(entries: readonly T[]) =>
			entries.map(({ mcClosure: _closure, ...rest }) => rest);
		expect(strip(view)).toEqual(strip(off));
		const groupsOff = groupByMc(off);
		const plain = (list: typeof groups) =>
			list.map(({ closure: _closure, rows: members, ...rest }) => ({
				...rest,
				rows: members.map((member) => member.index),
			}));
		expect(plain(groups)).toEqual(plain(groupsOff));
		expect(groupsOff.every((group) => group.closure === null)).toBe(true);
		expect(mine?.carry).toBe(0);
		expect(mine?.tail).toBe(0);
	});

	it('the TSP Log group header carries the same closure and keeps its counts', () => {
		const range = { from: item.day, to: item.day };
		const data = buildTspData(
			{ peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [], [item.chart]: rows },
			NO_INDEX,
			range,
		);
		const group = groupTspRows(data.rows).find((entry) => entry.mcId === item.mcId);
		expect(group?.running).toBe(true);
		expect(mcEndText(null, group?.closure ?? null)).toBe(item.text);
	});
});
