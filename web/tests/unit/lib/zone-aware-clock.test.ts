import { describe, expect, it } from 'vitest';
import { bucketChartTime, chartTimeLabel, toChartTime } from '@/lib/chart-view/time-axis';
import { rangeGapOf } from '@/lib/data-gaps';
import { pipelineTag } from '@/lib/pipeline-columns';
import { clockInPrezone, createPrezoneIndex, isGreyRow } from '@/lib/prezone-grey';

/**
 * D-e: the Pre/Post grey rule, pipelineTag, clockInPrezone, the time-axis day start, the data-gap window and the candle
 * bucket origin take the zone through the registry; Zone 1 is the unchanged default argument.
 */
const secondsOf = (y: number, mo: number, d: number, h: number, mi: number) =>
	Date.UTC(y, mo - 1, d, h, mi) / 1000;

describe('clockInPrezone(time, zone)', () => {
	it.each([
		['2026-09-08 16:59', false],
		['2026-09-08 17:00', true],
		['2026-09-08 22:59', true],
		['2026-09-08 23:00', true],
		['2026-09-09 00:59', true],
		['2026-09-09 01:00', false],
		['2026-09-09 06:59', false],
		['2026-09-09 07:00', false],
	])('Zone 1 (default and explicit): %s -> %s', (time, expected) => {
		expect(clockInPrezone(time)).toBe(expected);
		expect(clockInPrezone(time, 'Zone 1')).toBe(expected);
		expect(clockInPrezone(time, undefined)).toBe(expected);
	});

	it.each([
		['2026-09-08 16:59', false],
		['2026-09-08 23:00', true],
		['2026-09-09 00:59', true],
		['2026-09-09 01:00', true],
		['2026-09-09 06:59', true],
		['2026-09-09 07:00', false],
		['2026-09-09 16:59', false],
	])('Zone 2 (23:00-06:59): %s -> %s', (time, expected) => {
		expect(clockInPrezone(time, 'Zone 2')).toBe(expected);
	});

	it('an unconfigured zone has no Prezone (never the Zone 1 split)', () => {
		expect(clockInPrezone('2026-09-08 18:00', 'Zone 9')).toBe(false);
		expect(clockInPrezone('2026-09-09 00:30', 'Zone 9')).toBe(false);
	});
});

describe('createPrezoneIndex with a zone (D-56)', () => {
	const record = (clock: string) => ({
		chart: 'peth' as const,
		timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
		detectionZone: 'Prezone',
	});
	it('keys the first Prezone detection by the trading day of the zone', () => {
		// 05:10 of 23 Dec: day 23 Dec in every zone; 23:10 of 22 Dec: day 23 Dec in Zone 1 and Zone 2, 22 Dec in Zone 3.
		const rows = [record('2026-12-23 05:10'), record('2026-12-22 23:10')];
		expect(createPrezoneIndex(rows).firstPreDetection('2026-12-23', 'peth')).toBe(
			'2026-12-22 23:10',
		);
		expect(createPrezoneIndex(rows, 'Zone 3').firstPreDetection('2026-12-23', 'peth')).toBe(
			'2026-12-23 05:10',
		);
		expect(
			createPrezoneIndex(rows, 'Zone 9').firstPreDetection('2026-12-23', 'peth'),
		).toBeNull();
	});
});

describe('isGreyRow with a zone', () => {
	const noPre = createPrezoneIndex([]);

	it('Zone 1 default: a Prezone-clock row of a chart without a Prezone detection is grey', () => {
		const row = { time: '2026-09-08 18:00', day: '2026-09-09', phase: null };
		expect(isGreyRow(noPre, 'peth', row)).toBe(true);
		expect(isGreyRow(noPre, 'peth', row, 'Zone 1')).toBe(true);
	});

	it('Zone 2: 18:00 is the extra time (Postzone, not grey); 23:30 is a grey Prezone row', () => {
		expect(
			isGreyRow(
				noPre,
				'peth',
				{ time: '2026-09-08 18:00', day: '2026-09-09', phase: null },
				'Zone 2',
			),
		).toBe(false);
		expect(
			isGreyRow(
				noPre,
				'peth',
				{ time: '2026-09-08 23:30', day: '2026-09-09', phase: null },
				'Zone 2',
			),
		).toBe(true);
	});

	it('Zone 2: 03:00 is Prezone (grey while no Prezone detection), 07:00 is Postzone (never grey)', () => {
		const at = (time: string) => ({ time, day: '2026-09-09', phase: null });
		expect(isGreyRow(noPre, 'peth', at('2026-09-09 03:00'), 'Zone 2')).toBe(true);
		expect(isGreyRow(noPre, 'peth', at('2026-09-09 03:00'), 'Zone 1')).toBe(false);
		expect(isGreyRow(noPre, 'peth', at('2026-09-09 07:00'), 'Zone 2')).toBe(false);
	});

	it('Zone 2: a Prezone detection before the row clears the grey; before it the row stays grey', () => {
		const index = createPrezoneIndex([
			{ chart: 'peth', timestamp: '2026-09-09T02:00:00+00:00', detectionZone: 'Prezone' },
		]);
		const at = (time: string) => ({ time, day: '2026-09-09', phase: null });
		expect(isGreyRow(index, 'peth', at('2026-09-09 01:00'), 'Zone 2')).toBe(true);
		expect(isGreyRow(index, 'peth', at('2026-09-09 02:00'), 'Zone 2')).toBe(false);
	});

	it('Zone 2: a tail row in the Prezone clock is grey, outside it is not', () => {
		expect(
			isGreyRow(
				noPre,
				'peth',
				{ time: '2026-09-09 04:00', day: '2026-09-09', phase: 'after' },
				'Zone 2',
			),
		).toBe(true);
		expect(
			isGreyRow(
				noPre,
				'peth',
				{ time: '2026-09-09 08:00', day: '2026-09-09', phase: 'after' },
				'Zone 2',
			),
		).toBe(false);
	});
});

describe('pipelineTag with a zone', () => {
	it.each([
		['2026-09-08 17:00', 'Prezone'],
		['2026-09-09 00:59', 'Prezone'],
		['2026-09-09 01:00', 'Postzone'],
		['2026-09-08 16:59', 'Postzone'],
	])('Zone 1 golden (default and explicit) %s -> %s', (time, zone) => {
		expect(pipelineTag('', false, time)).toBe(zone);
		expect(pipelineTag('', false, time, { zone: 'Zone 1' })).toBe(zone);
		expect(pipelineTag('', false, time, { compact: true })).toBe(zone);
	});

	it.each([
		['2026-09-08 23:00', 'Prezone'],
		['2026-09-09 01:00', 'Prezone'],
		['2026-09-09 06:59', 'Prezone'],
		['2026-09-09 07:00', 'Postzone'],
		['2026-09-09 16:59', 'Postzone'],
	])('Zone 2 %s -> %s', (time, zone) => {
		expect(pipelineTag('', false, time, { zone: 'Zone 2' })).toBe(zone);
	});

	it('keeps the kind prefix and the grey text; an unconfigured zone names no zone', () => {
		expect(pipelineTag('tail', false, '2026-09-09 08:00', { zone: 'Zone 2' })).toBe(
			'tail · Postzone',
		);
		expect(pipelineTag('carry', true, '2026-09-09 03:00', { zone: 'Zone 2' })).toBe(
			'carry · not in Prezone yet',
		);
		// D-56: 17:00-22:59 is the extra time of Zone 2, a Postzone clock (it was a dead window without a name).
		expect(pipelineTag('', false, '2026-09-08 20:00', { zone: 'Zone 2' })).toBe('Postzone');
		expect(pipelineTag('', false, '2026-09-08 04:59', { zone: 'Zone 3' })).toBe('Postzone');
		expect(pipelineTag('', false, '2026-09-08 05:00', { zone: 'Zone 3' })).toBe('Prezone');
		expect(pipelineTag('tail', false, '2026-09-09 03:00', { zone: 'Zone 9' })).toBe('tail');
	});
});

describe('time axis with a zone', () => {
	const t = toChartTime('2026-09-08 12:37:00') as number;

	it('Zone 1 default and explicit keep the 17:00 origin (goldens)', () => {
		for (const zone of [undefined, 'Zone 1']) {
			expect(bucketChartTime(t, 240, zone)).toBe(secondsOf(2026, 9, 8, 9, 0));
			expect(bucketChartTime(t, 15, zone)).toBe(secondsOf(2026, 9, 8, 12, 30));
			expect(bucketChartTime(toChartTime('2026-09-08 16:59:00') as number, 240, zone)).toBe(
				secondsOf(2026, 9, 8, 13, 0),
			);
		}
	});

	it('Zone 2 aligns tf=240 to the 23:00 day start (23, 03, 07, 11, 15)', () => {
		expect(bucketChartTime(t, 240, 'Zone 2')).toBe(secondsOf(2026, 9, 8, 11, 0));
		expect(bucketChartTime(toChartTime('2026-09-08 07:00:00') as number, 240, 'Zone 2')).toBe(
			secondsOf(2026, 9, 8, 7, 0),
		);
		expect(bucketChartTime(toChartTime('2026-09-08 06:59:00') as number, 240, 'Zone 2')).toBe(
			secondsOf(2026, 9, 8, 3, 0),
		);
		expect(bucketChartTime(toChartTime('2026-09-08 23:00:00') as number, 240, 'Zone 2')).toBe(
			secondsOf(2026, 9, 8, 23, 0),
		);
		expect(bucketChartTime(toChartTime('2026-09-08 16:59:00') as number, 240, 'Zone 2')).toBe(
			secondsOf(2026, 9, 8, 15, 0),
		);
	});

	it('tf=15 buckets are the same in every zone (a day start on a 15 minute boundary)', () => {
		expect(bucketChartTime(t, 15, 'Zone 2')).toBe(secondsOf(2026, 9, 8, 12, 30));
	});

	it('an unconfigured zone has no day start: bars align to the clock midnight', () => {
		expect(bucketChartTime(t, 240, 'Zone 9')).toBe(secondsOf(2026, 9, 8, 12, 0));
	});

	it('the crosshair label names the trading day of the zone (D-56)', () => {
		expect(chartTimeLabel(toChartTime('2026-09-08 23:00:00') as number)).toBe(
			'2026-09-08 23:00 ET · 8-9 Sep',
		);
		const late = toChartTime('2026-09-08 22:59:00') as number;
		expect(chartTimeLabel(late, 'Zone 2')).toBe('2026-09-08 22:59 ET · 7-8 Sep');
		expect(chartTimeLabel(late, 'Zone 3')).toBe('2026-09-08 22:59 ET · 8 Sep');
		expect(chartTimeLabel(late, 'Zone 9')).toBe('2026-09-08 22:59 ET');
	});
});

describe('rangeGapOf with a zone', () => {
	it('Zone 1 default and explicit: the window is [from-1 17:00, to 16:59] (golden)', () => {
		const a = rangeGapOf('fxeth', '2026-10-17', '2026-10-17');
		expect(a).not.toBeNull();
		expect(rangeGapOf('fxeth', '2026-10-17', '2026-10-17', 'Zone 1')?.note).toBe(a?.note);
		expect(a?.note).toContain('2026-10-16 17:00 ET -> 2026-10-17 16:59 ET');
	});

	it('Zone 2: the window is 23:00 of the day before to 22:59 (D-56, it ended at 16:59)', () => {
		const note = rangeGapOf('fxeth', '2026-10-17', '2026-10-17', 'Zone 2')?.note;
		expect(note).toContain('2026-10-16 23:00 ET -> 2026-10-17 22:59 ET');
	});

	it('Zone 2: a hole that ends before 23:00 of the day before does not overlap the day', () => {
		// aeth hole 24 Oct 21:00-21:59: Zone 1 day 25 Oct, Zone 2 extra time of day 24 Oct (D-56)
		expect(rangeGapOf('aeth', '2026-10-25', '2026-10-25')).not.toBeNull();
		expect(rangeGapOf('aeth', '2026-10-25', '2026-10-25', 'Zone 2')).toBeNull();
		expect(rangeGapOf('aeth', '2026-10-24', '2026-10-24', 'Zone 2')?.note).toContain(
			'aeth · 23-24 Oct · 2026-10-23 23:00 ET -> 2026-10-24 22:59 ET',
		);
	});

	it('Zone 3: the window is 05:00 of the day to 04:59 of the next date', () => {
		expect(rangeGapOf('aeth', '2026-10-24', '2026-10-24', 'Zone 3')?.note).toContain(
			'aeth · 24 Oct · 2026-10-24 05:00 ET -> 2026-10-25 04:59 ET',
		);
		expect(rangeGapOf('aeth', '2026-10-25', '2026-10-25', 'Zone 3')).toBeNull();
	});

	it('an unconfigured zone claims no hole', () => {
		expect(rangeGapOf('fxeth', '2026-10-17', '2026-10-17', 'Zone 9')).toBeNull();
	});
});
