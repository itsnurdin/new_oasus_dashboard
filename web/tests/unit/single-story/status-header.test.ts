import { describe, expect, it } from 'vitest';
import {
	DETECTION_COLUMNS,
	dayStatusesOf,
	isDetectionRow,
	STATUS_TONE,
} from '@/app/(dashboard)/single-story/_lib/status-header';
import type { PipelineLiveStatus } from '@/types/pipeline';
import type { SstLiveChart, SstLiveDay } from '@/types/sst';

/**
 * D57 (v0.1.31): the Single Story status header. One status per shown trading day: latest detection (ET), latest
 * HLOC (ET) and a state pill. State machine (first match wins), pure, no clock read:
 * batch day: data gap (hole over the whole window, or hole + no row) > historical (a partial hole named in the reason);
 * final live day: final > final (<coverage state>);
 * open live day: pending (no cycle) > stalled > down > held > stale > other chart state > delayed > pending (no bar) > running;
 * a day above the release horizon that the live status does not list yet: pending.
 */
const OPEN = '2026-12-15';
const FINAL = '2026-12-14';

const chartOf = (over: Partial<SstLiveChart> = {}): SstLiveChart => ({
	chart: 'peth',
	pair: 'poly-ethusd',
	state: 'ok',
	reason: null,
	lastBarEt: '2026-12-14T21:04:00-05:00',
	srAddedBelow: 0,
	srAddedAbove: 0,
	...over,
});

const dayOf = (over: Partial<SstLiveDay> = {}): SstLiveDay => ({
	tradingDay: OPEN,
	runStatus: 'loading',
	isFinal: false,
	rowsServed: 2,
	rowsProvisional: 2,
	rowsWithdrawn: 0,
	lastCycleAtEt: '2026-12-14T21:05:31-05:00',
	lastClosedMinuteEt: '2026-12-14T21:04:00-05:00',
	coverageComplete: null,
	coverage: [],
	dataAgeSeconds: 29,
	outcome: null,
	charts: [chartOf()],
	alerts: [],
	...over,
});

const liveOf = (days: SstLiveDay[], horizonTd = '2026-11-30'): PipelineLiveStatus => ({
	servingEnabled: true,
	horizonTd,
	days,
	asOfEt: '2026-12-14T21:06:00-05:00',
});

const row = (time: string, over: Record<string, string> = {}) => ({
	id: time,
	cells: {
		time,
		crossnum: '',
		MR: '',
		MC_id: '',
		action: '',
		EntryType: '',
		ExitType: '',
		AQGTAtype: '',
		...over,
	},
});

const one = (args: Parameters<typeof dayStatusesOf>[0]) => {
	const [status] = dayStatusesOf(args);
	if (!status) throw new Error('no status');
	return status;
};

describe('isDetectionRow', () => {
	it('a row with any of crossnum, action, EntryType, ExitType, AQGTAtype is a detection', () => {
		expect(DETECTION_COLUMNS).toEqual([
			'crossnum',
			'action',
			'EntryType',
			'ExitType',
			'AQGTAtype',
		]);
		for (const column of DETECTION_COLUMNS) {
			expect(isDetectionRow(row('2026-09-08 10:00:00', { [column]: 'x' }).cells)).toBe(true);
		}
		// `nothing` is the stored action of a cross without an action: the cross is still a detection.
		expect(isDetectionRow(row('2026-09-08 10:00:00', { action: 'nothing' }).cells)).toBe(true);
	});

	it('a row with only context cells (MR, MC_id, route, AQnum) or whitespace is no detection', () => {
		expect(
			isDetectionRow(
				row('2026-09-08 10:00:00', { MR: '3', MC_id: 'm1', action: '  ' }).cells,
			),
		).toBe(false);
	});
});

describe('dayStatusesOf: batch day', () => {
	it('historical: latest detection and latest HLOC from the rows of the clock window, HH:MM ET', () => {
		const status = one({
			chart: 'peth',
			days: ['2026-09-08'],
			rows: [
				row('2026-09-07 18:00:00', { action: 'RMS' }),
				row('2026-09-08 10:15:00', { crossnum: 'n1stC' }),
				row('2026-09-08 16:40:00'),
				// next trading day (17:00 rolls), not this day
				row('2026-09-08 17:05:00', { action: 'RMS' }),
			],
			live: undefined,
		});
		expect(status.state).toBe('historical');
		expect(status.text).toBe('historical');
		expect(status.tone).toBe('muted');
		expect(status.label).toBe('7-8 Sep');
		expect(status.detection?.text).toBe('10:15 ET');
		expect(status.detection?.full).toBe('2026-09-08 10:15 ET');
		expect(status.hloc?.text).toBe('16:40 ET');
		expect(status.hloc?.source).toBe('rows');
		// A batch day reads no candle: the visible label says it is the newest row, not an HLOC bar.
		expect(status.hlocLabel).toBe('Latest row');
		expect(status.title).toBe(
			'peth · 7-8 Sep (2026-09-08) · historical · batch day (release rows) · latest detection 2026-09-08 10:15 ET · latest row 2026-09-08 16:40 ET (batch day: newest pipeline row, no candle read)',
		);
	});

	it('row order is not trusted and an unreadable time is skipped for the pick only', () => {
		const status = one({
			chart: 'peth',
			days: ['2026-09-08'],
			rows: [
				row('2026-09-08 11:00:00', { action: 'RMS' }),
				row('garbage', { action: 'RMS' }),
				row('2026-09-08 09:00:00', { action: 'RMS' }),
			],
			live: undefined,
		});
		expect(status.detection?.text).toBe('11:00 ET');
	});

	it('no row: detection and HLOC are null, the title says none', () => {
		const status = one({ chart: 'peth', days: ['2026-09-08'], rows: [], live: undefined });
		expect(status.detection).toBeNull();
		expect(status.hloc).toBeNull();
		expect(status.hlocLabel).toBe('Latest row');
		expect(status.title).toContain('latest detection none · latest row none');
	});

	it('data gap: a day inside a documented hole (TD 11-01, D50) uses the warning tone and the hole note', () => {
		const status = one({ chart: 'peth', days: ['2026-11-01'], rows: [], live: undefined });
		expect(status.state).toBe('data gap');
		expect(status.text).toBe('data gap');
		expect(status.tone).toBe('warning');
		expect(status.reason).toContain('US DST change day');
	});

	it('partial hole with rows (fxeth TD 10-17, 10-16 17:00..10-17 06:33): historical, the hole named in the reason', () => {
		const status = one({
			chart: 'fxeth',
			days: ['2026-10-17'],
			rows: [row('2026-10-17 06:55:00', { action: 'cMCE' }), row('2026-10-17 16:58:00')],
			live: undefined,
		});
		expect(status.state).toBe('historical');
		expect(status.tone).toBe('muted');
		expect(status.reason).toBe(
			'batch day (release rows); partial data gap: candle data of fxeth missing 2026-10-16 17:00 to 2026-10-17 06:33 ET (814 minutes, fx_history_boundary_hole)',
		);
		expect(status.reason).not.toContain('empty list');
		expect(status.title).toContain('partial data gap');
	});

	it('partial hole with rows (aeth TD 10-25, 10-24 21:00-21:59): historical, the hole named in the reason', () => {
		const status = one({
			chart: 'aeth',
			days: ['2026-10-25'],
			rows: [row('2026-10-25 10:00:00', { crossnum: 'n1stC' })],
			live: undefined,
		});
		expect(status.state).toBe('historical');
		expect(status.reason).toContain(
			'partial data gap: candle data of aeth missing 2026-10-24 21:00 to 2026-10-24 21:59 ET (60 minutes, amarkets_eu_dst_repeated_hour)',
		);
	});

	it('partial hole without any row of the day: data gap (the empty list is the artefact)', () => {
		const status = one({ chart: 'fxeth', days: ['2026-10-17'], rows: [], live: undefined });
		expect(status.state).toBe('data gap');
		expect(status.reason).toContain('empty list');
	});

	it('whole-day hole (fxeth weekend TD 10-03) is data gap even when a stray row is listed', () => {
		const status = one({
			chart: 'fxeth',
			days: ['2026-10-03'],
			rows: [row('2026-10-03 10:00:00')],
			live: undefined,
		});
		expect(status.state).toBe('data gap');
	});

	it('serving off: a day is historical even when the payload lists it (liveDaysOf drops it)', () => {
		const status = one({
			chart: 'peth',
			days: [OPEN],
			rows: [],
			live: { ...liveOf([dayOf()]), servingEnabled: false },
		});
		expect(status.state).toBe('historical');
	});
});

describe('dayStatusesOf: open live day', () => {
	const rows = [
		row('2026-12-14 18:02:00', { action: 'nothing' }),
		row('2026-12-14 19:15:00', { crossnum: '1xn' }),
		row('2026-12-14 20:30:00'),
	];

	it('running: fresh cycle, chart ok, a bar; HLOC = the chart last bar of the live status', () => {
		const status = one({ chart: 'peth', days: [OPEN], rows, live: liveOf([dayOf()]) });
		expect(status.state).toBe('running');
		expect(status.tone).toBe('success');
		expect(status.detection?.text).toBe('19:15 ET');
		expect(status.detection?.full).toBe('2026-12-14 19:15 ET');
		expect(status.hloc?.text).toBe('21:04 ET');
		expect(status.hloc?.full).toBe('2026-12-14 21:04 ET (-05:00)');
		expect(status.hloc?.source).toBe('live-bar');
		expect(status.reason).toBe('data age 29 s');
	});

	it('pending: no worker cycle yet', () => {
		const status = one({
			chart: 'peth',
			days: [OPEN],
			rows: [],
			live: liveOf([dayOf({ dataAgeSeconds: null, lastCycleAtEt: null })]),
		});
		expect(status.state).toBe('pending');
		expect(status.tone).toBe('info');
		expect(status.reason).toBe('no worker cycle yet');
	});

	it('pending: the chart has no bar yet (before its first bar) or the cycle does not list it', () => {
		expect(
			one({
				chart: 'peth',
				days: [OPEN],
				rows: [],
				live: liveOf([dayOf({ charts: [chartOf({ lastBarEt: null })] })]),
			}).reason,
		).toBe('no bar yet');
		expect(
			one({
				chart: 'fxeth',
				days: [OPEN],
				rows: [],
				live: liveOf([dayOf()]),
			}).state,
		).toBe('pending');
	});

	it('running with bars but no row yet: B has no cross yet, detection none', () => {
		const status = one({ chart: 'peth', days: [OPEN], rows: [], live: liveOf([dayOf()]) });
		expect(status.state).toBe('running');
		expect(status.detection).toBeNull();
	});

	it('delayed (180..600 s) and stalled (> 600 s) read the shared freshness limits', () => {
		expect(
			one({
				chart: 'peth',
				days: [OPEN],
				rows,
				live: liveOf([dayOf({ dataAgeSeconds: 300 })]),
			}),
		).toMatchObject({ state: 'delayed', tone: 'warning', reason: 'data age 5 min 0 s' });
		expect(
			one({
				chart: 'peth',
				days: [OPEN],
				rows,
				live: liveOf([dayOf({ dataAgeSeconds: 900 })]),
			}),
		).toMatchObject({ state: 'stalled', tone: 'destructive', reason: 'data age 15 min 0 s' });
	});

	it('chart states of the cycle, reasons verbatim: down, held, stale, any other token', () => {
		const live = (chart: Partial<SstLiveChart>) =>
			liveOf([dayOf({ charts: [chartOf(chart)] })]);
		expect(
			one({
				chart: 'peth',
				days: [OPEN],
				rows,
				live: live({ state: 'down', reason: 'circuit_open' }),
			}),
		).toMatchObject({
			state: 'down',
			text: 'down',
			tone: 'destructive',
			reason: 'circuit_open',
		});
		expect(
			one({
				chart: 'peth',
				days: [OPEN],
				rows,
				live: live({
					state: 'held_sr_edge',
					reason: 'SR edge hit 2026-12-14T19:12:00-05:00',
				}),
			}),
		).toMatchObject({
			state: 'held',
			text: 'held: SR edge',
			tone: 'warning',
			reason: 'SR edge hit 2026-12-14T19:12:00-05:00',
		});
		expect(
			one({ chart: 'peth', days: [OPEN], rows, live: live({ state: 'held_b_error' }) }).text,
		).toBe('held: B error');
		expect(
			one({ chart: 'peth', days: [OPEN], rows, live: live({ state: 'stale' }) }),
		).toMatchObject({ state: 'stale', text: 'stale', tone: 'warning' });
		expect(
			one({ chart: 'peth', days: [OPEN], rows, live: live({ state: 'unknown' }) }),
		).toMatchObject({ state: 'other', text: 'unknown', tone: 'muted' });
	});

	it('a stalled cycle wins over a chart state (the chart state is from that old cycle)', () => {
		const status = one({
			chart: 'peth',
			days: [OPEN],
			rows,
			live: liveOf([dayOf({ dataAgeSeconds: 900, charts: [chartOf({ state: 'down' })] })]),
		});
		expect(status.state).toBe('stalled');
	});

	it('a day above the release horizon that the live status does not list yet is pending', () => {
		const status = one({
			chart: 'peth',
			days: ['2026-12-16'],
			rows: [],
			live: liveOf([dayOf()]),
		});
		expect(status.state).toBe('pending');
		expect(status.reason).toBe('waiting for the first live cycle of this trading day');
	});

	it('an HLOC on another trading day carries its date', () => {
		const status = one({
			chart: 'peth',
			days: [OPEN],
			rows,
			live: liveOf([
				dayOf({ charts: [chartOf({ lastBarEt: '2026-12-13T16:58:00-05:00' })] }),
			]),
		});
		expect(status.hloc?.text).toBe('2026-12-13 16:58 ET');
	});
});

describe('dayStatusesOf: final live day', () => {
	it('final when the chart coverage is ok (also when another chart made the day incomplete), final (<state>) otherwise', () => {
		expect(
			one({
				chart: 'peth',
				days: [FINAL],
				rows: [],
				live: liveOf([
					dayOf({
						tradingDay: FINAL,
						isFinal: true,
						coverageComplete: false,
						coverage: [
							{ chart: 'peth', state: 'ok' },
							{ chart: 'fxeth', state: 'incomplete' },
						],
					}),
				]),
			}).state,
		).toBe('final');
		const final = (coverage: SstLiveDay['coverage'], complete: boolean | null = true) =>
			liveOf([
				dayOf({ tradingDay: FINAL, isFinal: true, coverage, coverageComplete: complete }),
			]);
		expect(
			one({
				chart: 'peth',
				days: [FINAL],
				rows: [],
				live: final([{ chart: 'peth', state: 'ok' }]),
			}),
		).toMatchObject({ state: 'final', text: 'final', tone: 'neutral' });
		expect(
			one({
				chart: 'peth',
				days: [FINAL],
				rows: [],
				live: final([{ chart: 'peth', state: 'held_sr_edge' }]),
			}),
		).toMatchObject({ state: 'final-partial', text: 'final (held)', tone: 'warning' });
		expect(
			one({
				chart: 'peth',
				days: [FINAL],
				rows: [],
				live: final([{ chart: 'peth', state: 'absent' }]),
			}).text,
		).toBe('final (absent)');
		expect(one({ chart: 'peth', days: [FINAL], rows: [], live: final([], false) }).text).toBe(
			'final (incomplete)',
		);
	});
});

describe('dayStatusesOf: order and tones', () => {
	it('newest trading day first, one status per shown day', () => {
		const statuses = dayStatusesOf({
			chart: 'peth',
			days: ['2026-09-07', '2026-09-08'],
			rows: [],
			live: undefined,
		});
		expect(statuses.map((status) => status.day)).toEqual(['2026-09-08', '2026-09-07']);
	});

	it('the four main states each have their own tone', () => {
		const main = ['running', 'pending', 'final', 'historical'] as const;
		expect(new Set(main.map((state) => STATUS_TONE[state])).size).toBe(main.length);
	});
});
