// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { buildSetStoryCsv } from '@/app/(dashboard)/set-story/_lib/csv';
import { contextRefOf } from '@/app/(dashboard)/set-story/_lib/view-model';
import { BasisCard, zoneBasisText } from '@/app/(dashboard)/setting/_components/basis-card';
import { dayStatusesOf } from '@/app/(dashboard)/single-story/_lib/status-header';
import { TradingRangeFilter } from '@/components/layout/range-filter';
import { tradingDayText } from '@/components/trading-day-picker';
import { latestActivity } from '@/lib/desk-summary';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts, toTradingDayOptions } from '@/services/sst/mappers';

/** D-56: every text that names a trading day names it as in its zone ('22-23 Dec', Zone 3 '23 Dec'). */
afterEach(cleanup);

const D = '2026-12-23';
/** 02:30 of 24 Dec: day 24 Dec in Zone 1 and Zone 2, the extra time of 23 Dec in Zone 3. */
const late = {
	id: 1,
	timestamp: '2026-12-24T02:30:00+00:00',
	date: '2026-12-24',
	story_action: 'FSP',
	type: null,
	detection_zone: null,
	status: 'None',
	pips: null,
	aq_num: null,
	aq_type: null,
	action: null,
	glossary: [],
} as unknown as SstRecord;
const charts = toSetStoryCharts({
	data: [{ pair: 'poly-ethusd', status: 'None', records: [late] }],
} as never);

describe('day names per zone', () => {
	it('range filter, day picker and day options', () => {
		render(
			<TradingRangeFilter
				range={{ start: D, end: D }}
				bounds={{ min: '2026-12-01', max: '2026-12-31' }}
				onChange={() => {}}
				zone="Zone 3"
			/>,
		);
		expect(screen.getByText('23 Dec')).toBeTruthy();
		expect(screen.queryByText('22-23 Dec')).toBeNull();
		expect(tradingDayText(D)).toBe('22-23 Dec · 2026-12-23');
		expect(tradingDayText(D, 'Zone 3')).toBe('23 Dec · 2026-12-23');
		const labels = (zone?: string) =>
			toTradingDayOptions({ dates: [D] } as never, undefined, zone).map((o) => o.label);
		expect(labels()).toEqual(['22-23 Dec']);
		expect(labels('Zone 2')).toEqual(['22-23 Dec']);
		expect(labels('Zone 3')).toEqual(['23 Dec']);
	});

	it('the context ref of a record names chart, day and minute; 02:30 is still 23 Dec in Zone 3', () => {
		expect(contextRefOf('peth', D, late, 'Zone 3')).toMatchObject({
			day: D,
			dayLabel: '23 Dec',
		});
		expect(contextRefOf('peth', D, late, 'Zone 3').text).toMatch(
			/^peth · 23 Dec · .* · Zone 3$/,
		);
		expect(contextRefOf('peth', D, late)).toMatchObject({ day: '2026-12-24' });
		// An unconfigured zone keeps the page day the API served the record on.
		expect(contextRefOf('peth', D, late, 'Zone 9')).toMatchObject({ day: D, dayLabel: D });
	});

	it('CSV label and desk activity', () => {
		const visible = charts.map((entry) => ({ entry, records: entry.records }));
		expect(buildSetStoryCsv(visible, D)).toContain(',22-23 Dec,');
		expect(buildSetStoryCsv(visible, D, 'Zone 3')).toContain(',23 Dec,');
		expect(JSON.stringify(latestActivity(charts))).toContain('23-24 Dec · ');
		expect(JSON.stringify(latestActivity(charts, 'Zone 3'))).toContain(
			'peth · 23 Dec · 2026-12-24 02:30 ET',
		);
		expect(JSON.stringify(latestActivity(charts, 'Zone 9'))).not.toContain('Dec · ');
	});
});

describe('Single Story day status in Zone 3', () => {
	const row = (time: string, action = '') => ({ id: time, cells: { time, action } });
	const statusOf = (zone?: string) =>
		dayStatusesOf({
			chart: 'peth',
			days: [D],
			rows: [row('2026-12-23 09:00:00', 'RMS'), row('2026-12-24 04:58:00', 'RMS')],
			live: undefined,
			zone,
		})[0];

	it('reads the newest row of 05:00 D .. 04:59 D+1 and names the single date', () => {
		const status = statusOf('Zone 3');
		expect(status?.label).toBe('23 Dec');
		expect(status?.detection?.text).toBe('04:58 ET');
		expect(status?.detection?.full).toBe('2026-12-24 04:58 ET');
		expect(statusOf()?.detection?.full).toBe('2026-12-23 09:00 ET');
	});

	it('names a data hole that touches the zone window', () => {
		const hole = dayStatusesOf({
			chart: 'aeth',
			days: ['2026-10-24'],
			rows: [],
			live: undefined,
			zone: 'Zone 3',
		})[0];
		expect(hole?.title).toContain('2026-10-24 21:00');
	});
});

describe('Setting, time basis', () => {
	it('states three phases for each of the eight zones and names no dead window', () => {
		render(<BasisCard />);
		const lines = [...document.querySelectorAll('[data-slot="basis-zone"]')].map(
			(node) => node.textContent,
		);
		expect(lines).toEqual(
			[
				'Zone 0',
				'Zone 0.5',
				'Zone 1',
				'Zone 1.5',
				'Zone 2',
				'Zone 2.5',
				'Zone 3',
				'Zone 3.5',
			].map(zoneBasisText),
		);
		expect(lines[4]).toBe(
			'Zone 2: Prezone 23:00-06:59 ET (starts the evening before), Postzone (real execute) 07:00-17:00 ET, extra time 17:01-22:59 ET (still Postzone). Trading day 2026-12-23 is named 22-23 Dec.',
		);
		expect(lines[6]).toContain('Prezone 05:00-12:59 ET (starts on the day itself)');
		expect(lines[6]).toContain('is named 23 Dec.');
		expect(document.body.textContent).not.toMatch(/dead window/i);
	});
});
