// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ChartClient } from '@/app/(dashboard)/chart/client';
import { SetStoryClient } from '@/app/(dashboard)/set-story/client';
import { SingleStoryClient } from '@/app/(dashboard)/single-story/[chart]/client';
import { PipelineClient } from '@/app/(dashboard)/tsp-log/client';
import { DeskPanel } from '@/components/layout/desk/desk-panel';
import { pipelineQueryKeys } from '@/services/pipeline/query-keys';
import { sstQueryKeys } from '@/services/sst/query-keys';

vi.mock('next/navigation', () => ({
	usePathname: () => '/set-story',
	useSearchParams: () => new URLSearchParams(),
}));

const DAY = '2026-09-30';

/** A query client the way the browser has it after HydrationBoundary: lookups and the day cached. */
function warmClient(): QueryClient {
	const client = new QueryClient();
	client.setQueryData(sstQueryKeys.dates(), [{ day: DAY, label: '29-30 Sep' }]);
	client.setQueryData(sstQueryKeys.zones(), [
		{ zone: 'Zone 1', count: 3 },
		{ zone: 'Zone 2', count: 2 },
	]);
	client.setQueryData(sstQueryKeys.grouped({ day: DAY, zone: 'Zone 1' }), []);
	client.setQueryData(sstQueryKeys.grouped({ day: DAY, zone: 'Zone 2' }), []);
	return client;
}

/**
 * An explicit range: the server page prefetches the pipeline rows, so BOTH renders hold them. The
 * lookups (dates, zones, sst day) exist only in the browser cache, created by a layout component.
 */
function pipelineData() {
	return {
		range: { from: '2026-09-28', to: '2026-10-01', limit: 5000 },
		columns: [],
		byChart: { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] },
		total: 0,
		capped: [],
		unmapped: [],
	};
}
function withPipeline(client: QueryClient): QueryClient {
	client.setQueryData(
		pipelineQueryKeys.range({ from: '2026-09-28', to: '2026-10-01', limit: 5000 }),
		pipelineData(),
	);
	return client;
}

function html(client: QueryClient, search: string, ui: ReactElement): string {
	return renderToString(
		<QueryClientProvider client={client}>
			<NuqsTestingAdapter searchParams={search}>{ui}</NuqsTestingAdapter>
		</QueryClientProvider>,
	);
}

/**
 * Server render = cold cache (HydrationBoundary does not apply queries that a layout component
 * already created, and effects never run on the server). First client render = warm cache. Both
 * must produce the same markup, otherwise React logs hydration error #418.
 */
const CASES: [string, string, () => ReactElement][] = [
	['Set Story, default range', '', () => <SetStoryClient />],
	['Set Story, explicit day', `?start=${DAY}&end=${DAY}`, () => <SetStoryClient />],
	['Set Story, Zone 2', `?start=${DAY}&end=${DAY}&zone=Zone%202`, () => <SetStoryClient />],
	['Single Story, default range', '', () => <SingleStoryClient chartId="peth" />],
	[
		'Single Story, explicit day',
		`?start=${DAY}&end=${DAY}`,
		() => <SingleStoryClient chartId="peth" />,
	],
	['TSP Log, default range', '', () => <PipelineClient />],
	['TSP Log, explicit day', `?start=${DAY}&end=${DAY}`, () => <PipelineClient />],
	['Chart, default range', '', () => <ChartClient />],
	['Chart, explicit day', `?start=${DAY}&end=${DAY}`, () => <ChartClient />],
	['TelemetryDesk panel', `?start=${DAY}&end=${DAY}`, () => <DeskPanel />],
];

const PREFETCHED: [string, string, () => ReactElement][] = [
	['TSP Log, prefetched pipeline', `?start=${DAY}&end=${DAY}`, () => <PipelineClient />],
	['Chart, prefetched pipeline', `?start=${DAY}&end=${DAY}`, () => <ChartClient />],
];

describe('first render with a prefetched pipeline does not depend on the lookup cache', () => {
	it.each(PREFETCHED)('%s', (_name, search, ui) => {
		const server = html(withPipeline(new QueryClient()), search, ui());
		const client = html(withPipeline(warmClient()), search, ui());
		expect(client).toBe(server);
	});
});

describe('first render does not depend on the query cache', () => {
	it.each(CASES)('%s', (_name, search, ui) => {
		const server = html(new QueryClient(), search, ui());
		const client = html(warmClient(), search, ui());
		expect(client).toBe(server);
	});
});
