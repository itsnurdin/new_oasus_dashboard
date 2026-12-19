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

describe('isGreyRow with a zone', () => {
	const noPre = createPrezoneIndex([]);

	it('Zone 1 default: a Prezone-clock row of a chart without a Prezone detection is grey', () => {
		const row = { time: '2026-09-08 18:00', day: '2026-09-09', phase: null };
		expect(isGreyRow(noPre, 'peth', row)).toBe(true);
		expect(isGreyRow(noPre, 'peth', row, 'Zone 1')).toBe(true);
	});

	it('Zone 2: 18:00 is the dead window (not Prezone, not grey); 23:30 is a grey Prezone row', () => {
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

	it('keeps the kind prefix and the grey text; an unconfigured zone or the dead window names no zone', () => {
		expect(pipelineTag('tail', false, '2026-09-09 08:00', { zone: 'Zone 2' })).toBe(
			'tail · Postzone',
		);
		expect(pipelineTag('carry', true, '2026-09-09 03:00', { zone: 'Zone 2' })).toBe(
			'carry · not in Prezone yet',
		);
		expect(pipelineTag('', false, '2026-09-08 20:00', { zone: 'Zone 2' })).toBe('');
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

	it('the crosshair label (trading-day name) is shared by every zone', () => {
		expect(chartTimeLabel(toChartTime('2026-09-08 23:00:00') as number)).toBe(
			'2026-09-08 23:00 ET · 8-9 Sep',
		);
	});
});

describe('rangeGapOf with a zone', () => {
	it('Zone 1 default and explicit: the window is [from-1 17:00, to 16:59] (golden)', () => {
		const a = rangeGapOf('fxeth', '2026-10-17', '2026-10-17');
		expect(a).not.toBeNull();
		expect(rangeGapOf('fxeth', '2026-10-17', '2026-10-17', 'Zone 1')?.note).toBe(a?.note);
		expect(a?.note).toContain('2026-10-16 17:00 ET -> 2026-10-17 16:59 ET');
	});

	it('Zone 2: the window starts at 23:00 of the day before', () => {
		const note = rangeGapOf('fxeth', '2026-10-17', '2026-10-17', 'Zone 2')?.note;
		expect(note).toContain('2026-10-16 23:00 ET -> 2026-10-17 16:59 ET');
	});

	it('Zone 2: a hole that ends before 23:00 of the day before does not overlap the day', () => {
		// aeth hole 24 Oct 21:00-21:59 lies in the Zone 2 dead window of TD 25 Oct (17:00-22:59 of the 24th)
		expect(rangeGapOf('aeth', '2026-10-25', '2026-10-25')).not.toBeNull();
		expect(rangeGapOf('aeth', '2026-10-25', '2026-10-25', 'Zone 2')).toBeNull();
	});

	it('an unconfigured zone claims no hole', () => {
		expect(rangeGapOf('fxeth', '2026-10-17', '2026-10-17', 'Zone 9')).toBeNull();
	});
});
