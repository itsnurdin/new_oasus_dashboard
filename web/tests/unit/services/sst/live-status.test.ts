import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AxiosInstance } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import {
	LIVE_REFETCH_MS,
	LIVE_STALE_TIME,
	SST_LOOKUP_STALE_TIME,
	SST_STALE_TIME,
} from '@/config/cache';
import { ProblemError } from '@/lib/api/problem';
import { labelOf } from '@/lib/trading-day';
import { routes } from '@/routes';
import { sstLiveStatusWireSchema } from '@/schemas/sst';
import { sstDatesQueryOptions } from '@/services/sst/get-sst-dates';
import { sstGroupedQueryOptions } from '@/services/sst/get-sst-grouped';
import {
	shouldRetryLiveStatus,
	sstLiveStatusQueryOptions,
} from '@/services/sst/get-sst-live-status';
import {
	clockDaysOf,
	livePollingDaysOf,
	resolveOwnerDays,
} from '@/services/sst/get-sst-owner-days';
import {
	latestDayOf,
	liveDayOf,
	liveDaysOf,
	openLiveDaysOf,
	toSetStoryCharts,
	toSstLiveStatus,
	toTradingDayOptions,
	withLiveTradingDays,
} from '@/services/sst/mappers';
import { sstQueryKeys } from '@/services/sst/query-keys';
import { requestSstLiveStatus } from '@/services/sst/requests';
import type { PipelineAll } from '@/types/pipeline';
import type { SstLiveStatus } from '@/types/sst';

/**
 * P3 (D54): GET /api/v2/sst/live-status. Synthetic contract fixtures (contracts/fixtures/synthetic), never the VM.
 * The web merges live trading days into the day list ONLY while serving is enabled (ops review O7), and polls
 * (LIVE_REFETCH_MS / LIVE_STALE_TIME) only the live day's grouped, dates and live-status queries.
 */
const SYNTHETIC = join(process.cwd(), '..', 'contracts', 'fixtures', 'synthetic');
const hasSynthetic = existsSync(join(SYNTHETIC, 'INDEX.json'));
const fixture = (path: string): unknown => JSON.parse(readFileSync(join(SYNTHETIC, path), 'utf8'));

const ON = 'sst-live-status/serving-on__open-and-final.json';
const OFF = 'sst-live-status/serving-off.json';

const chart = (id: string, pair: string, state = 'ok') => ({
	chart: id,
	pair,
	state,
	reason: null,
	last_bar_et: '2026-12-14T21:04:00-05:00',
});

const CHARTS6 = [
	chart('peth', 'poly-ethusd'),
	chart('pbtc', 'poly-btcusd'),
	chart('fxeth', 'fx-ethusd'),
	chart('fxbtc', 'fx-btcusd'),
	chart('aeth', 'amarket-ethusd'),
	chart('abtc', 'amarket-btcusd'),
];

function wireDay(tradingDay: string, isFinal: boolean) {
	return {
		trading_day: tradingDay,
		run_status: isFinal ? 'complete' : 'loading',
		is_final: isFinal,
		rows_served: 3,
		rows_provisional: isFinal ? 0 : 3,
		rows_withdrawn: 0,
		last_cycle_at_et: '2026-12-14T21:05:31-05:00',
		last_closed_minute_et: '2026-12-14T21:04:00-05:00',
		coverage_complete: isFinal ? true : null,
		coverage: [],
		data_age_seconds: 29,
		outcome: 'ok',
		charts: CHARTS6,
		alerts: [],
	};
}

function wire(servingEnabled: boolean, days: ReturnType<typeof wireDay>[]) {
	return {
		data: { serving_enabled: servingEnabled, days },
		meta: { total: days.length, as_of_et: '2026-12-14T21:06:00-05:00' },
	};
}

const status = (servingEnabled: boolean, days: ReturnType<typeof wireDay>[]): SstLiveStatus =>
	toSstLiveStatus(sstLiveStatusWireSchema.parse(wire(servingEnabled, days)));

const BATCH = { success: true as const, dates: ['2026-11-27', '2026-11-30', '2026-11-29'] };

describe('live-status wire schema (contract SstLiveStatusV2)', () => {
	it.skipIf(!hasSynthetic)('parses the serving-on and serving-off fixtures', () => {
		const on = sstLiveStatusWireSchema.parse(fixture(ON));
		expect(on.data.serving_enabled).toBe(true);
		expect(on.data.days.map((day) => day.trading_day)).toEqual(['2026-12-15', '2026-12-14']);
		const off = sstLiveStatusWireSchema.parse(fixture(OFF));
		expect(off.data).toEqual({ serving_enabled: false, days: [] });
	});

	it('keeps an unknown state token verbatim (nothing hide)', () => {
		const body = wire(true, [wireDay('2026-12-15', false)]);
		body.data.days[0].charts = [
			...CHARTS6.slice(0, 5),
			chart('abtc', 'amarket-btcusd', 'warmup'),
		];
		const parsed = toSstLiveStatus(sstLiveStatusWireSchema.parse(body));
		expect(parsed.days[0].charts[5]).toMatchObject({ chart: 'abtc', state: 'warmup' });
	});

	it('refuses a run_status outside the contract enum', () => {
		const body = wire(true, [{ ...wireDay('2026-12-15', false), run_status: 'failed' }]);
		expect(sstLiveStatusWireSchema.safeParse(body).success).toBe(false);
	});
});

describe('toSstLiveStatus', () => {
	it.skipIf(!hasSynthetic)('maps the open and the final day to the domain shape', () => {
		const mapped = toSstLiveStatus(sstLiveStatusWireSchema.parse(fixture(ON)));
		expect(mapped.servingEnabled).toBe(true);
		expect(mapped.asOfEt).toBe('2026-12-14T21:06:00-05:00');
		const [open, final] = mapped.days;
		expect(open).toMatchObject({
			tradingDay: '2026-12-15',
			runStatus: 'loading',
			isFinal: false,
			rowsServed: 14,
			rowsProvisional: 14,
			rowsWithdrawn: 1,
			lastCycleAtEt: '2026-12-14T21:05:31-05:00',
			lastClosedMinuteEt: '2026-12-14T21:04:00-05:00',
			coverageComplete: null,
			dataAgeSeconds: 29,
			outcome: 'degraded',
			alerts: ['ALERT fxeth: feed start -> down (circuit_open)'],
		});
		expect(open.charts[2]).toEqual({
			chart: 'fxeth',
			pair: 'fx-ethusd',
			state: 'down',
			reason: 'circuit_open',
			lastBarEt: '2026-12-14T20:51:00-05:00',
			srAddedBelow: null,
			srAddedAbove: null,
		});
		expect(open.charts[0]).toMatchObject({ chart: 'peth', srAddedBelow: 9, srAddedAbove: 0 });
		expect(final).toMatchObject({
			tradingDay: '2026-12-14',
			isFinal: true,
			coverageComplete: false,
		});
		expect(final.coverage).toContainEqual({ chart: 'abtc', state: 'absent' });
	});

	it('D-44: a chart without the SR extension keys (older worker or API) maps to null', () => {
		const mapped = status(true, [wireDay('2026-12-15', false)]);
		expect(mapped.days[0].charts[0]).toMatchObject({ srAddedBelow: null, srAddedAbove: null });
	});

	it('D-44: a negative or fractional SR extension count is outside the contract', () => {
		const body = wire(true, [wireDay('2026-12-15', false)]);
		body.data.days[0].charts = [
			{ ...CHARTS6[0], sr_added_below: -1 } as never,
			...CHARTS6.slice(1),
		];
		expect(sstLiveStatusWireSchema.safeParse(body).success).toBe(false);
	});

	it('drops the days when serving is off, even if the payload lists one (web enforces O7 again)', () => {
		const mapped = status(false, [wireDay('2026-12-15', false)]);
		expect(mapped.servingEnabled).toBe(false);
		expect(mapped.days).toEqual([]);
	});
});

describe('trading-day list with live days', () => {
	it('serving off shows no live day and keeps the default day', () => {
		const off = status(false, [wireDay('2026-12-15', false)]);
		const options = toTradingDayOptions(BATCH, off);
		expect(options.map((option) => option.day)).toEqual([
			'2026-11-30',
			'2026-11-29',
			'2026-11-27',
		]);
		expect(latestDayOf(options)).toBe('2026-11-30');
		expect(liveDaysOf(off)).toEqual([]);
		expect(liveDayOf(off, '2026-12-15')).toBeUndefined();
		expect(openLiveDaysOf(off).size).toBe(0);
	});

	it('serving on merges the live days, newest first, and the newest live day is the default', () => {
		const on = status(true, [wireDay('2026-12-15', false), wireDay('2026-12-14', true)]);
		const options = toTradingDayOptions(BATCH, on);
		expect(options.map((option) => option.day)).toEqual([
			'2026-12-15',
			'2026-12-14',
			'2026-11-30',
			'2026-11-29',
			'2026-11-27',
		]);
		expect(options[0].label).toBe('14-15 Dec');
		expect(latestDayOf(options)).toBe('2026-12-15');
		expect([...openLiveDaysOf(on)]).toEqual(['2026-12-15']);
		expect(liveDayOf(on, '2026-12-14')?.isFinal).toBe(true);
	});

	it('de-duplicates a live day the batch list already holds, and skips an invalid live day', () => {
		const on = status(true, [wireDay('2026-11-30', false)]);
		const merged = withLiveTradingDays(toTradingDayOptions(BATCH), on);
		expect(merged.map((option) => option.day)).toEqual([
			'2026-11-30',
			'2026-11-29',
			'2026-11-27',
		]);
		const bad = { ...on, days: [{ ...on.days[0], tradingDay: '2026-13-40' }] };
		expect(withLiveTradingDays([], bad)).toEqual([]);
	});

	it('no status (not loaded, or 503 ledger not installed) changes nothing', () => {
		const options = toTradingDayOptions(BATCH);
		expect(withLiveTradingDays(options, undefined)).toEqual(options);
		expect(liveDaysOf(undefined)).toEqual([]);
	});
});

describe('requestSstLiveStatus', () => {
	it.skipIf(!hasSynthetic)('calls the v2 route through the BFF and maps the body', async () => {
		const get = vi.fn().mockResolvedValue({ data: fixture(ON) });
		const result = await requestSstLiveStatus({ get } as unknown as AxiosInstance);
		expect(get).toHaveBeenCalledWith(routes.api.sst.liveStatus);
		expect(routes.api.sst.liveStatus).toBe('/v2/sst/live-status');
		expect(result.days).toHaveLength(2);
	});

	it('a payload outside the contract becomes a ProblemError', async () => {
		const get = vi.fn().mockResolvedValue({ data: { data: { serving_enabled: 'yes' } } });
		await expect(
			requestSstLiveStatus({ get } as unknown as AxiosInstance),
		).rejects.toBeInstanceOf(ProblemError);
	});
});

describe('polling options (30 s only for the live day)', () => {
	it('live-status polls at LIVE_REFETCH_MS and does not retry a 503 (ledger not installed)', () => {
		const options = sstLiveStatusQueryOptions();
		expect(options.queryKey).toEqual(sstQueryKeys.liveStatus());
		expect(options.refetchInterval).toBe(LIVE_REFETCH_MS);
		expect(options.staleTime).toBe(LIVE_STALE_TIME);
		expect(sstLiveStatusQueryOptions(false).enabled).toBe(false);
		const unavailable = new ProblemError({
			status: 503,
			slug: 'service-unavailable',
			detail: 'x',
		});
		expect(shouldRetryLiveStatus(0, unavailable)).toBe(false);
		const bad = new ProblemError({ status: 502, slug: 'upstream-error', detail: 'x' });
		expect(shouldRetryLiveStatus(0, bad)).toBe(true);
		expect(shouldRetryLiveStatus(3, bad)).toBe(false);
	});

	it('grouped polls only when the day is an open live day, with the same query key', () => {
		const params = { day: '2026-12-15', zone: 'Zone 1' };
		const live = sstGroupedQueryOptions(params, true);
		expect(live.refetchInterval).toBe(LIVE_REFETCH_MS);
		expect(live.staleTime).toBe(LIVE_STALE_TIME);
		const plain = sstGroupedQueryOptions(params);
		expect(plain.refetchInterval).toBeUndefined();
		expect(plain.staleTime).toBe(SST_STALE_TIME);
		expect(live.queryKey).toEqual(plain.queryKey);
	});

	it('dates polls only while a live day is open', () => {
		expect(sstDatesQueryOptions(true).refetchInterval).toBe(LIVE_REFETCH_MS);
		expect(sstDatesQueryOptions(true).staleTime).toBe(LIVE_STALE_TIME);
		expect(sstDatesQueryOptions().refetchInterval).toBeUndefined();
		expect(sstDatesQueryOptions().staleTime).toBe(SST_LOOKUP_STALE_TIME);
	});

	it('owner-day windows poll for an open live day (its D..D+3) and for a window that is itself open', () => {
		const open = new Set(['2026-12-15']);
		// Requested open day: every one of its clock windows polls.
		expect([
			...livePollingDaysOf(
				['2026-12-15'],
				['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'],
				open,
			),
		]).toEqual(['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
		// A final history day whose later window is the open live day: only that window polls.
		expect([
			...livePollingDaysOf(
				['2026-12-14'],
				['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'],
				open,
			),
		]).toEqual(['2026-12-15']);
		// No open day: nothing polls.
		expect(
			livePollingDaysOf(['2026-11-30'], ['2026-11-30', '2026-12-01'], new Set()).size,
		).toBe(0);
	});
});

describe('owner days of a live day (no pipeline rows)', () => {
	it('an empty pipeline range keeps every record of the live day on its clock day', () => {
		const day = '2026-12-15';
		const record = {
			id: 7,
			timestamp: '2026-12-14T18:01:00+00:00',
			date: '2026-12-14',
			story_action: 'preAQ',
			type: null,
			detection_zone: 'Prezone',
			status: 'None',
			pips: null,
			aq_num: null,
			aq_type: null,
			action: null,
			glossary: [],
		};
		const charts = toSetStoryCharts({
			success: true,
			pairs_count: 1,
			data: [
				{ pair: 'poly-ethusd', zone: 'Zone 1', status: null, count: 1, records: [record] },
			],
		});
		const clockDays = clockDaysOf([day]);
		const empty = {
			range: { from: '2026-12-10', to: '2026-12-20', limit: 5000 },
			columns: [],
			byChart: { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] },
			total: 0,
			capped: [],
			unmapped: [],
		} as unknown as PipelineAll;
		const result = resolveOwnerDays({
			days: [day],
			clockDays,
			sst: clockDays.map((clockDay) => ({
				data: clockDay === day ? charts : [],
				isPending: false,
				isError: false,
				error: null,
			})),
			chunks: [
				{
					from: '2026-12-10',
					to: '2026-12-20',
					data: empty,
					isPending: false,
					isError: false,
					error: null,
				},
			],
			zoneKnown: true,
		});
		expect(result.status).toBe('ready');
		const listed = result.byDay
			.get(day)
			?.charts.flatMap((chart) => chart.records.map((r) => r.id));
		expect(listed).toEqual([7]);
	});
});

describe('live status per zone (D-56)', () => {
	const Z3 = 'sst-live-status/zone3__open-and-final.json';

	it.skipIf(!hasSynthetic)('asks for the zone and names its days by the zone', async () => {
		const get = vi.fn().mockResolvedValue({ data: fixture(Z3) });
		const result = await requestSstLiveStatus({ get } as unknown as AxiosInstance, 'Zone 3');
		expect(get).toHaveBeenCalledWith(routes.api.sst.liveStatus, { params: { zone: 'Zone 3' } });
		expect(result.servingEnabled).toBe(true);
		expect(result.days.map((day) => day.zone)).toEqual(['Zone 3', 'Zone 3']);
		expect(result.days.map((day) => labelOf(day.tradingDay, day.zone))).toEqual([
			'14 Dec',
			'13 Dec',
		]);
	});

	it.skipIf(!hasSynthetic)('never shows the days of another zone', async () => {
		const http = (body: unknown) =>
			({ get: vi.fn().mockResolvedValue({ data: body }) }) as unknown as AxiosInstance;
		const zone3 = await requestSstLiveStatus(http(fixture(Z3)), 'Zone 2');
		expect(zone3).toMatchObject({ servingEnabled: false, days: [] });
		const zone1 = await requestSstLiveStatus(http(fixture(Z3)));
		expect(zone1).toMatchObject({ servingEnabled: false, days: [] });
	});

	it('Zone 1 keeps its cache key; another zone has its own', () => {
		expect(sstQueryKeys.liveStatus()).toEqual(['sst', 'live-status']);
		expect(sstQueryKeys.liveStatus('Zone 1')).toEqual(['sst', 'live-status']);
		expect(sstQueryKeys.liveStatus('Zone 2')).toEqual(['sst', 'live-status', 'Zone 2']);
	});
});
