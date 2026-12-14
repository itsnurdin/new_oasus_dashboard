import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AxiosInstance } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME, PIPELINE_STALE_TIME } from '@/config/cache';
import { ProblemError } from '@/lib/api/problem';
import { routes } from '@/routes';
import { pipelineLiveStatusWireSchema } from '@/schemas/pipeline';
import { pipelineAllQueryOptions } from '@/services/pipeline/get-pipeline-all';
import { pipelineLiveStatusQueryOptions } from '@/services/pipeline/get-pipeline-live-status';
import { toPipelineLiveStatus } from '@/services/pipeline/mappers';
import { pipelineQueryKeys } from '@/services/pipeline/query-keys';
import { requestPipelineLiveStatus } from '@/services/pipeline/requests';
import { liveDaysOf, openLiveDaysOf, withLiveTradingDays } from '@/services/sst/mappers';

/**
 * D-48 (v0.1.30): GET /api/v2/pipeline/live-status, the live Single Story status. Synthetic contract fixtures
 * (contracts/fixtures/synthetic), never the VM. Same day shape as the sst live status, plus `horizon_td`.
 */
const SYNTHETIC = join(process.cwd(), '..', 'contracts', 'fixtures', 'synthetic');
const hasSynthetic = existsSync(join(SYNTHETIC, 'INDEX.json'));
const fixture = (path: string): unknown => JSON.parse(readFileSync(join(SYNTHETIC, path), 'utf8'));

const ON = 'pipeline-live-status/serving-on__open-and-final.json';
const OFF = 'pipeline-live-status/serving-off.json';

describe('pipeline live-status schema and mapper', () => {
	it.skipIf(!hasSynthetic)(
		'parses the synthetic bodies and maps the horizon and the days',
		() => {
			const on = toPipelineLiveStatus(pipelineLiveStatusWireSchema.parse(fixture(ON)));
			expect(on.servingEnabled).toBe(true);
			expect(on.horizonTd).toBe('2026-11-30');
			expect(on.days.map((day) => day.tradingDay)).toEqual(['2026-12-15', '2026-12-14']);
			expect(on.days[0].rowsProvisional).toBe(42);
			expect(on.days[0].charts).toHaveLength(6);
			expect([...openLiveDaysOf(on)]).toEqual(['2026-12-15']);

			const off = toPipelineLiveStatus(pipelineLiveStatusWireSchema.parse(fixture(OFF)));
			expect(off).toEqual({
				servingEnabled: false,
				horizonTd: null,
				days: [],
				asOfEt: off.asOfEt,
			});
		},
	);

	it.skipIf(!hasSynthetic)(
		'drops the days when serving is off even if a payload lists one',
		() => {
			const body = pipelineLiveStatusWireSchema.parse(fixture(ON));
			const off = toPipelineLiveStatus({
				...body,
				data: { ...body.data, serving_enabled: false },
			});
			expect(off.days).toEqual([]);
			expect(liveDaysOf(off)).toEqual([]);
			expect(withLiveTradingDays([{ day: '2026-11-30', label: '29-30 Nov' }], off)).toEqual([
				{ day: '2026-11-30', label: '29-30 Nov' },
			]);
		},
	);

	it('rejects a body without horizon_td', () => {
		expect(
			pipelineLiveStatusWireSchema.safeParse({
				data: { serving_enabled: false, days: [] },
				meta: { total: 0, as_of_et: '2026-12-14T21:06:00-05:00' },
			}).success,
		).toBe(false);
	});
});

describe('requestPipelineLiveStatus', () => {
	it.skipIf(!hasSynthetic)('calls the v2 route through the BFF', async () => {
		const get = vi.fn().mockResolvedValue({ data: fixture(ON) });
		const result = await requestPipelineLiveStatus({ get } as unknown as AxiosInstance);
		expect(get).toHaveBeenCalledWith(routes.api.pipeline.liveStatus);
		expect(routes.api.pipeline.liveStatus).toBe('/v2/pipeline/live-status');
		expect(result.days).toHaveLength(2);
	});

	it('a payload outside the contract becomes a ProblemError', async () => {
		const get = vi.fn().mockResolvedValue({ data: { data: { serving_enabled: 'yes' } } });
		await expect(
			requestPipelineLiveStatus({ get } as unknown as AxiosInstance),
		).rejects.toBeInstanceOf(ProblemError);
	});
});

describe('polling (30 s only while a live day is open)', () => {
	it('the live status polls at LIVE_REFETCH_MS under its own key and never toasts', () => {
		const options = pipelineLiveStatusQueryOptions();
		expect(options.queryKey).toEqual(pipelineQueryKeys.liveStatus());
		expect(options.refetchInterval).toBe(LIVE_REFETCH_MS);
		expect(options.staleTime).toBe(LIVE_STALE_TIME);
		expect(options.meta).toEqual({ skipGlobalErrorToast: true });
		expect(pipelineLiveStatusQueryOptions(false).enabled).toBe(false);
	});

	it('the pipeline rows poll only with live = true, with the same query key', () => {
		const range = { from: '2026-12-14', to: '2026-12-15', limit: 5000 };
		const plain = pipelineAllQueryOptions(range, true);
		const live = pipelineAllQueryOptions(range, true, true);
		expect(plain.refetchInterval).toBeUndefined();
		expect(plain.staleTime).toBe(PIPELINE_STALE_TIME);
		expect(live.refetchInterval).toBe(LIVE_REFETCH_MS);
		expect(live.staleTime).toBe(LIVE_STALE_TIME);
		expect(live.queryKey).toEqual(plain.queryKey);
	});
});
