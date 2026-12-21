import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AxiosInstance } from 'axios';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { QUERY_STALE_TIME } from '@/config/cache';
import { routes } from '@/routes';
import { tradeOrdersWireSchema } from '@/schemas/trade';
import { tradeOrdersQueryOptions } from '@/services/trade/get-trade-orders';
import { toTradeOrders } from '@/services/trade/mappers';
import { tradeQueryKeys } from '@/services/trade/query-keys';
import { requestTradeOrders } from '@/services/trade/requests';

/**
 * D61: GET /api/v2/trade/orders, the real MT5 orders of the demo executor. Synthetic contract fixtures
 * (contracts/fixtures/synthetic/trade-orders), never the VM.
 */
const SYNTHETIC = join(process.cwd(), '..', 'contracts', 'fixtures', 'synthetic', 'trade-orders');
const has = existsSync(join(SYNTHETIC, 'three-positions.json'));
// Locally a checkout without the contracts folder skips the fixture tests; in CI a missing folder must FAIL, never skip.
const inCi = Boolean(process.env.CI);
const fixture = (name: string): unknown => JSON.parse(readFileSync(join(SYNTHETIC, name), 'utf8'));
const RANGE = { from: '2026-12-17', to: '2026-12-17' };

describe.skipIf(!has && !inCi)('trade orders schema and mapper', () => {
	beforeAll(() => {
		if (!has) throw new Error(`CI: the synthetic fixtures are missing at ${SYNTHETIC}`);
	});

	it('parses three positions and keeps every MT5 value and the broker label', () => {
		const body = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('three-positions.json')),
			RANGE,
		);
		expect(body.orders).toHaveLength(3);
		const [smoke, inverted, open] = body.orders;
		expect(smoke).toMatchObject({
			chart: 'aeth',
			symbol: 'ETHUSD',
			ticket: 1001,
			type: 'buy',
			volume: 0.01,
			priceOpen: 1477.08,
			priceCloseOrCurrent: 1473.98,
			commission: -0.06,
			profit: -0.31,
			timeLabel: '2026.12.17 17:08:08',
			timeEt: '2026-12-17T10:08:08-05:00',
			state: 'closed',
		});
		expect(inverted).toMatchObject({
			chart: 'abtc',
			inverted: true,
			type: 'sell',
			closeType: 'buy',
		});
		// An open position: no exit values, and null stays null (never 0).
		expect(open).toMatchObject({
			state: 'open',
			closeStatus: 'retry',
			profit: null,
			priceCloseOrCurrent: null,
		});
		expect(body.truncated).toBe(false);
	});

	it('maps the six broker snapshot fields (D71) one to one and keeps null as null', () => {
		const body = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('three-positions.json')),
			RANGE,
		);
		const [closed, , open] = body.orders;
		expect(closed).toMatchObject({
			lotUnit: 1,
			margin: 1.48,
			equity: 5000,
			marginPctEquity: 0.0296,
			equityClose: 4999.63,
			accountMarginOpen: 1.48,
		});
		// An open position has no end equity yet.
		expect(open).toMatchObject({ equity: 4999.75, equityClose: null });
		const unfilled = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('not-filled-and-orphan.json')),
			RANGE,
		).orders[0];
		expect(unfilled).toMatchObject({
			lotUnit: null,
			margin: null,
			equity: null,
			marginPctEquity: null,
			equityClose: null,
			accountMarginOpen: null,
		});
	});

	it('maps the zone of every order (D72): Zone 1 rows and a Zone 2 row', () => {
		const one = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('three-positions.json')),
			RANGE,
		);
		expect(one.orders.map((order) => order.zone)).toEqual(['Zone 1', 'Zone 1', 'Zone 1']);
		const two = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('zone2-open-position.json')),
			{ ...RANGE, zone: 'Zone 2' },
		);
		expect(two.orders).toHaveLength(1);
		expect(two.orders[0]).toMatchObject({
			chart: 'peth',
			zone: 'Zone 2',
			state: 'open',
			positionKey: 'FrA2-nMR',
			minuteEt: '2026-12-16 23:40',
		});
	});

	it('refuses a row that lacks a snapshot key (the contract requires all six, nullable)', () => {
		const body = fixture('three-positions.json') as { data: Record<string, unknown>[] };
		const { equity_close: _dropped, ...rest } = body.data[0] ?? {};
		expect(tradeOrdersWireSchema.safeParse({ ...body, data: [rest] }).success).toBe(false);
	});

	it('parses the empty window with the switch (kill engaged, auto execution off)', () => {
		const body = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('empty-window.json')),
			RANGE,
		);
		expect(body.orders).toEqual([]);
		expect(body.switch).toMatchObject({ kill: true, armed: false });
		expect(body.switch?.changedAtEt).toBe('2026-12-16T21:00:00-05:00');
		// The switch carries no reason any more.
		expect(Object.keys(body.switch ?? {}).sort()).toEqual(['armed', 'changedAtEt', 'kill']);
	});

	it('parses a not filled open (null MT5 values), an orphan close, an open position and four unknown rows', () => {
		const body = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('not-filled-and-orphan.json')),
			RANGE,
		);
		expect(body.orders.map((order) => order.state)).toEqual([
			'not_filled',
			'orphan_close',
			'open',
			'unknown',
			'unknown',
			'unknown',
			'unknown',
		]);
		// The third unknown case: the open status says failed, the trail proves a fill (MT5 values only from the trail).
		expect(body.orders[6]).toMatchObject({
			state: 'unknown',
			status: 'failed',
			closeStatus: null,
			ticket: 1007,
			dealTicketOpen: 8003,
			closeType: null,
			closeComment: null,
			profit: null,
			commission: null,
		});
		// An orphan close that never reached the broker carries no side or comment.
		expect(body.orders[1]).toMatchObject({ closeType: null, closeComment: null });
		expect(body.orders[0]).toMatchObject({ volume: null, priceOpen: null, ticket: null });
		expect(body.orders[2]).toMatchObject({
			timeLabel: '2026.12.17 20:15:09',
			timeEt: '2026-12-17T13:15:09-05:00',
		});
		expect(body.switch).toMatchObject({ kill: false, armed: true });
	});

	it('parses the states unknown and closed-in-the-terminal with close_source and close_attempts', () => {
		const states = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('not-filled-and-orphan.json')),
			RANGE,
		).orders.map((order) => order.state);
		expect(states).toContain('unknown');
		const [terminal, attempts, open] = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('terminal-and-attempts.json')),
			RANGE,
		).orders;
		expect(terminal).toMatchObject({
			state: 'closed',
			closeSource: 'terminal',
			closeAttempts: 0,
			closeStatus: null,
			closeIdemKey: null,
		});
		expect(attempts).toMatchObject({
			state: 'closed',
			closeSource: 'ledger',
			closeAttempts: 3,
		});
		// A close status that lags its own filled trail row: closed, ledger, exit side from the trail.
		const lagging = toTradeOrders(
			tradeOrdersWireSchema.parse(fixture('terminal-and-attempts.json')),
			RANGE,
		).orders[3];
		expect(lagging).toMatchObject({
			state: 'closed',
			closeSource: 'ledger',
			closeStatus: 'sending',
			closeType: 'sell',
			dealTicketClose: 3402,
		});
		expect(open).toMatchObject({
			state: 'open',
			closeSource: null,
			closeType: null,
			closeComment: null,
			closeAttempts: 2,
			profit: null,
			swap: null,
			fee: null,
			commission: -0.06,
		});
	});

	it('keeps a row of another chart or mode parseable (it is listed as unmatched, not a failed body)', () => {
		const body = fixture('three-positions.json') as { data: Record<string, unknown>[] };
		const parsed = tradeOrdersWireSchema.parse({
			...body,
			data: [
				{ ...body.data[0], chart: 'peth' },
				{ ...body.data[1], mode: 'live' },
			],
		});
		const orders = toTradeOrders(parsed, RANGE).orders;
		expect(orders.map((order) => [order.chart, order.mode])).toEqual([
			['peth', 'demo'],
			['abtc', 'live'],
		]);
	});

	it('rejects a payload whose MT5 key was renamed, a state outside the contract or a missing close_attempts', () => {
		const body = fixture('three-positions.json') as { data: Record<string, unknown>[] };
		const { price_open: _gone, ...renamed } = body.data[0] ?? {};
		expect(
			tradeOrdersWireSchema.safeParse({ ...body, data: [{ ...renamed, priceOpen: 1 }] })
				.success,
		).toBe(false);
		expect(
			tradeOrdersWireSchema.safeParse({ ...body, data: [{ ...body.data[0], state: 'lost' }] })
				.success,
		).toBe(false);
		const { close_attempts: _attempts, ...noAttempts } = body.data[0] ?? {};
		expect(tradeOrdersWireSchema.safeParse({ ...body, data: [noAttempts] }).success).toBe(
			false,
		);
	});
});

describe.skipIf(!has && !inCi)('trade orders wire schema zone (D72)', () => {
	it('serves a row without the zone key as Zone 1 (an API older than the migration)', () => {
		const row = {
			...(fixture('three-positions.json') as { data: Record<string, unknown>[] }).data[0],
		};
		const { zone: _dropped, ...legacy } = row;
		expect(tradeOrdersWireSchema.shape.data.element.parse(legacy).zone).toBe('Zone 1');
	});
});

describe('trade orders request', () => {
	it('asks the v2 path with the trading-day range only', async () => {
		const get = vi.fn().mockResolvedValue({
			data: {
				data: [],
				meta: {
					total: 0,
					truncated: false,
					from: RANGE.from,
					to: RANGE.to,
					chart: null,
					as_of_et: '2026-12-17T18:30:00-05:00',
					switch: null,
				},
			},
		});
		const result = await requestTradeOrders({ get } as unknown as AxiosInstance, RANGE);
		expect(get).toHaveBeenCalledWith(routes.api.trade.orders, { params: RANGE });
		expect(routes.api.trade.orders).toBe('/v2/trade/orders');
		expect(result.orders).toEqual([]);
		expect(result.switch).toBeNull();
	});

	it('adds the zone key only for a non-default zone (D72)', async () => {
		const get = vi.fn().mockResolvedValue({
			data: {
				data: [],
				meta: {
					total: 0,
					truncated: false,
					from: RANGE.from,
					to: RANGE.to,
					chart: null,
					as_of_et: '2026-12-17T18:30:00-05:00',
					switch: null,
				},
			},
		});
		const http = { get } as unknown as AxiosInstance;
		await requestTradeOrders(http, { ...RANGE, zone: 'Zone 2' });
		expect(get).toHaveBeenLastCalledWith(routes.api.trade.orders, {
			params: { ...RANGE, zone: 'Zone 2' },
		});
		// Zone 1, named or not, is today's request byte for byte.
		await requestTradeOrders(http, { ...RANGE, zone: 'Zone 1' });
		expect(get).toHaveBeenLastCalledWith(routes.api.trade.orders, { params: RANGE });
		await requestTradeOrders(http, { ...RANGE, zone: undefined });
		expect(get).toHaveBeenLastCalledWith(routes.api.trade.orders, { params: RANGE });
	});

	it('keys the query by the zone: Zone 1 and the absent zone share a key, Zone 2 has its own', () => {
		expect(tradeQueryKeys.orders({ ...RANGE, zone: 'Zone 1' })).toEqual(
			tradeQueryKeys.orders(RANGE),
		);
		expect(tradeQueryKeys.orders({ ...RANGE, zone: 'Zone 2' })).not.toEqual(
			tradeQueryKeys.orders(RANGE),
		);
	});

	it('is a quiet, non-polling, non-retrying query keyed by the range', () => {
		const options = tradeOrdersQueryOptions(RANGE, true);
		expect(options.queryKey).toEqual(tradeQueryKeys.orders(RANGE));
		expect(options.staleTime).toBe(QUERY_STALE_TIME);
		expect('refetchInterval' in options).toBe(false);
		expect(options.meta).toEqual({ skipGlobalErrorToast: true });
		const retry = options.retry as (count: number, error: unknown) => boolean;
		expect(retry(0, { isAxiosError: true, response: { status: 503 } })).toBe(false);
		expect(retry(0, { isAxiosError: true, response: { status: 422 } })).toBe(false);
	});
});
