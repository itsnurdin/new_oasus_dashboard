// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SetStoryClient } from '@/app/(dashboard)/set-story/client';
import { SingleStoryClient } from '@/app/(dashboard)/single-story/[chart]/client';
import { DeskPanel } from '@/components/layout/desk/desk-panel';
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
	client.setQueryData(sstQueryKeys.zones(), [{ zone: 'Zone 1', count: 3 }]);
	client.setQueryData(sstQueryKeys.grouped({ day: DAY, zone: 'Zone 1' }), []);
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
	['Single Story, default range', '', () => <SingleStoryClient chartId="peth" />],
	[
		'Single Story, explicit day',
		`?start=${DAY}&end=${DAY}`,
		() => <SingleStoryClient chartId="peth" />,
	],
	['TelemetryDesk panel', `?start=${DAY}&end=${DAY}`, () => <DeskPanel />],
];

describe('first render does not depend on the query cache', () => {
	it.each(CASES)('%s', (_name, search, ui) => {
		const server = html(new QueryClient(), search, ui());
		const client = html(warmClient(), search, ui());
		expect(client).toBe(server);
	});
});
