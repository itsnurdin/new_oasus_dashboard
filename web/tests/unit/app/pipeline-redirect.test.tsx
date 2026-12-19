import { beforeEach, describe, expect, it, vi } from 'vitest';

const redirect = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ redirect }));

import PipelineRedirect from '@/app/(dashboard)/pipeline/page';

/** /pipeline is a legacy path that redirects to /tsp-log; it carries the global zone (D-c), never the rest of the query. */
beforeEach(() => redirect.mockReset());

describe('/pipeline redirect', () => {
	it('goes to /tsp-log and drops the query string for Zone 1 / no zone', async () => {
		await PipelineRedirect({ searchParams: Promise.resolve({ start: '2026-09-08' }) });
		expect(redirect).toHaveBeenLastCalledWith('/tsp-log');
		await PipelineRedirect({ searchParams: Promise.resolve({ zone: 'Zone 1' }) });
		expect(redirect).toHaveBeenLastCalledWith('/tsp-log');
		await PipelineRedirect({ searchParams: Promise.resolve({ zone: '' }) });
		expect(redirect).toHaveBeenLastCalledWith('/tsp-log');
	});

	it('carries a non-default zone verbatim, also a hand-typed one', async () => {
		await PipelineRedirect({
			searchParams: Promise.resolve({ zone: 'Zone 2', start: '2026-09-08' }),
		});
		expect(redirect).toHaveBeenLastCalledWith('/tsp-log?zone=Zone+2');
		await PipelineRedirect({ searchParams: Promise.resolve({ zone: 'Zone 9' }) });
		expect(redirect).toHaveBeenLastCalledWith('/tsp-log?zone=Zone+9');
	});
});
