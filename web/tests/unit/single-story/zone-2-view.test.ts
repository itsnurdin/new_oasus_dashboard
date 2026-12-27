import { describe, expect, it } from 'vitest';
import { tradingDayRuleOf } from '@/app/(dashboard)/single-story/_components/logic-card';
import {
	buildPipelineView,
	groupByMc,
	type PipelineInput,
	pointerContextOf,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { dayStatusesOf } from '@/app/(dashboard)/single-story/_lib/status-header';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { ZONE_NOT_CONFIGURED_TEXT } from '@/lib/trading-day';
import type { PipelineRow } from '@/types/pipeline';

/**
 * Zone 2 on the Single Story: the trading day 15-16 Sep (2026-09-16) is [15 Sep 23:00, 16 Sep 23:00) ET (D-56) with the
 * Prezone 23:00-06:59 and the Postzone 07:00-22:59. The owner-day join is the same function as Zone 1 (the day name and
 * the 17:00 day end are shared), only the Prezone clock, the window text and the row ref differ. A zone the registry
 * does not know never borrows Zone 1: no grey, no window.
 */
const DAY = '2026-09-16';
const RANGE = { from: DAY, to: DAY };

interface Row {
	readonly id: string;
	readonly time: string;
}

/** Deliberately not in time order. */
const ROWS: readonly Row[] = [
	{ id: 'r-0715', time: '2026-09-16 07:15:00' },
	{ id: 'r-2330', time: '2026-09-15 23:30:00' },
	{ id: 'r-1640', time: '2026-09-16 16:40:00' },
	{ id: 'r-0200', time: '2026-09-16 02:00:00' },
	{ id: 'r-0010', time: '2026-09-16 00:10:00' },
];

const read = (row: Row): PipelineInput => ({
	time: row.time,
	mcId: 'mc-a',
	mr: '',
	action: '',
	entryType: '',
	exitType: '',
});

const view = (zone: string | undefined, index = createPrezoneIndex([])) =>
	buildPipelineView('peth', ROWS, read, index, RANGE, { carry: 'list', zone });

describe('Single Story pipeline view, Zone 2 day', () => {
	it('lists the rows from 23:00 D-1 before D 00:00, on the trading day D, none dropped', () => {
		const entries = view('Zone 2');
		expect(entries.map((entry) => entry.row.id)).toEqual([
			'r-2330',
			'r-0010',
			'r-0200',
			'r-0715',
			'r-1640',
		]);
		for (const entry of entries) {
			expect(entry.day).toBe(DAY);
			expect(entry.kind).toBe('');
		}
		const [group] = groupByMc(entries);
		expect(group.rows).toHaveLength(5);
		expect(group.mcId).toBe('mc-a');
		expect(group.start).toBe('2026-09-15 23:30:00');
	});

	it('greys the Prezone clock of Zone 2 (23:00-06:59) before the chart entered Prezone, never the Postzone', () => {
		expect(view('Zone 2').map((entry) => [entry.row.id, entry.grey])).toEqual([
			['r-2330', true],
			['r-0010', true],
			['r-0200', true],
			['r-0715', false],
			['r-1640', false],
		]);
	});

	it('Zone 1 (no zone) keeps its own clock: 02:00 is Postzone there, so not grey', () => {
		const greyOf = (zone: string | undefined) =>
			Object.fromEntries(view(zone).map((entry) => [entry.row.id, entry.grey]));
		expect(greyOf(undefined)['r-0200']).toBe(false);
		expect(greyOf('Zone 1')['r-0200']).toBe(false);
		expect(greyOf('Zone 2')['r-0200']).toBe(true);
	});

	it('a Prezone detection at 23:45 ends the grey from that minute on', () => {
		const index = createPrezoneIndex([
			{ chart: 'peth', timestamp: '2026-09-15T23:45:00+00:00', detectionZone: 'PreZone' },
		]);
		expect(view('Zone 2', index).map((entry) => [entry.row.id, entry.grey])).toEqual([
			['r-2330', true],
			['r-0010', false],
			['r-0200', false],
			['r-0715', false],
			['r-1640', false],
		]);
	});

	it('names the zone in the context ref of a non-default zone only (Zone 1 refs are unchanged)', () => {
		expect(view('Zone 2')[0].ref).toBe('peth · 15-16 Sep · 2026-09-15 23:30 ET · Zone 2');
		expect(view(undefined)[0].ref).toBe('peth · 15-16 Sep · 2026-09-15 23:30 ET');
		expect(view('Zone 1')[0].ref).toBe('peth · 15-16 Sep · 2026-09-15 23:30 ET');
	});

	it('an unconfigured zone has no Prezone clock: no row is grey, the rows are still listed with the zone in the ref', () => {
		const entries = view('Zone 9');
		expect(entries).toHaveLength(5);
		expect(entries.every((entry) => !entry.grey)).toBe(true);
		expect(entries[0].ref.endsWith(' · Zone 9')).toBe(true);
	});
});

describe('pointerContextOf', () => {
	const range = { start: DAY, end: DAY };
	it('Zone 1 (default) names the 17:00 window as before', () => {
		const text = '15-16 Sep · clock window 2026-09-15 17:00 ET -> 2026-09-16 17:00 ET';
		expect(pointerContextOf(range)).toBe(text);
		expect(pointerContextOf(range, 'Zone 1')).toBe(text);
	});
	it('Zone 2 names its 23:00 window (D-56: it ended at 17:00)', () => {
		expect(pointerContextOf(range, 'Zone 2')).toBe(
			'15-16 Sep · clock window 2026-09-15 23:00 ET -> 2026-09-16 23:00 ET',
		);
	});
	it('Zone 3 names its single date and its 05:00 window', () => {
		expect(pointerContextOf(range, 'Zone 3')).toBe(
			'16 Sep · clock window 2026-09-16 05:00 ET -> 2026-09-17 05:00 ET',
		);
	});
	it('an unconfigured zone names no window, it says so', () => {
		const text = pointerContextOf(range, 'Zone 9');
		// D-56: the name of a day depends on the zone, so an unknown zone keeps the ISO day.
		expect(text).toContain('2026-09-16');
		expect(text).not.toContain('15-16 Sep');
		expect(text).toContain(ZONE_NOT_CONFIGURED_TEXT);
		expect(text).not.toContain('17:00');
	});
});

describe('tradingDayRuleOf', () => {
	it('Zone 1 (default) keeps the Zone 1 sentence', () => {
		const rule = tradingDayRuleOf();
		expect(rule).toContain(
			'A trading day starts at 17:00 ET: Prezone 17:00-00:59, Postzone 01:00-11:00 (extra time 11:01-16:59).',
		);
		expect(rule).toContain('tail · Postzone from 01:00');
		expect(tradingDayRuleOf('Zone 1')).toBe(rule);
	});
	it('Zone 2 names its clock and its three phases (D-56: no dead window)', () => {
		const rule = tradingDayRuleOf('Zone 2');
		expect(rule).toContain(
			'A trading day starts at 23:00 ET: Prezone 23:00-06:59, Postzone 07:00-17:00 (extra time 17:01-22:59).',
		);
		expect(rule).not.toContain('07:00-22:59');
		expect(rule).not.toContain('No row lies');
		expect(rule).toContain('tail · Postzone from 07:00');
		expect(rule).toContain('Rows of such an MC at or after the 23:00 that ends the day');
	});
	it('an unconfigured zone says its window is not configured and invents no hours', () => {
		const rule = tradingDayRuleOf('Zone 9');
		expect(rule).toContain(ZONE_NOT_CONFIGURED_TEXT);
		expect(rule).not.toContain('Prezone 17:00');
		expect(rule).not.toContain('Prezone 23:00');
	});
});

describe('dayStatusesOf, zone', () => {
	const row = (time: string): PipelineRow => ({
		id: time,
		cells: {
			time,
			crossnum: '',
			MR: '',
			MC_id: '',
			action: 'RMS',
			EntryType: '',
			ExitType: '',
		},
	});
	const statusOf = (zone?: string) => {
		const [status] = dayStatusesOf({
			chart: 'aeth',
			days: ['2026-10-25'],
			rows: [row('2026-10-25 10:00:00')],
			live: undefined,
			zone,
		});
		return status;
	};

	it('Zone 1: the amarkets DST hole 24 Oct 21:00-21:59 lies in the window and is named', () => {
		expect(statusOf().reason).toContain('partial data gap');
		expect(statusOf('Zone 1').title).not.toContain('Zone');
	});
	it('Zone 2: the same hole lies in the extra time of 24 Oct (D-56), so 25 Oct does not name it; the zone is in the title', () => {
		const status = statusOf('Zone 2');
		expect(status.state).toBe('historical');
		expect(status.reason).not.toContain('partial data gap');
		expect(status.title).toContain('Zone 2');
	});
	it('an unconfigured zone claims no hole and says nothing of a window', () => {
		const status = statusOf('Zone 9');
		expect(status.state).toBe('historical');
		expect(status.reason).not.toContain('partial data gap');
		expect(status.title).toContain('Zone 9');
	});
});
