import { describe, expect, it } from 'vitest';
import { barTooltipOf, markersByBar } from '@/app/(dashboard)/chart/_lib/bar-tooltip';
import {
	pipeMarkersOf,
	sortMarkers,
	sstMarkersOf,
} from '@/app/(dashboard)/chart/_lib/chart-markers';
import { cycleMarkersOf } from '@/app/(dashboard)/chart/_lib/cycle-events';
import type { TspRow } from '@/app/(dashboard)/tsp-log/_lib/tsp-view';
import { toChartTime } from '@/lib/chart-view/time-axis';

const sst = sstMarkersOf('fxeth', [
	{
		id: 7,
		timestamp: '2026-09-08 02:03:00',
		story_action: 'FSP #Set=1',
		status: '#isoeGVA #dePrio',
		glossary: ['fail interrupt - {FSP.3-4}', '{MaxCap +2.5}'],
		aq_num: 1.1,
		max_cap: 2.5,
		max_cap_cum: 7.5,
	},
	{
		id: 8,
		timestamp: '2026-09-08 02:14:00',
		story_action: 'InV FrA1-nMR AO',
		status: null,
		glossary: [],
		aq_num: null,
	},
]);

const pipeRow = {
	id: 'fxeth#12',
	chart: 'fxeth',
	source: {
		id: 'fxeth#12',
		cells: {
			time: '2026-09-08 02:05:00',
			MR: 'MR1END',
			TpPdLnum: 'C5',
			TpPdLtime: '2026-09-08 01:58:00',
			MC_id: 'd515e9fe',
			action: 'xPip',
			EntryType: '',
			ExitType: 'AC',
			AQnum: '0.4',
			AQGTAtype: 'Blue vGVA xPip | cMCE',
			DomainName: 'eGVA',
		},
	},
	time: '2026-09-08 02:05:00',
	clock: '2026-09-08 02:05:00',
	grey: false,
	action: 'xPip',
	entry: '',
	exit: 'AC',
	ref: 'fxeth · 7-8 Sep · 2026-09-08 02:05 ET',
} as unknown as TspRow;

const pipe = pipeMarkersOf('fxeth', [pipeRow]);
const cycle = cycleMarkersOf('fxeth', [pipeRow.source], { from: '2026-09-08', to: '2026-09-08' });
const all = sortMarkers([...sst, ...cycle, ...pipe]);
const BAR = toChartTime('2026-09-08 02:00:00') as number;
const OHLC = { open: 2420.6, high: 2426, low: 2419.5, close: 2425.77 };

describe('markersByBar', () => {
	it('buckets every placed record by the bar open of the current tf, in the given order', () => {
		const byBar = markersByBar(all, 15);
		expect(byBar.get(BAR)?.map((m) => m.id)).toEqual([
			'sst#fxeth#7',
			'cycle#fxeth#d515e9fe#cMCE#2026-09-08 02:05',
			'cycle#fxeth#d515e9fe#MR1E#2026-09-08 02:05',
			'pipe#fxeth#12',
			'sst#fxeth#8',
		]);
		// The TpPdL at 01:58 sits on the 01:45 bar.
		expect(byBar.get(toChartTime('2026-09-08 01:45:00') as number)?.map((m) => m.text)).toEqual(
			['TpPdL'],
		);
		expect(markersByBar(all, 1).get(toChartTime('2026-09-08 02:03:00') as number)).toHaveLength(
			1,
		);
	});
});

describe('barTooltipOf', () => {
	const tooltip = barTooltipOf('fxeth', BAR, 15, OHLC, markersByBar(all, 15).get(BAR) ?? []);

	it('names chart, trading day and the bar time in ET, never UTC', () => {
		expect(tooltip.heading).toBe('fxeth · 7-8 Sep · 2026-09-08 02:00 ET · 15m bar');
		expect(
			barTooltipOf('peth', toChartTime('2026-09-08 21:00:00') as number, 240, null, [])
				.heading,
		).toBe('peth · 8-9 Sep · 2026-09-08 21:00 ET · 4h bar');
		expect(tooltip.heading).not.toContain('UTC');
	});

	it('keeps the bar OHLC', () => {
		expect(tooltip.ohlc).toEqual(OHLC);
	});

	it('lists every record of the bar, grouped SST, Cycle, PIPE, with the total', () => {
		expect(tooltip.groups.map((g) => [g.kind, g.records.length])).toEqual([
			['sst', 2],
			['cycle', 2],
			['pipe', 1],
		]);
		expect(tooltip.total).toBe(5);
	});

	it('shows SST tokens verbatim with AQ # and Max CAP', () => {
		const [first, second] = tooltip.groups[0].records;
		expect(first.fields).toEqual([
			{ name: 'story_action', values: ['FSP #Set=1'] },
			{ name: 'status', values: ['#isoeGVA #dePrio'] },
			{ name: 'glossary', values: ['fail interrupt - {FSP.3-4}', '{MaxCap +2.5}'] },
			{ name: 'AQ #', values: ['1.1'] },
			{ name: 'Max CAP', values: ['2.5 · Σ 7.5 / 25p'] },
		]);
		expect(second.fields).toEqual([
			{ name: 'story_action', values: ['InV FrA1-nMR AO'] },
			{ name: 'status', values: ['—'] },
			{ name: 'glossary', values: ['—'] },
			{ name: 'AQ #', values: ['—'] },
		]);
	});

	it('shows the PIPE columns verbatim', () => {
		expect(tooltip.groups[2].records[0].fields).toEqual([
			{ name: 'transaction', values: ['xPip · AC'] },
			{ name: 'MC', values: ['d515e9fe'] },
			{ name: 'MR', values: ['MR1END'] },
			{ name: 'TpPdLnum', values: ['C5'] },
			{ name: 'TpPdLtime', values: ['2026-09-08 01:58:00'] },
			{ name: 'AQGTAtype', values: ['Blue vGVA xPip | cMCE'] },
			{ name: 'DomainName', values: ['eGVA'] },
			{ name: 'AQnum', values: ['0.4'] },
		]);
	});

	it('shows the cycle events with label, MC id, MR and the TpPdL origin', () => {
		expect(tooltip.groups[1].records.map((m) => m.text)).toEqual(['cMCE', 'MR1E']);
		expect(tooltip.groups[1].records[1].fields).toEqual([
			{ name: 'event', values: ['MR1E'] },
			{ name: 'MC', values: ['d515e9fe'] },
			{ name: 'MR', values: ['MR1END'] },
			{ name: 'TpPdLnum', values: ['C5'] },
			{ name: 'TpPdLtime', values: ['2026-09-08 01:58:00'] },
		]);
	});

	it('has the OHLC line and no group on a bar without records', () => {
		const empty = barTooltipOf('fxeth', BAR, 15, OHLC, []);
		expect(empty.groups).toEqual([]);
		expect(empty.total).toBe(0);
		expect(empty.ohlc).toEqual(OHLC);
	});
});
