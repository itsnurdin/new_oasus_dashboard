import { describe, expect, it } from 'vitest';
import {
	barOf,
	detectedBars,
	originOfBar,
	positionOf,
	stepBar,
} from '@/app/(dashboard)/chart/_lib/bar-navigation';
import {
	ALL_CYCLES,
	cycleFamilyOf,
	familyOptions,
	familyTone,
	passesFamily,
} from '@/app/(dashboard)/chart/_lib/cycle-family';
import { hoverCardBox, hoverSummaryOf } from '@/app/(dashboard)/chart/_lib/hover-summary';
import {
	LANE_METRICS,
	layoutCyclePills,
	layoutDensity,
	pillWidth,
} from '@/app/(dashboard)/chart/_lib/lane-layout';
import { filterMarkers, layerCounts } from '@/app/(dashboard)/chart/_lib/marker-filter';
import type { ChartMarker, MarkerKind, MarkerOrigin } from '@/lib/chart-view/markers';
import { clockMs, toChartTime } from '@/lib/chart-view/time-axis';

/** Chart seconds of an ET clock that is known to parse (test data). */
const at = (clock: string): number => toChartTime(clock) as number;

/** Records of peth, trading day 25-26 Sep, clock values ET as stored (D19). */
function rec(
	kind: MarkerKind,
	clock: string,
	text: string,
	extra: Partial<ChartMarker> = {},
): ChartMarker {
	return {
		id: `${kind}#${clock}#${text}`,
		kind,
		ms: clockMs(clock),
		chart: 'peth',
		tradingDay: '2026-09-26',
		ref: `peth · 25-26 Sep · ${clock.slice(0, 16)} ET`,
		text,
		grey: false,
		...extra,
	};
}

const origin = (clock: string, num = '6'): MarkerOrigin => ({ clock, ms: clockMs(clock), num });

describe('cycle families', () => {
	it('groups the TpPdL anchor, each MR number and the MC end, labels stay verbatim', () => {
		expect(cycleFamilyOf('TpPdL')).toBe('TpPdL');
		expect(cycleFamilyOf('MR1E')).toBe('MR1');
		expect(cycleFamilyOf('MR2+0')).toBe('MR2');
		expect(cycleFamilyOf('MR3E')).toBe('MR3');
		expect(cycleFamilyOf('MCEND')).toBe('MCE');
		expect(cycleFamilyOf('1.SP cMCE')).toBe('MCE');
		expect(cycleFamilyOf('cMCE')).toBe('MCE');
		expect(familyTone('TpPdL')).toBe('anchor');
		expect(familyTone('MR2')).toBe('mr');
		expect(familyTone('MCE')).toBe('end');
	});

	it('offers All plus every family present, ordered TpPdL, MR1.., MC end, with counts', () => {
		const markers = [
			rec('cycle', '2026-09-26 00:01:00', 'MCEND'),
			rec('cycle', '2026-09-26 00:02:00', 'MR2E'),
			rec('cycle', '2026-09-26 00:03:00', 'MR1E'),
			rec('cycle', '2026-09-26 00:04:00', 'MR1+0'),
			rec('cycle', '2026-09-25 22:12:00', 'TpPdL'),
			rec('pipe', '2026-09-26 00:01:00', 'ResetValid'),
		];
		expect(familyOptions(markers)).toEqual([
			{ value: ALL_CYCLES, label: 'All cycles', count: 5 },
			{ value: 'TpPdL', label: 'TpPdL anchor', count: 1 },
			{ value: 'MR1', label: 'MR1 / MR1E / MR1+0', count: 2 },
			{ value: 'MR2', label: 'MR2 / MR2E / MR2+0', count: 1 },
			{ value: 'MCE', label: 'MCEND / cMCE', count: 1 },
		]);
		expect(passesFamily(markers[2], 'MR1')).toBe(true);
		expect(passesFamily(markers[1], 'MR1')).toBe(false);
		expect(passesFamily(markers[5], 'MR1')).toBe(true);
		expect(passesFamily(markers[1], ALL_CYCLES)).toBe(true);
	});
});

describe('bar navigation', () => {
	const t1 = at('2026-09-26 00:00:00');
	const t2 = at('2026-09-26 00:15:00');
	const t3 = at('2026-09-26 00:30:00');

	it('buckets an instant to the bar of the candle size, null stays null', () => {
		expect(barOf(clockMs('2026-09-26 00:01:00'), 15)).toBe(t1);
		expect(barOf(null, 15)).toBeNull();
	});

	it('steps through the bars with records, no wrap at the ends', () => {
		const bars = detectedBars(
			new Map([
				[t3, []],
				[t1, []],
				[t2, []],
			]),
		);
		expect(bars).toEqual([t1, t2, t3]);
		expect(stepBar(bars, null, 1)).toBe(t1);
		expect(stepBar(bars, null, -1)).toBe(t3);
		expect(stepBar(bars, t1, 1)).toBe(t2);
		expect(stepBar(bars, t3, 1)).toBeNull();
		expect(stepBar(bars, t1, -1)).toBeNull();
		// From a bar without records: the nearest one in the step direction.
		expect(stepBar(bars, t1 + 60, 1)).toBe(t2);
		expect(stepBar(bars, t1 + 60, -1)).toBe(t1);
		expect(stepBar([], t1, 1)).toBeNull();
		expect(positionOf(bars, t2)).toBe(2);
		expect(positionOf(bars, t2 + 60)).toBeNull();
	});

	it('links a bar to its TpPdL origin: Cycle before PIPE, skips its own bar, counts the others', () => {
		const records = [
			rec('pipe', '2026-09-26 00:01:00', 'ResetValid', {
				origin: origin('2026-09-25 22:40:00', '7'),
			}),
			rec('cycle', '2026-09-26 00:01:00', 'MR1E', {
				origin: origin('2026-09-25 22:12:00', '6'),
			}),
			rec('sst', '2026-09-26 00:01:00', 'FrA1-nMR AC'),
		];
		const linked = originOfBar(records, t1, 15);
		expect(linked?.origin.num).toBe('6');
		expect(linked?.bar).toBe(at('2026-09-25 22:00:00'));
		expect(linked?.others).toBe(1);
		const anchor = rec('cycle', '2026-09-26 00:05:00', 'TpPdL', {
			origin: origin('2026-09-26 00:05:00'),
		});
		expect(originOfBar([anchor], t1, 15)).toBeNull();
		const unparsed = rec('pipe', '2026-09-26 00:05:00', 'x', {
			origin: { clock: 'bad', ms: null, num: '1' },
		});
		expect(originOfBar([unparsed], t1, 15)).toBeNull();
	});
});

describe('lane layout', () => {
	const pill = (x: number, ...labels: string[]) => ({
		time: x,
		x,
		records: labels.map((label, index) =>
			rec('cycle', '2026-09-26 00:01:00', label, { id: `${x}-${index}` }),
		),
	});

	it('sizes a pill from its monospace label', () => {
		expect(pillWidth('MR1E')).toBe(Math.ceil(4 * LANE_METRICS.glyph + LANE_METRICS.padding));
	});

	it('collapses repeats, stacks colliding pills in sub-rows and folds the rest to dots', () => {
		const pills = layoutCyclePills(
			[
				pill(100, 'MR1E', 'MR1E'),
				pill(105, 'TpPdL'),
				pill(110, 'MCEND'),
				pill(115, 'MR2E'),
				pill(400, 'cMCE'),
			],
			600,
		);
		expect(pills.map((item) => item.text)).toEqual([
			'MR1E ×2',
			'TpPdL',
			'MCEND',
			'MR2E',
			'cMCE',
		]);
		expect(pills.map((item) => item.row)).toEqual([0, 1, 2, 1, 0]);
		expect(pills.map((item) => item.compact)).toEqual([false, false, false, true, false]);
		expect(pills.map((item) => item.tone)).toEqual(['mr', 'anchor', 'end', 'mr', 'end']);
		expect(pills[0].count).toBe(2);
	});

	it('labels a TpPdL anchor pill with its number, as the mockup does', () => {
		const anchor = rec('cycle', '2026-09-25 22:12:00', 'TpPdL', {
			origin: origin('2026-09-25 22:12:00', '6'),
		});
		const bare = rec('cycle', '2026-09-25 22:13:00', 'TpPdL', { id: 'bare' });
		expect(layoutCyclePills([{ time: 1, x: 50, records: [anchor] }], 600)[0].text).toBe(
			'TpPdL #6',
		);
		expect(layoutCyclePills([{ time: 1, x: 50, records: [bare] }], 600)[0].text).toBe('TpPdL');
		expect(anchor.text).toBe('TpPdL');
	});

	it('lays out only bars inside the plot', () => {
		expect(layoutCyclePills([pill(-5, 'MR1E'), pill(650, 'MR2E')], 600)).toEqual([]);
	});

	it('counts SST and PIPE per bar; PIPE grey only when every PIPE record is not in Prezone yet', () => {
		const marks = layoutDensity(
			[
				{
					time: 1,
					x: 10,
					records: [
						rec('sst', '2026-09-26 00:01:00', 'a'),
						rec('pipe', '2026-09-26 00:01:00', 'b', { grey: true }),
						rec('pipe', '2026-09-26 00:01:00', 'c', { grey: true, id: 'c2' }),
					],
				},
				{
					time: 2,
					x: 20,
					records: [
						rec('pipe', '2026-09-26 00:02:00', 'd', { grey: true }),
						rec('pipe', '2026-09-26 00:02:00', 'e'),
					],
				},
				{ time: 3, x: 30, records: [rec('cycle', '2026-09-26 00:03:00', 'MR1E')] },
			],
			600,
		);
		expect(marks).toEqual([
			{ time: 1, x: 10, sst: 1, pipe: 2, pipeGrey: true },
			{ time: 2, x: 20, sst: 0, pipe: 2, pipeGrey: false },
		]);
	});
});

describe('marker table filter', () => {
	const markers = [
		rec('sst', '2026-09-26 00:01:00', 'FrA1-nMR AC', { detail: '#tSP-1' }),
		rec('cycle', '2026-09-26 00:01:00', 'MR1E', {
			mc: 'd6d81ff0-aaaa',
			origin: origin('2026-09-25 22:12:00'),
		}),
		rec('pipe', '2026-09-26 00:02:00', 'ResetValid · RR', { mr: 'MR2' }),
	];

	it('counts per layer and narrows by tab', () => {
		expect(layerCounts(markers)).toEqual({ all: 3, cycle: 1, pipe: 1, sst: 1 });
		expect(filterMarkers(markers, 'pipe', '').map((marker) => marker.kind)).toEqual(['pipe']);
	});

	it('searches time, text, status, MC, MR and TpPdL fields case-insensitively', () => {
		expect(filterMarkers(markers, 'all', '00:02').map((marker) => marker.kind)).toEqual([
			'pipe',
		]);
		expect(filterMarkers(markers, 'all', 'd6D81').map((marker) => marker.kind)).toEqual([
			'cycle',
		]);
		expect(filterMarkers(markers, 'all', '#tsp-1').map((marker) => marker.kind)).toEqual([
			'sst',
		]);
		expect(filterMarkers(markers, 'all', '22:12').map((marker) => marker.kind)).toEqual([
			'cycle',
		]);
		expect(filterMarkers(markers, 'all', 'mr2').map((marker) => marker.kind)).toEqual(['pipe']);
		expect(filterMarkers(markers, 'sst', 'MR1E')).toEqual([]);
		expect(filterMarkers(markers, 'all', '  ')).toHaveLength(3);
	});
});

describe('hover summary', () => {
	it('counts per layer, names the cycle events and lists the first records, the rest as "more"', () => {
		const records = [
			rec('pipe', '2026-09-26 00:01:00', 'ResetValid', { id: 'p1' }),
			rec('pipe', '2026-09-26 00:01:00', 'ResetValid', { id: 'p2' }),
			rec('cycle', '2026-09-26 00:01:00', 'MR1E', { id: 'c1' }),
			rec('cycle', '2026-09-26 00:03:00', 'MR1E', { id: 'c2' }),
			rec('sst', '2026-09-26 00:02:00', '', { id: 's1' }),
		];
		const summary = hoverSummaryOf(records, 3);
		expect(summary.total).toBe(5);
		expect(summary.counts).toEqual({ sst: 1, cycle: 2, pipe: 2 });
		expect(summary.events).toEqual(['MR1E']);
		expect(summary.lines.map((line) => [line.kind, line.time, line.text])).toEqual([
			['sst', '00:02 ET', '—'],
			['cycle', '00:01 ET', 'MR1E'],
			['cycle', '00:03 ET', 'MR1E'],
		]);
		expect(summary.more).toBe(2);
	});

	it('keeps the card right of the cursor, flips near the right edge and stays inside the figure', () => {
		const figure = { width: 1000, height: 560 };
		expect(hoverCardBox(100, 200, figure, 150)).toEqual({ left: 118, top: 180, width: 248 });
		expect(hoverCardBox(900, 200, figure, 150).left).toBe(900 - 18 - 248);
		expect(hoverCardBox(900, 540, figure, 150).top).toBe(560 - 150 - 8);
		expect(hoverCardBox(10, 2, { width: 200, height: 300 }, 100)).toEqual({
			left: 8,
			top: 8,
			width: 184,
		});
	});
});
