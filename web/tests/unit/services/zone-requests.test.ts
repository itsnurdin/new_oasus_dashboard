import type { AxiosInstance } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { pairCandlesQueryOptions } from '@/services/pairs/get-pair-candles';
import { pairsQueryKeys } from '@/services/pairs/query-keys';
import { requestPairCandles } from '@/services/pairs/requests';
import { pipelineAllQueryOptions } from '@/services/pipeline/get-pipeline-all';
import { pipelineQueryKeys } from '@/services/pipeline/query-keys';
import { requestPipelineAll } from '@/services/pipeline/requests';
import { sstDatesQueryOptions } from '@/services/sst/get-sst-dates';
import { withActiveZone } from '@/services/sst/mappers';
import { sstQueryKeys } from '@/services/sst/query-keys';
import { requestSstDates } from '@/services/sst/requests';

/**
 * D-a / D-h: a zone is added to a request and to a query key ONLY when it is not the default, so every Zone 1 request,
 * key and cache entry stays exactly what it was.
 */
const http = (data: unknown) => {
	const get = vi.fn().mockResolvedValue({ data });
	return { get, client: { get } as unknown as AxiosInstance };
};

describe('withActiveZone', () => {
	it('returns the params untouched for the default zone (same object)', () => {
		const params = { from: 'a' };
		for (const zone of [undefined, null, '', 'Zone 1']) {
			expect(withActiveZone(params, zone)).toBe(params);
		}
	});

	it('adds the zone verbatim for any other zone, also an unknown or odd one', () => {
		expect(withActiveZone({ from: 'a' }, 'Zone 2')).toEqual({ from: 'a', zone: 'Zone 2' });
		expect(withActiveZone({ from: 'a' }, 'zone 9 ')).toEqual({ from: 'a', zone: 'zone 9 ' });
	});
});

describe('sst dates', () => {
	const body = { success: true, dates: ['2026-09-08'] };

	it('Zone 1 / no zone: no params at all, key unchanged', async () => {
		const { get, client } = http(body);
		await requestSstDates(client);
		expect(get).toHaveBeenCalledWith('/sst/dates');
		await requestSstDates(client, 'Zone 1');
		expect(get).toHaveBeenLastCalledWith('/sst/dates');
		expect(sstQueryKeys.dates()).toEqual(['sst', 'dates']);
		expect(sstQueryKeys.dates('Zone 1')).toEqual(['sst', 'dates']);
		expect(sstDatesQueryOptions(false).queryKey).toEqual(['sst', 'dates']);
	});

	it('another zone: sent as zone, keyed with the zone', async () => {
		const { get, client } = http(body);
		await requestSstDates(client, 'Zone 2');
		expect(get).toHaveBeenCalledWith('/sst/dates', { params: { zone: 'Zone 2' } });
		expect(sstQueryKeys.dates('Zone 2')).toEqual(['sst', 'dates', 'Zone 2']);
		expect(sstDatesQueryOptions(false, 'Zone 2').queryKey).toEqual(['sst', 'dates', 'Zone 2']);
	});
});

describe('pipeline range', () => {
	const range = { from: '2026-09-01', to: '2026-09-30', limit: 5000 };
	const body = { data: { peth: [] }, total: 0 };

	it('Zone 1: request params and key are exactly the old ones', async () => {
		const { get, client } = http(body);
		await requestPipelineAll(client, range);
		expect(get.mock.calls[0][1]).toEqual({
			params: { date_from: '2026-09-01', date_to: '2026-09-30', limit: 5000 },
		});
		await requestPipelineAll(client, { ...range, zone: 'Zone 1' });
		expect(get.mock.calls[1][1]).toEqual(get.mock.calls[0][1]);
		const old = ['pipeline', 'all', { from: range.from, to: range.to, limit: 5000 }];
		expect(pipelineQueryKeys.range(range)).toEqual(old);
		expect(pipelineQueryKeys.range({ ...range, zone: 'Zone 1' })).toEqual(old);
		expect(JSON.stringify(pipelineQueryKeys.range(range))).toBe(JSON.stringify(old));
	});

	it('another zone: zone is sent and part of the key', async () => {
		const { get, client } = http(body);
		const out = await requestPipelineAll(client, { ...range, zone: 'Zone 2' });
		expect(get.mock.calls[0][1]).toEqual({
			params: { date_from: '2026-09-01', date_to: '2026-09-30', limit: 5000, zone: 'Zone 2' },
		});
		expect(out.range.zone).toBe('Zone 2');
		expect(pipelineQueryKeys.range({ ...range, zone: 'Zone 2' })).toEqual([
			'pipeline',
			'all',
			{ from: range.from, to: range.to, limit: 5000, zone: 'Zone 2' },
		]);
		expect(pipelineAllQueryOptions({ ...range, zone: 'Zone 2' }, true).queryKey).toEqual(
			pipelineQueryKeys.range({ ...range, zone: 'Zone 2' }),
		);
	});
});

describe('pair candles', () => {
	const params = { chart: 'peth', from: '2026-09-08', to: '2026-09-08', tf: 15 } as const;
	const body = {
		data: [],
		meta: {
			chart: 'peth',
			tf: 15,
			from: '2026-09-08',
			to: '2026-09-08',
			total: 0,
			first: null,
			last: null,
		},
	};

	it('Zone 1: params and key unchanged', async () => {
		const { get, client } = http(body);
		await requestPairCandles(client, params);
		expect(get).toHaveBeenCalledWith('/v2/pairs/peth/candles', {
			params: { from: '2026-09-08', to: '2026-09-08', tf: 15 },
		});
		const old = ['pairs', 'candles', 'peth', '2026-09-08', '2026-09-08', 15];
		expect(pairsQueryKeys.candles(params)).toEqual(old);
		expect(pairsQueryKeys.candles({ ...params, zone: 'Zone 1' })).toEqual(old);
		expect(pairCandlesQueryOptions(params).queryKey).toEqual(old);
	});

	it('another zone: zone is sent, keyed, and the meta zone reaches the domain series', async () => {
		const { get, client } = http({ ...body, meta: { ...body.meta, zone: 'Zone 2' } });
		const series = await requestPairCandles(client, { ...params, zone: 'Zone 2' });
		expect(get).toHaveBeenCalledWith('/v2/pairs/peth/candles', {
			params: { from: '2026-09-08', to: '2026-09-08', tf: 15, zone: 'Zone 2' },
		});
		expect(series.zone).toBe('Zone 2');
		expect(pairsQueryKeys.candles({ ...params, zone: 'Zone 2' })).toEqual([
			'pairs',
			'candles',
			'peth',
			'2026-09-08',
			'2026-09-08',
			15,
			'Zone 2',
		]);
	});

	it('a Zone 1 series has no zone field', async () => {
		const { client } = http(body);
		const series = await requestPairCandles(client, params);
		expect(series).not.toHaveProperty('zone');
	});
});
