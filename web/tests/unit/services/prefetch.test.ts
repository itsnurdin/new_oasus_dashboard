import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('@/lib/axios/server', () => ({ axiosServer: { get } }));

import { PAIR_HISTORY_WINDOW } from '@/config/paging';
import { prefetchCryptoTest } from '@/services/crypto-test/prefetch.server';
import { cryptoTestQueryKeys } from '@/services/crypto-test/query-keys';
import { prefetchPairHistory } from '@/services/pairs/prefetch.server';
import { pairsQueryKeys } from '@/services/pairs/query-keys';
import { prefetchPipeline } from '@/services/pipeline/prefetch.server';
import { pipelineQueryKeys } from '@/services/pipeline/query-keys';

const ROW = { time: '2026-11-26 09:55:00', aqnum: '1.5', action: 'AO' };
const range = { from: '2026-09-01', to: '2026-09-30', limit: 5000 };

function client() {
	return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

beforeEach(() => {
	get.mockReset();
});

describe('server prefetch (rule 12)', () => {
	it('crypto-test fills the cache under the key the client hook uses', async () => {
		get.mockResolvedValue({
			data: { data: { poly_ethusd: [ROW] }, timezone: 'newyork', count: 1 },
		});
		const qc = client();
		await prefetchCryptoTest(qc, 'newyork');
		expect(get).toHaveBeenCalledWith('/crypto-test/newyork');
		expect(qc.getQueryData(cryptoTestQueryKeys.byTimezone('newyork'))).toBeDefined();
	});

	it('crypto-test swallows a server failure, leaving the cache empty for the client', async () => {
		get.mockImplementation(async () => {
			throw new Error('upstream down');
		});
		const qc = client();
		expect(await prefetchCryptoTest(qc, 'rio')).toBeUndefined();
		expect(qc.getQueryData(cryptoTestQueryKeys.byTimezone('rio'))).toBeUndefined();
	});

	it('single story fetches the history window of one chart', async () => {
		get.mockResolvedValue({ data: { pair: 'polygon-ethusd', data: [ROW], count: 1 } });
		const qc = client();
		await prefetchPairHistory(qc, 'peth', PAIR_HISTORY_WINDOW);
		expect(get.mock.calls[0]?.[1]).toEqual({ params: { limit: PAIR_HISTORY_WINDOW } });
		expect(qc.getQueryData(pairsQueryKeys.history('peth', PAIR_HISTORY_WINDOW))).toBeDefined();
	});

	it('single story swallows a server failure', async () => {
		get.mockImplementation(async () => {
			throw new Error('boom');
		});
		const qc = client();
		expect(await prefetchPairHistory(qc, 'peth', PAIR_HISTORY_WINDOW)).toBeUndefined();
	});

	it('pipeline prefetches a valid range under the range key', async () => {
		get.mockResolvedValue({ data: { data: { peth: [ROW] }, total: 1 } });
		const qc = client();
		await prefetchPipeline(qc, range);
		expect(get.mock.calls[0]?.[1]).toEqual({
			params: { date_from: '2026-09-01', date_to: '2026-09-30', limit: 5000 },
		});
		expect(qc.getQueryData(pipelineQueryKeys.range(range))).toBeDefined();
	});

	it('pipeline sends no request for an inverted range', async () => {
		await prefetchPipeline(client(), { ...range, from: '2026-10-01' });
		expect(get).not.toHaveBeenCalled();
	});

	it('pipeline swallows a server failure', async () => {
		get.mockImplementation(async () => {
			throw new Error('boom');
		});
		expect(await prefetchPipeline(client(), range)).toBeUndefined();
	});
});
