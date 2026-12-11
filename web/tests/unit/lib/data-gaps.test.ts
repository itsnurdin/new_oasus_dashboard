import { describe, expect, it } from 'vitest';
import {
	DATA_GAP_ANCHORS,
	DATA_GAP_CAUSES,
	DATA_GAP_DST_REASON,
	DATA_GAP_MIN_MINUTES,
	DATA_GAP_SOURCE,
	DATA_GAPS,
	dataGapNote,
	gapMarkOfRecord,
	gapOfInstant,
	gapsOfInterval,
	rangeGapOf,
} from '@/lib/data-gaps';

/** D39: documented candle holes of the Oct 2026 archive (GAPS.csv, runs of >= 30 missing minutes), display only. */
const row = (chart: string, start: string) =>
	DATA_GAPS.find((gap) => gap.chart === chart && gap.start === start);

const OCT_GAPS = () => DATA_GAPS.filter((gap) => gap.cause !== 'us_dst_change_cold_start');
const DST_GAPS = () => DATA_GAPS.filter((gap) => gap.cause === 'us_dst_change_cold_start');

describe('DATA_GAPS (pinned to GAPS.csv)', () => {
	it('holds the six fx rows and the two amarkets rows of Oct, nothing else of Oct', () => {
		expect(OCT_GAPS().map((gap) => [gap.chart, gap.start, gap.end, gap.minutes])).toEqual([
			['fxeth', '2026-10-02 17:00', '2026-10-04 16:59', 2880],
			['fxbtc', '2026-10-02 17:00', '2026-10-04 16:59', 2880],
			['fxeth', '2026-10-09 17:00', '2026-10-11 16:59', 2880],
			['fxbtc', '2026-10-09 17:00', '2026-10-11 16:59', 2880],
			['fxeth', '2026-10-16 17:00', '2026-10-17 06:33', 814],
			['fxbtc', '2026-10-16 17:00', '2026-10-17 06:33', 814],
			['aeth', '2026-10-24 21:00', '2026-10-24 21:59', 60],
			['abtc', '2026-10-24 21:00', '2026-10-24 21:59', 60],
		]);
		expect(OCT_GAPS().filter((gap) => gap.chart.startsWith('fx'))).toHaveLength(6);
	});

	it('D50: TD 11-01 (31 Oct 17:00 .. 1 Nov 16:59 ET, 25 h = 1500 minutes) is a hole of every one of the six charts', () => {
		expect(DST_GAPS().map((gap) => [gap.chart, gap.start, gap.end, gap.minutes])).toEqual(
			['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'].map((chart) => [
				chart,
				'2026-10-31 17:00',
				'2026-11-01 16:59',
				1500,
			]),
		);
		expect(DATA_GAPS.slice(-6)).toEqual(DST_GAPS());
	});

	it('uses exactly the four documented cause codes', () => {
		expect([...new Set(DATA_GAPS.map((gap) => gap.cause))].sort()).toEqual([
			'amarkets_eu_dst_repeated_hour',
			'fx_history_boundary_hole',
			'fx_server_history_weekend_closed',
			'us_dst_change_cold_start',
		]);
		expect([...DATA_GAP_CAUSES].sort()).toEqual([
			'amarkets_eu_dst_repeated_hour',
			'fx_history_boundary_hole',
			'fx_server_history_weekend_closed',
			'us_dst_change_cold_start',
		]);
		expect(row('fxeth', '2026-10-16 17:00')?.cause).toBe('fx_history_boundary_hole');
		expect(row('fxbtc', '2026-10-09 17:00')?.cause).toBe('fx_server_history_weekend_closed');
		expect(row('aeth', '2026-10-24 21:00')?.cause).toBe('amarkets_eu_dst_repeated_hour');
	});

	it('keeps the minutes consistent with the clocks (end minute inclusive), >= 30 minutes each', () => {
		expect(DATA_GAP_MIN_MINUTES).toBe(30);
		for (const gap of DATA_GAPS) {
			const at = (clock: string) => Date.parse(`${clock.replace(' ', 'T')}:00Z`);
			// The wall clock of the US DST change day repeats one hour: 1500 real minutes on a 1440-minute wall-clock span.
			const repeatedHour = gap.cause === 'us_dst_change_cold_start' ? 60 : 0;
			expect((at(gap.end) - at(gap.start)) / 60_000 + 1 + repeatedHour).toBe(gap.minutes);
			expect(gap.minutes).toBeGreaterThanOrEqual(DATA_GAP_MIN_MINUTES);
		}
	});

	it('cites the hub archive by a repo-relative path, no machine path (R17)', () => {
		expect(DATA_GAP_SOURCE).toBe(
			'../new_main_crypto/data_source/oct_2026/GAPS.csv (README.md next to it)',
		);
		expect(DATA_GAP_SOURCE).not.toMatch(/^\/|[A-Za-z]:\\|\/Users\//);
	});

	it('is frozen: the constant cannot be changed at run time', () => {
		expect(Object.isFrozen(DATA_GAPS)).toBe(true);
		expect(DATA_GAPS.every((gap) => Object.isFrozen(gap))).toBe(true);
		expect(Object.isFrozen(DATA_GAP_ANCHORS)).toBe(true);
	});
});

describe('gapOfInstant', () => {
	it('D50: finds the TD 11-01 hole on every chart for its first, an inner and its last minute, not around it', () => {
		for (const chart of ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc']) {
			expect(gapOfInstant(chart, '2026-10-31 17:00')?.cause).toBe('us_dst_change_cold_start');
			expect(gapOfInstant(chart, '2026-11-01 01:30:00')?.minutes).toBe(1500);
			expect(gapOfInstant(chart, '2026-11-01 16:59:59')?.end).toBe('2026-11-01 16:59');
			expect(gapOfInstant(chart, '2026-10-31 16:59')).toBeNull();
			expect(gapOfInstant(chart, '2026-11-01 17:00')).toBeNull();
		}
	});

	it('finds the hole for the first, an inner and the last missing minute (both ends inclusive)', () => {
		expect(gapOfInstant('fxeth', '2026-10-16 17:00')?.end).toBe('2026-10-17 06:33');
		expect(gapOfInstant('fxeth', '2026-10-17 02:00:30')?.start).toBe('2026-10-16 17:00');
		expect(gapOfInstant('fxeth', '2026-10-17 06:33:59')?.minutes).toBe(814);
	});

	it('is null a minute before and a minute after the hole', () => {
		expect(gapOfInstant('fxeth', '2026-10-16 16:59')).toBeNull();
		expect(gapOfInstant('fxeth', '2026-10-17 06:34')).toBeNull();
		expect(gapOfInstant('fxbtc', '2026-10-04 17:00')).toBeNull();
		expect(gapOfInstant('fxbtc', '2026-10-04 16:59')?.minutes).toBe(2880);
	});

	it('accepts the T separator and ignores other charts and Sept rows', () => {
		expect(gapOfInstant('fxeth', '2026-10-16T20:00:00')?.cause).toBe(
			'fx_history_boundary_hole',
		);
		expect(gapOfInstant('peth', '2026-10-16 20:00')).toBeNull();
		expect(gapOfInstant('pbtc', '2026-10-03 12:00')).toBeNull();
		expect(gapOfInstant('fxeth', '2026-09-26 20:00')).toBeNull();
		expect(gapOfInstant('aeth', '2026-10-16 20:00')).toBeNull();
		expect(gapOfInstant('fxeth', 'not a clock')).toBeNull();
	});
});

describe('gapsOfInterval', () => {
	it('finds the hole an MC spans (fxeth 9b6b902a 16 Oct 08:38 -> MCEND 17 Oct 06:55)', () => {
		const hit = gapsOfInterval('fxeth', '2026-10-16 08:38:00', '2026-10-17 06:55:00');
		expect(hit.map((gap) => gap.cause)).toEqual(['fx_history_boundary_hole']);
	});

	it('an MC ending a minute before the hole is not affected; ending at the hole start it is', () => {
		expect(gapsOfInterval('fxeth', '2026-10-16 08:38', '2026-10-16 16:59')).toEqual([]);
		expect(gapsOfInterval('fxeth', '2026-10-16 08:38', '2026-10-16 17:00')).toHaveLength(1);
	});

	it('an MC starting at the last missing minute is affected, one minute later it is not', () => {
		expect(gapsOfInterval('fxeth', '2026-10-17 06:33', '2026-10-17 06:55')).toHaveLength(1);
		expect(gapsOfInterval('fxeth', '2026-10-17 06:34', '2026-10-17 06:55')).toEqual([]);
	});

	it('returns every hole of a long MC, in time order', () => {
		const hit = gapsOfInterval('fxbtc', '2026-10-01 10:00', '2026-10-12 10:00');
		expect(hit.map((gap) => gap.start)).toEqual(['2026-10-02 17:00', '2026-10-09 17:00']);
	});

	it('the weekend MCs of the brief are affected (fxeth ca2d34dc, fxbtc dc048ef6)', () => {
		expect(gapsOfInterval('fxeth', '2026-10-02 15:15', '2026-10-04 21:14')).toHaveLength(1);
		expect(gapsOfInterval('fxbtc', '2026-10-09 14:58', '2026-10-11 22:33')).toHaveLength(1);
	});

	it('other charts and Sept MCs are not affected; a bad clock gives nothing', () => {
		expect(gapsOfInterval('peth', '2026-10-02 15:15', '2026-10-04 21:14')).toEqual([]);
		expect(gapsOfInterval('fxeth', '2026-09-25 15:15', '2026-09-28 21:14')).toEqual([]);
		expect(gapsOfInterval('fxeth', '', '2026-10-04 21:14')).toEqual([]);
		expect(gapsOfInterval('fxeth', '2026-10-04 21:14', '2026-10-02 15:15')).toEqual([]);
	});
});

describe('dataGapNote (title and screen-reader text, verbatim)', () => {
	it('says the D39 rule, then the context of the row', () => {
		const gap = row('fxeth', '2026-10-16 17:00');
		if (!gap) throw new Error('hole missing');
		expect(dataGapNote('fxeth', gap, '2026-10-16 08:38')).toBe(
			'display rule D39: candle data of fxeth is missing from 2026-10-16 17:00 to 2026-10-17 06:33 ET (814 minutes, fx_history_boundary_hole); this MC spans the gap, so its length and end are an artefact of the archive, not market behaviour. fxeth · 15-16 Oct · 2026-10-16 08:38 ET',
		);
	});

	it('names the trading day of the context clock', () => {
		const gap = row('fxbtc', '2026-10-09 17:00');
		if (!gap) throw new Error('hole missing');
		expect(dataGapNote('fxbtc', gap, '2026-10-10 12:00:30')).toContain(
			'fxbtc · 9-10 Oct · 2026-10-10 12:00 ET',
		);
	});
});

describe('gapMarkOfRecord (Set Story rows)', () => {
	it('marks a row whose minute lies inside a hole', () => {
		const mark = gapMarkOfRecord('fxeth', '2026-10-17 03:00', 'xPip');
		expect(mark?.role).toBe('in-gap');
		expect(mark?.gap.cause).toBe('fx_history_boundary_hole');
		expect(mark?.note).toContain('display rule D39: candle data of fxeth is missing from');
	});

	it('marks the operator case fxeth 16 Oct 09:43 Inversion-nP-1SP (the iSP opened inside the MC that spans the hole)', () => {
		const mark = gapMarkOfRecord('fxeth', '2026-10-16 09:43', 'Inversion-nP-1SP #Set=1');
		expect(mark?.role).toBe('isp-opened');
		expect(mark?.gap.start).toBe('2026-10-16 17:00');
		expect(mark?.note).toContain('fxeth · 15-16 Oct · 2026-10-16 09:43 ET');
	});

	it('marks the operator case fxeth 17 Oct 06:55 0SP pink cMCE (the close row of that MC, hardcoded to 06:55 by OA-INC-21 / migration 099)', () => {
		const mark = gapMarkOfRecord('fxeth', '2026-10-17 06:55', '0SP pink cMCE #Set=1');
		expect(mark?.role).toBe('mc-closed');
		expect(mark?.gap.start).toBe('2026-10-16 17:00');
		expect(mark?.note).toContain('fxeth · 16-17 Oct · 2026-10-17 06:55 ET');
	});

	it('no longer marks the minute the cMCE had before migration 099 (17 Oct 09:48)', () => {
		expect(gapMarkOfRecord('fxeth', '2026-10-17 09:48', '0SP pink cMCE #Set=1')).toBeNull();
	});

	it('pins the four anchors: chart, minute, role, hole, token, MC (each names ONE live sst record)', () => {
		expect(
			DATA_GAP_ANCHORS.map((entry) => [
				entry.chart,
				entry.minute,
				entry.role,
				entry.gapStart,
				entry.storyActionIncludes,
				entry.mcId,
			]),
		).toEqual([
			[
				'fxeth',
				'2026-10-16 09:43',
				'isp-opened',
				'2026-10-16 17:00',
				'Inversion-nP-1SP',
				'9b6b902a',
			],
			['fxeth', '2026-10-17 06:55', 'mc-closed', '2026-10-16 17:00', 'cMCE', '9b6b902a'],
			['fxeth', '2026-10-04 21:14', 'mc-closed', '2026-10-02 17:00', 'cMCE', 'ca2d34dc'],
			['fxbtc', '2026-10-11 22:33', 'mc-closed', '2026-10-09 17:00', 'cMCE', 'dc048ef6'],
		]);
	});

	it('marks the close rows of the two weekend MCs (fxeth 4 Oct 21:14, fxbtc 11 Oct 22:33)', () => {
		expect(gapMarkOfRecord('fxeth', '2026-10-04 21:14', '0SP pink cMCE')?.gap.start).toBe(
			'2026-10-02 17:00',
		);
		expect(gapMarkOfRecord('fxbtc', '2026-10-11 22:33', '0SP pink cMCE')?.gap.start).toBe(
			'2026-10-09 17:00',
		);
	});

	it('does not mark other rows of that minute, other minutes, other charts or Sept', () => {
		expect(gapMarkOfRecord('fxeth', '2026-10-16 09:43', 'nP-0SP AQH xPip')).toBeNull();
		expect(gapMarkOfRecord('fxeth', '2026-10-17 06:55', 'nP-0SP AQH xPip')).toBeNull();
		expect(gapMarkOfRecord('fxeth', '2026-10-16 09:44', 'Inversion-nP-1SP')).toBeNull();
		expect(gapMarkOfRecord('fxbtc', '2026-10-16 09:43', 'Inversion-nP-1SP')).toBeNull();
		expect(gapMarkOfRecord('peth', '2026-10-17 06:55', '0SP pink cMCE')).toBeNull();
		expect(gapMarkOfRecord('fxeth', '2026-09-17 06:55', '0SP pink cMCE')).toBeNull();
		expect(gapMarkOfRecord('fxeth', '2026-10-16 16:59', 'xPip')).toBeNull();
		expect(gapMarkOfRecord('fxeth', '2026-10-17 06:34', null)).toBeNull();
	});
});

describe('D50: the TD 11-01 hole (US DST change day, Nov data starts cold at TD 11-02)', () => {
	const REASON = 'no data: US DST change day, Nov data starts cold at TD 11-02';

	it('names its reason in one exported constant, ASCII, no machine path', () => {
		expect(DATA_GAP_DST_REASON).toBe(REASON);
	});

	it('rangeGapOf: TD 11-01 alone is wholly inside the hole, on every chart', () => {
		for (const chart of ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc']) {
			const hit = rangeGapOf(chart, '2026-11-01', '2026-11-01');
			expect(hit?.gaps.map((gap) => gap.cause)).toEqual(['us_dst_change_cold_start']);
		}
	});

	it('rangeGapOf: TD 10-31 and TD 11-02 are clean, a range that touches TD 11-01 is marked', () => {
		expect(rangeGapOf('peth', '2026-10-31', '2026-10-31')).toBeNull();
		expect(rangeGapOf('peth', '2026-11-02', '2026-11-02')).toBeNull();
		expect(rangeGapOf('peth', '2026-11-02', '2026-11-30')).toBeNull();
		expect(rangeGapOf('peth', '2026-10-31', '2026-11-02')?.gaps).toHaveLength(1);
		expect(rangeGapOf('peth', '2026-11-01', '2026-11-30')?.gaps).toHaveLength(1);
	});

	it('rangeGapOf: a reversed range or a bad day gives nothing', () => {
		expect(rangeGapOf('peth', '2026-11-02', '2026-11-01')).toBeNull();
		expect(rangeGapOf('peth', 'x', '2026-11-01')).toBeNull();
	});

	it('rangeGapOf: an Oct hole is found by the trading days it covers (fxeth weekend 3-4 Oct)', () => {
		expect(rangeGapOf('fxeth', '2026-10-03', '2026-10-03')?.gaps[0]?.cause).toBe(
			'fx_server_history_weekend_closed',
		);
		expect(rangeGapOf('peth', '2026-10-03', '2026-10-03')).toBeNull();
	});

	it('the note of an empty trading day says the reason, the hole and the context, verbatim', () => {
		const hit = rangeGapOf('pbtc', '2026-11-01', '2026-11-01');
		expect(hit?.note).toBe(
			`display rule D50: ${REASON}; candle data of pbtc is missing from 2026-10-31 17:00 to 2026-11-01 16:59 ET (1500 minutes, us_dst_change_cold_start). pbtc · 31 Oct-1 Nov · 2026-10-31 17:00 ET -> 2026-11-01 16:59 ET`,
		);
	});

	it('the note of a Set Story row or an MC inside the hole carries the same reason, not the "MC spans" text', () => {
		const mark = gapMarkOfRecord('fxeth', '2026-11-01 01:30', 'xPip');
		expect(mark?.role).toBe('in-gap');
		expect(mark?.note).toContain(`display rule D50: ${REASON}`);
		expect(mark?.note).not.toContain('this MC spans');
	});

	it('an Oct hole keeps its D39 text when the context is a trading day', () => {
		const hit = rangeGapOf('fxeth', '2026-10-17', '2026-10-17');
		expect(hit?.note).toContain('display rule D39: candle data of fxeth is missing from');
		expect(hit?.note).toContain('holds no stored minute inside the gap');
	});
});
