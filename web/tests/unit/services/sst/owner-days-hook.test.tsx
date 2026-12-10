// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSstOwnerDays } from '@/services/sst/get-sst-owner-days';

/**
 * D44 hook over a mocked transport: the state machine of the real `useQueries` composition (4 clock windows + the
 * pipeline chunks). The page must show a skeleton until everything answered: no record on the wrong day first.
 */
const get = vi.hoisted(() => vi.fn());
vi.mock('@/lib/axios/client', () => ({ axiosClient: { get } }));

const D0 = '2026-10-16';
const D1 = '2026-10-17';

const CLOSE = {
	id: 42125,
	timestamp: '2026-10-17T06:55:00+00:00',
	date: '2026-10-17',
	story_action: '0SP pink cMCE #Set=1',
	status: '#dePrio #iSP',
	glossary: [],
};

const ROWS = [
	{ time: '2026-10-16 09:00:00', MC_id: 'a', MR: '1', ExitType: '' },
	{ time: '2026-10-17 06:55:00', MC_id: 'a', MR: 'MCEND', ExitType: 'cMCE' },
];

interface Config {
	failPipeline?: boolean;
	delayPipeline?: Promise<void>;
}

function transport(config: Config = {}) {
	get.mockImplementation(async (url: string, options: { params: Record<string, string> }) => {
		if (url === '/sst/grouped') {
			const day = options.params.date_filter;
			const records = day === D1 ? [CLOSE] : [];
			return {
				data: {
					success: true,
					pairs_count: 1,
					data: [
						{
							pair: 'fx-ethusd',
							zone: 'Zone 1',
							status: records.length > 0 ? '#dePrio #iSP' : null,
							count: records.length,
							records,
						},
					],
				},
			};
		}
		await config.delayPipeline;
		if (config.failPipeline) throw new Error('pipeline down');
		const { date_from: from, date_to: to } = options.params;
		return {
			data: {
				data: {
					fxeth: ROWS.filter(
						(row) => row.time.slice(0, 10) >= from && row.time.slice(0, 10) <= to,
					),
				},
			},
		};
	});
}

function wrapper() {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	);
}

const fxeth = (state: ReturnType<typeof useSstOwnerDays>, day: string) =>
	state.byDay.get(day)?.charts.find((entry) => entry.key === 'fxeth');

beforeEach(() => {
	get.mockReset();
});

describe('useSstOwnerDays', () => {
	it('stays pending (no listing at all) until the clock windows and the pipeline chunks answered, then lists by owner day', async () => {
		let release: () => void = () => undefined;
		transport({ delayPipeline: new Promise<void>((resolve) => (release = resolve)) });
		const days = [D1];
		const { result } = renderHook(() => useSstOwnerDays(days, 'Zone 1'), {
			wrapper: wrapper(),
		});
		expect(result.current.status).toBe('pending');
		// the sst windows answer first; the page still must not show the clock-day listing
		await waitFor(() =>
			expect(get.mock.calls.filter(([url]) => url === '/sst/grouped').length).toBe(4),
		);
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(result.current.status).toBe('pending');
		expect(result.current.byDay.size).toBe(0);
		release();
		await waitFor(() => expect(result.current.status).toBe('ready'));
		expect(fxeth(result.current, D1)?.records).toEqual([]);
		expect(fxeth(result.current, D1)?.pointers?.[0]).toMatchObject({
			ownerDay: D0,
			recordIds: [42125],
		});
		expect(result.current.notice).toBeNull();
	});

	it('reads exactly the day and the three clock windows after it, and the pipeline in chunks of 8 dates', async () => {
		transport();
		const days = [D0];
		const { result } = renderHook(() => useSstOwnerDays(days, 'Zone 1'), {
			wrapper: wrapper(),
		});
		await waitFor(() => expect(result.current.status).toBe('ready'));
		const sst = get.mock.calls
			.filter(([url]) => url === '/sst/grouped')
			.map(([, options]) => options.params.date_filter)
			.sort();
		expect(sst).toEqual([D0, D1, '2026-10-18', '2026-10-19']);
		const pipeline = get.mock.calls.filter(([url]) => url === '/pipeline/all');
		expect(pipeline.length).toBeGreaterThanOrEqual(2);
		for (const [, options] of pipeline) {
			const span =
				(Date.parse(options.params.date_to) - Date.parse(options.params.date_from)) /
					86_400_000 +
				1;
			expect(span).toBe(8);
		}
		expect(fxeth(result.current, D0)?.records.map((record) => record.id)).toEqual([42125]);
	});

	it('falls back to the clock day and says so when the pipeline load fails', async () => {
		transport({ failPipeline: true });
		const days = [D1];
		const { result } = renderHook(() => useSstOwnerDays(days, 'Zone 1'), {
			wrapper: wrapper(),
		});
		await waitFor(() => expect(result.current.status).toBe('ready'));
		expect(fxeth(result.current, D1)?.records.map((record) => record.id)).toEqual([42125]);
		expect(result.current.notice).toContain('pipeline rows could not be loaded');
	});

	it('requests nothing while the zone is unknown', () => {
		transport();
		const days = [D1];
		const { result } = renderHook(() => useSstOwnerDays(days, undefined), {
			wrapper: wrapper(),
		});
		expect(result.current.status).toBe('pending');
		expect(get).not.toHaveBeenCalled();
	});
});
