import { describe, expect, it } from 'vitest';
import {
	etOfIso,
	formatEtIso,
	formatEtIsoTime,
	LIVE_DELAYED_AFTER_S,
	LIVE_STALLED_AFTER_S,
	liveAgeText,
	liveChartPillsOf,
	liveCycleAlertsOf,
	liveFreshnessOf,
	liveSrPillsOf,
	openLiveDaysOutside,
} from '@/lib/live-day-status';
import type { SstLiveChart, SstLiveDay } from '@/types/sst';

/**
 * D54 (P3, D-43 page rules): freshness of a live trading day from `data_age_seconds` (neutral < 180 s, delayed
 * 180-600 s, stalled > 600 s), `final` / `final (incomplete: <charts>)` after close, and one pill per non-ok chart.
 * All times ET with offset label, read from the API's ISO-8601 ET strings (never converted, never labelled UTC).
 */
const ok = (chart: string, pair: string): SstLiveChart => ({
	chart,
	pair,
	state: 'ok',
	reason: null,
	lastBarEt: '2026-12-14T21:04:00-05:00',
	srAddedBelow: null,
	srAddedAbove: null,
});

const CHARTS: SstLiveChart[] = [
	ok('peth', 'poly-ethusd'),
	ok('pbtc', 'poly-btcusd'),
	{
		chart: 'fxeth',
		pair: 'fx-ethusd',
		state: 'down',
		reason: 'bridge timeout',
		lastBarEt: '2026-12-14T20:51:00-05:00',
		srAddedBelow: null,
		srAddedAbove: null,
	},
	{
		chart: 'fxbtc',
		pair: 'fx-btcusd',
		state: 'held_sr_edge',
		reason: 'SR edge hit 2026-12-14T19:12:00-05:00',
		lastBarEt: '2026-12-14T21:04:00-05:00',
		srAddedBelow: null,
		srAddedAbove: null,
	},
	ok('aeth', 'amarket-ethusd'),
	{
		chart: 'abtc',
		pair: 'amarket-btcusd',
		state: 'unknown',
		reason: null,
		lastBarEt: null,
		srAddedBelow: null,
		srAddedAbove: null,
	},
];

function day(overrides: Partial<SstLiveDay> = {}): SstLiveDay {
	return {
		tradingDay: '2026-12-15',
		runStatus: 'loading',
		isFinal: false,
		rowsServed: 14,
		rowsProvisional: 14,
		rowsWithdrawn: 1,
		lastCycleAtEt: '2026-12-14T21:05:31-05:00',
		lastClosedMinuteEt: '2026-12-14T21:04:00-05:00',
		coverageComplete: null,
		coverage: [],
		dataAgeSeconds: 29,
		outcome: 'ok',
		charts: CHARTS,
		alerts: [],
		...overrides,
	};
}

describe('ET with offset (D28)', () => {
	it('reads the wall clock and the offset of an ET ISO string as served', () => {
		expect(etOfIso('2026-12-14T21:05:31-05:00')).toEqual({
			date: '2026-12-14',
			time: '21:05',
			offset: '-05:00',
		});
		expect(formatEtIso('2026-07-14T09:01:00-04:00')).toBe('2026-07-14 09:01 ET (-04:00)');
		expect(formatEtIsoTime('2026-12-14T19:12:00-05:00')).toBe('19:12 ET');
		expect(etOfIso('not a time')).toBeNull();
		expect(formatEtIso(null)).toBe('none');
	});

	it('never writes the word UTC', () => {
		expect(formatEtIso('2026-12-14T21:05:31-05:00')).not.toMatch(/UTC/);
	});
});

describe('liveFreshnessOf', () => {
	it('open day: fresh below 180 s, delayed from 180 s to 600 s, stalled above 600 s', () => {
		expect(LIVE_DELAYED_AFTER_S).toBe(180);
		expect(LIVE_STALLED_AFTER_S).toBe(600);
		expect(liveFreshnessOf(day({ dataAgeSeconds: 0 })).state).toBe('fresh');
		expect(liveFreshnessOf(day({ dataAgeSeconds: 179 })).state).toBe('fresh');
		expect(liveFreshnessOf(day({ dataAgeSeconds: 180 })).state).toBe('delayed');
		expect(liveFreshnessOf(day({ dataAgeSeconds: 600 })).state).toBe('delayed');
		expect(liveFreshnessOf(day({ dataAgeSeconds: 601 })).state).toBe('stalled');
	});

	it('tones: fresh neutral, delayed warning (amber), stalled destructive (red)', () => {
		expect(liveFreshnessOf(day({ dataAgeSeconds: 29 }))).toMatchObject({
			text: 'fresh',
			tone: 'neutral',
		});
		expect(liveFreshnessOf(day({ dataAgeSeconds: 300 }))).toMatchObject({
			text: 'delayed',
			tone: 'warning',
		});
		expect(liveFreshnessOf(day({ dataAgeSeconds: 900 }))).toMatchObject({
			text: 'stalled',
			tone: 'destructive',
		});
	});

	it('no cycle recorded yet', () => {
		expect(liveFreshnessOf(day({ dataAgeSeconds: null }))).toMatchObject({
			state: 'no-cycle',
			text: 'no cycle yet',
		});
	});

	it('final after close; a non-ok coverage lists its charts by state in the warning tone', () => {
		expect(
			liveFreshnessOf(day({ isFinal: true, runStatus: 'complete', coverageComplete: true })),
		).toMatchObject({ state: 'final', text: 'final', tone: 'success' });
		const incomplete = liveFreshnessOf(
			day({
				isFinal: true,
				runStatus: 'complete',
				coverageComplete: false,
				coverage: [
					{ chart: 'peth', state: 'ok' },
					{ chart: 'pbtc', state: 'ok' },
					{ chart: 'fxeth', state: 'incomplete' },
					{ chart: 'fxbtc', state: 'held_sr_edge' },
					{ chart: 'aeth', state: 'ok' },
					{ chart: 'abtc', state: 'absent' },
				],
			}),
		);
		expect(incomplete).toMatchObject({
			state: 'final-incomplete',
			text: 'final (incomplete: fxeth; held: fxbtc; absent: abtc)',
			tone: 'warning',
		});
		expect(incomplete.detail).toBe('fxeth incomplete · fxbtc held_sr_edge · abtc absent');
	});

	it('Ledger F5: a complete coverage with held or absent charts is still the warning tone', () => {
		const partial = liveFreshnessOf(
			day({
				isFinal: true,
				runStatus: 'complete',
				coverageComplete: true,
				coverage: [
					{ chart: 'peth', state: 'held_sr_edge' },
					{ chart: 'pbtc', state: 'ok' },
					{ chart: 'fxeth', state: 'absent' },
					{ chart: 'fxbtc', state: 'absent' },
					{ chart: 'aeth', state: 'held_sr_edge' },
					{ chart: 'abtc', state: 'ok' },
				],
			}),
		);
		expect(partial).toMatchObject({
			state: 'final-partial',
			text: 'final (held: peth, aeth; absent: fxeth, fxbtc)',
			tone: 'warning',
		});
		expect(partial.detail).toBe(
			'peth held_sr_edge · fxeth absent · fxbtc absent · aeth held_sr_edge',
		);
	});

	it('a final day ignores the age (no false stalled after close)', () => {
		expect(
			liveFreshnessOf(day({ isFinal: true, coverageComplete: true, dataAgeSeconds: 99999 }))
				.state,
		).toBe('final');
	});
});

describe('liveAgeText', () => {
	it('seconds, minutes and hours', () => {
		expect(liveAgeText(29)).toBe('29 s');
		expect(liveAgeText(60)).toBe('1 min 0 s');
		expect(liveAgeText(605)).toBe('10 min 5 s');
		expect(liveAgeText(3725)).toBe('1 h 2 min');
	});
});

describe('liveChartPillsOf', () => {
	it('one pill per non-ok chart, in gsheet order, with chart + trading day + ET in the title', () => {
		const pills = liveChartPillsOf(day());
		expect(pills.map((pill) => pill.chart)).toEqual(['fxeth', 'fxbtc', 'abtc']);
		expect(pills[0]).toMatchObject({
			text: 'fxeth down (bridge timeout)',
			tone: 'destructive',
		});
		expect(pills[0].title).toBe(
			'fxeth · 14-15 Dec · down · bridge timeout · last bar 2026-12-14 20:51 ET (-05:00)',
		);
		expect(pills[1]).toMatchObject({
			text: 'fxbtc held: SR edge (from 2026-12-14 19:12 ET)',
			tone: 'warning',
		});
		expect(pills[2]).toMatchObject({ text: 'abtc unknown', tone: 'muted' });
		expect(pills[2].title).toBe('abtc · 14-15 Dec · unknown · last bar none');
	});

	it('B error, stale and an unknown token (shown verbatim)', () => {
		const charts: SstLiveChart[] = [
			{
				...CHARTS[0],
				state: 'held_b_error',
				reason: 'KeyError at 2026-12-14T18:03:00-05:00',
			},
			{ ...CHARTS[1], state: 'stale' },
			{ ...CHARTS[4], state: 'warmup' },
		];
		const pills = liveChartPillsOf(day({ charts }));
		expect(pills.map((pill) => pill.text)).toEqual([
			'peth held: B error (from 2026-12-14 18:03 ET)',
			'pbtc stale',
			'aeth warmup',
		]);
	});

	it('a held chart without a time in its reason has no time in the pill', () => {
		const charts: SstLiveChart[] = [{ ...CHARTS[0], state: 'held_sr_edge', reason: null }];
		expect(liveChartPillsOf(day({ charts }))[0].text).toBe('peth held: SR edge');
	});
});

describe('liveChartPillsOf reasons (LIVE-04, LIVE-05)', () => {
	it('a down chart shows its stored reason verbatim', () => {
		const charts: SstLiveChart[] = [{ ...CHARTS[2], reason: 'circuit_open' }];
		expect(liveChartPillsOf(day({ charts }))[0].text).toBe('fxeth down (circuit_open)');
	});

	it('a held chart whose reason is the first hit ET instant shows where the hold starts', () => {
		const charts: SstLiveChart[] = [
			{ ...CHARTS[0], state: 'held_sr_edge', reason: '2026-12-09T17:00:00-05:00' },
		];
		expect(liveChartPillsOf(day({ charts }))[0].text).toBe(
			'peth held: SR edge (from 2026-12-09 17:00 ET)',
		);
	});

	it('a held chart with a reason without an instant shows the reason verbatim', () => {
		const charts: SstLiveChart[] = [
			{ ...CHARTS[0], state: 'held_b_error', reason: 'KeyError: aq' },
		];
		expect(liveChartPillsOf(day({ charts }))[0].text).toBe('peth held: B error (KeyError: aq)');
	});
});

describe('liveSrPillsOf (D-44 SR pattern extension)', () => {
	it('one info pill per chart whose SR set was extended, in gsheet order', () => {
		const charts: SstLiveChart[] = [
			{ ...CHARTS[0], srAddedBelow: 9, srAddedAbove: 0 },
			{ ...CHARTS[1], srAddedBelow: 0, srAddedAbove: 0 },
			CHARTS[2],
			CHARTS[3],
			{ ...CHARTS[4], srAddedBelow: 9, srAddedAbove: 2 },
			{ ...CHARTS[5], srAddedBelow: 0, srAddedAbove: 1 },
		];
		const pills = liveSrPillsOf(day({ charts }));
		expect(pills.map((pill) => pill.text)).toEqual([
			'peth SR extended +9 below',
			'aeth SR extended +9 below, +2 above',
			'abtc SR extended +1 above',
		]);
		expect(pills.every((pill) => pill.tone === 'info')).toBe(true);
		expect(pills[0].title).toBe(
			'peth · 14-15 Dec · SR set extended by its edge pattern (D-44) · +9 below · +0 above',
		);
	});

	it('no pill when the worker reports nothing (older worker) or adds nothing', () => {
		expect(liveSrPillsOf(day())).toEqual([]);
	});
});

describe('page-level live strip helpers (LIVE-03, LIVE-06, LIVE-07)', () => {
	const ALERTS = [
		'ALERT fxeth: feed start -> down (circuit_open)',
		'ALERT peth: SR edge (D-33) at bar 0',
	];
	const open15 = day({ alerts: ALERTS });
	const open14 = day({ tradingDay: '2026-12-14', alerts: ALERTS });
	const final13 = day({
		tradingDay: '2026-12-13',
		isFinal: true,
		runStatus: 'complete',
		coverageComplete: true,
		alerts: ['ALERT TD 2026-12-13 finalized'],
	});

	it('the cycle alerts come once, from the newest open live day', () => {
		expect(liveCycleAlertsOf([open15, open14, final13])).toEqual({
			day: open15,
			alerts: ALERTS,
		});
	});

	it('final days carry no current-cycle alerts', () => {
		expect(liveCycleAlertsOf([final13])).toBeNull();
		expect(liveCycleAlertsOf([day({ alerts: [] }), final13])).toBeNull();
		expect(liveCycleAlertsOf([])).toBeNull();
	});

	it('with several open live days, the open days outside the range are listed', () => {
		expect(openLiveDaysOutside([open15, open14, final13], ['2026-12-15'])).toEqual([open14]);
		expect(openLiveDaysOutside([open15, open14], ['2026-12-14', '2026-12-15'])).toEqual([]);
	});

	it('one open live day is never listed outside the range', () => {
		expect(openLiveDaysOutside([open15, final13], ['2026-09-08'])).toEqual([]);
	});
});
