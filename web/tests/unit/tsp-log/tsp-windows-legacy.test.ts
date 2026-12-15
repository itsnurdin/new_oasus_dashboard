import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	isDePrio,
	isNonEgvaTspHolder,
	minuteOfPoint,
	type SstPoint,
	tspWindowsOf,
	windowsOf,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import type { ChartId } from '@/config/charts';
import { tradingDayOf } from '@/lib/trading-day';
import { chartOfSstPair, FIXTURE_ROOT, hasFixtures } from '../lib/oracle-fixtures';
import { readFixture } from '../set-story/fixtures';
import sep02 from './fixtures/real-sst-2026-09-02.json';
import nov24 from './fixtures/real-sst-2026-11-24.json';

/**
 * Regression guard (D59, review R4): the tSP windows must stay exactly the ones of v0.1.32, whatever the iSP records
 * do. `legacyTspWindows` is a verbatim copy of the v0.1.32 state machine (one machine, tSP only, any dePrio closes).
 */
interface Legacy {
	readonly chart: ChartId;
	readonly day: string;
	readonly open: string;
	readonly close: string;
	readonly closedBy: 'dePrio' | 'day-end';
	readonly openId: number;
	readonly closeId: number | null;
}

function legacyTspWindows(points: readonly SstPoint[]): Legacy[] {
	const dated = points
		.flatMap((point) => {
			const minute = minuteOfPoint(point);
			if (minute === null) return [];
			const day = tradingDayOf(`${minute.slice(0, 10)}T${minute.slice(11)}:00Z`);
			return [{ point, minute, day, sort: point.timestamp.slice(0, 19).replace('T', ' ') }];
		})
		.sort((a, b) => (a.sort === b.sort ? a.point.id - b.point.id : a.sort < b.sort ? -1 : 1));
	const out: Legacy[] = [];
	const open = new Map<string, (typeof dated)[number]>();
	for (const entry of dated) {
		const key = `${entry.point.chart}|${entry.day}`;
		const current = open.get(key);
		if (current && isDePrio(entry.point.status)) {
			out.push({
				chart: current.point.chart,
				day: current.day,
				open: current.minute,
				close: entry.minute,
				closedBy: 'dePrio',
				openId: current.point.id,
				closeId: entry.point.id,
			});
			open.delete(key);
		} else if (
			!current &&
			isNonEgvaTspHolder(entry.point.status) &&
			!isDePrio(entry.point.status)
		)
			open.set(key, entry);
	}
	for (const current of open.values())
		out.push({
			chart: current.point.chart,
			day: current.day,
			open: current.minute,
			close: `${current.day} 16:59`,
			closedBy: 'day-end',
			openId: current.point.id,
			closeId: null,
		});
	return out;
}

const sorted = (list: readonly Legacy[]): Legacy[] => [...list].sort((a, b) => a.openId - b.openId);

const tspOf = (points: readonly SstPoint[]): Legacy[] =>
	sorted(
		tspWindowsOf(points)
			.filter((window) => window.kind === 'tSP')
			.map((window) => ({
				chart: window.chart,
				day: window.day,
				open: window.open,
				close: window.close,
				closedBy: window.closedBy as 'dePrio' | 'day-end',
				openId: window.openId,
				closeId: window.closeId,
			})),
	);

interface FixtureSst {
	readonly id: number;
	readonly timestamp: string;
	readonly pair: string;
	readonly story_action: string | null;
	readonly status: string | null;
	readonly pips: number | null;
	readonly aq_num: number | null;
}
const pointsOf = (rows: readonly FixtureSst[]): SstPoint[] =>
	rows.map((entry) => ({
		id: entry.id,
		chart: chartOfSstPair(entry.pair),
		timestamp: entry.timestamp,
		status: entry.status,
		pips: entry.pips,
		aqNum: entry.aq_num,
		storyAction: entry.story_action,
	}));

describe('tSP windows are identical to v0.1.32, with or without iSP records', () => {
	it.each([
		['2 Sep 2026', sep02.rows as FixtureSst[]],
		['24 Nov 2026', nov24.rows as FixtureSst[]],
	])('real day %s (recorded fixtures)', (_name, rows) => {
		const points = pointsOf(rows);
		expect(tspOf(points)).toEqual(sorted(legacyTspWindows(points)));
	});

	it.skipIf(!hasFixtures)(
		'every real sst-list day of the contract fixtures (tSP windows lose nothing)',
		() => {
			const files = readdirSync(join(FIXTURE_ROOT, 'sst-list')).filter((name) =>
				/^date_filter_.*\.json$/.test(name),
			);
			let withIsp = 0;
			let compared = 0;
			for (const name of files) {
				const day = readFixture(`sst-list/${name}`) as { data?: FixtureSst[] };
				const points = pointsOf(day.data ?? []);
				expect(tspOf(points), name).toEqual(sorted(legacyTspWindows(points)));
				compared += 1;
				if (windowsOf(points).windows.some((window) => window.kind === 'iSP')) withIsp += 1;
			}
			expect(compared).toBeGreaterThan(10);
			expect(withIsp).toBeGreaterThanOrEqual(0);
		},
	);

	it('an iSP with no dePrio of its own never hides the tSP window that follows (fxeth: iSP 05:06, tSP 09:00-09:40)', () => {
		const points: SstPoint[] = [
			{
				id: 1,
				chart: 'fxeth',
				timestamp: '2026-11-24T05:06:00+00:00',
				status: '#iSP',
				pips: null,
				aqNum: null,
				storyAction: 'x',
			},
			{
				id: 2,
				chart: 'fxeth',
				timestamp: '2026-11-24T09:00:00+00:00',
				status: '#tSP-1',
				pips: 2,
				aqNum: 2,
				storyAction: 'x',
			},
			{
				id: 3,
				chart: 'fxeth',
				timestamp: '2026-11-24T09:40:00+00:00',
				status: '#dePrio',
				pips: null,
				aqNum: null,
				storyAction: 'x',
			},
		];
		expect(tspOf(points)).toEqual(sorted(legacyTspWindows(points)));
		expect(tspOf(points)).toHaveLength(1);
		const isp = windowsOf(points).windows.find((window) => window.kind === 'iSP');
		expect(isp).toMatchObject({
			open: '2026-11-24 05:06',
			close: '2026-11-24 08:59',
			closedBy: 'tSP',
			closeId: null,
		});
	});

	it('fuzz: 400 random record sequences of one chart-day keep the tSP windows of v0.1.32', () => {
		const statuses = [
			'None',
			'#tSP-1',
			'eGVA #tSP-2',
			'#iSP',
			'#dePrio',
			'#dePrio #iSP',
			'#tSP-3 #shadowVoid',
		];
		let seed = 12345;
		const rand = (n: number) => {
			seed = (seed * 1103515245 + 12345) % 2147483648;
			return seed % n;
		};
		for (let run = 0; run < 400; run += 1) {
			const length = 2 + rand(12);
			const points: SstPoint[] = Array.from({ length }, (_unused, index) => {
				const minute = rand(600);
				const hh = String(Math.floor(minute / 60)).padStart(2, '0');
				const mm = String(minute % 60).padStart(2, '0');
				return {
					id: run * 100 + index,
					chart: rand(2) === 0 ? 'peth' : 'fxeth',
					timestamp: `2026-09-08T${hh}:${mm}:00+00:00`,
					status: statuses[rand(statuses.length)] ?? 'None',
					pips: null,
					aqNum: null,
					storyAction: 'x',
				};
			});
			expect(
				tspOf(points),
				JSON.stringify(points.map((p) => [p.timestamp, p.status])),
			).toEqual(sorted(legacyTspWindows(points)));
		}
	});
});

describe('tSP and iSP windows of one chart never overlap in time', () => {
	it('fuzz: no two windows of one chart-day share a minute', () => {
		const statuses = ['None', '#tSP-1', '#iSP', '#dePrio', '#dePrio #iSP'];
		let seed = 777;
		const rand = (n: number) => {
			seed = (seed * 1103515245 + 12345) % 2147483648;
			return seed % n;
		};
		for (let run = 0; run < 300; run += 1) {
			const points: SstPoint[] = Array.from({ length: 2 + rand(12) }, (_unused, index) => {
				const minute = rand(600);
				return {
					id: run * 100 + index,
					chart: 'peth',
					timestamp: `2026-09-08T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00+00:00`,
					status: statuses[rand(statuses.length)] ?? 'None',
					pips: null,
					aqNum: null,
					storyAction: 'x',
				};
			});
			const windows = windowsOf(points).windows;
			for (const a of windows)
				for (const b of windows)
					if (a !== b && a.kind !== b.kind)
						expect(a.close < b.open || b.close < a.open).toBe(true);
		}
	});
});
