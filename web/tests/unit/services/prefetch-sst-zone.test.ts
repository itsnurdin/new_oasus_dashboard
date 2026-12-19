import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('@/lib/axios/server', () => ({ axiosServer: { get } }));

import { prefetchSetStory, prefetchSstWinners } from '@/services/sst/prefetch.server';
import { sstQueryKeys } from '@/services/sst/query-keys';

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

beforeEach(() => {
	get.mockReset();
	get.mockImplementation(async (url: string, options?: { params?: Record<string, string> }) => {
		if (url === '/sst/zones') {
			return { data: { success: true, zones: [{ zone: 'Zone 2', count: 3 }] } };
		}
		if (url === '/sst/dates') return { data: { success: true, dates: ['2026-11-20'] } };
		if (url === '/sst/grouped') {
			return {
				data: { success: true, pairs_count: 0, data: [], zone: options?.params?.zone },
			};
		}
		if (url === '/sst/winners') return { data: { success: true, data: [] } };
		throw new Error(`unexpected ${url}`);
	});
});

describe('Set Story server prefetch follows the zone of the URL', () => {
	it('no zone in the URL is Zone 1 (never the first listed zone), dates keyed and requested as before', async () => {
		const qc = client();
		const params = await prefetchSetStory(qc, { day: null, zone: null });
		expect(params).toEqual({ day: '2026-11-20', zone: 'Zone 1' });
		expect(get).toHaveBeenCalledWith('/sst/dates');
		expect(qc.getQueryData(sstQueryKeys.dates())).toBeDefined();
	});

	it('a Zone 2 URL requests the dates of Zone 2 under the zone key and the grouped day of Zone 2', async () => {
		const qc = client();
		const params = await prefetchSetStory(qc, { day: null, zone: 'Zone 2' });
		expect(params).toEqual({ day: '2026-11-20', zone: 'Zone 2' });
		expect(get).toHaveBeenCalledWith('/sst/dates', { params: { zone: 'Zone 2' } });
		expect(qc.getQueryData(sstQueryKeys.dates('Zone 2'))).toBeDefined();
		expect(qc.getQueryData(sstQueryKeys.dates())).toBeUndefined();
		expect(get).toHaveBeenCalledWith('/sst/grouped', {
			params: { date_filter: '2026-11-20', zone: 'Zone 2' },
		});
	});

	it('winners prefetch keys its dates by the zone as well', async () => {
		const qc = client();
		await prefetchSstWinners(qc, { day: null, zone: 'Zone 2' });
		expect(qc.getQueryData(sstQueryKeys.dates('Zone 2'))).toBeDefined();
	});
});
