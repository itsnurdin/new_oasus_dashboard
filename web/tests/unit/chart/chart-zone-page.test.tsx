// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PriceState } from '@/app/(dashboard)/chart/_components/price-state';
import ChartPage from '@/app/(dashboard)/chart/page';
import type { PairCandles } from '@/types/pairs';

/**
 * The server entry prefetches with the zone of the URL, and only a non-default zone rides on the requests (Zone 1 keys
 * and bodies stay as they were). A zone without a configured window prefetches no candles.
 */
const state = vi.hoisted(() => ({
	pipeline: [] as Record<string, unknown>[],
	candles: [] as Record<string, unknown>[],
}));

vi.mock('@/lib/auth/require-session', () => ({ requireSession: async () => undefined }));
vi.mock('@/services/pipeline/prefetch.server', () => ({
	prefetchPipeline: async (_client: unknown, range: Record<string, unknown>) => {
		state.pipeline.push(range);
	},
}));
vi.mock('@/services/pairs/prefetch.server', () => ({
	prefetchPairCandles: async (_client: unknown, params: Record<string, unknown>) => {
		state.candles.push(params);
	},
}));
vi.mock('@/app/(dashboard)/chart/client', () => ({ ChartClient: () => <div /> }));

const RANGE = { start: '2026-09-08', end: '2026-09-08' };

async function run(search: Record<string, string>) {
	await ChartPage({ searchParams: Promise.resolve({ ...RANGE, ...search }) });
}

beforeEach(() => {
	state.pipeline = [];
	state.candles = [];
});
afterEach(cleanup);

describe('Chart page prefetch', () => {
	it('Zone 1 (no param and ?zone=Zone 1): no zone on either prefetch', async () => {
		await run({});
		await run({ zone: 'Zone 1' });
		expect(state.pipeline).toHaveLength(2);
		for (const range of state.pipeline) expect('zone' in range).toBe(false);
		expect(state.candles).toHaveLength(2);
		for (const params of state.candles) expect('zone' in params).toBe(false);
	});

	it('Zone 2: the zone rides on the pipeline and the candle prefetch', async () => {
		await run({ zone: 'Zone 2', tf: '240' });
		expect(state.pipeline[0]).toMatchObject({ zone: 'Zone 2' });
		expect(state.candles[0]).toMatchObject({ zone: 'Zone 2', tf: 240, chart: 'peth' });
	});

	it('an unconfigured zone prefetches the pipeline verbatim and no candles', async () => {
		await run({ zone: 'Zone 9' });
		expect(state.pipeline[0]).toMatchObject({ zone: 'Zone 9' });
		expect(state.candles).toHaveLength(0);
	});
});

describe('PriceState names the zone', () => {
	const empty: PairCandles = {
		chart: 'peth',
		tf: 15,
		from: '2026-09-08',
		to: '2026-09-08',
		total: 0,
		first: null,
		last: null,
		candles: [],
	};

	it('Zone 1 text is unchanged', () => {
		render(
			<PriceState
				chart="peth"
				rangeText="7-8 Sep"
				series={empty}
				error={null}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText('No candles for peth · 7-8 Sep')).toBeTruthy();
	});

	it('a named zone is part of the title', () => {
		render(
			<PriceState
				chart="peth"
				rangeText="7-8 Sep"
				zone="Zone 2"
				series={empty}
				error={null}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText('No candles for peth · 7-8 Sep · Zone 2')).toBeTruthy();
	});

	it('an unconfigured zone says the window is not configured', () => {
		render(
			<PriceState
				chart="peth"
				rangeText="7-8 Sep"
				zone="Zone 9"
				unconfigured
				series={undefined}
				error={null}
				onRetry={() => undefined}
			/>,
		);
		const node = document.querySelector('[data-state="zone-not-configured"]');
		expect(node?.textContent).toContain('window for this zone is not configured');
		expect(node?.textContent).toContain('Zone 9');
	});
});
