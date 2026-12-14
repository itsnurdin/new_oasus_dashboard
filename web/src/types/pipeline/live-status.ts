import type { SstLiveDay } from '@/types/sst';

/**
 * Domain shape of the live Single Story status (D-48), mapped from `GET /api/v2/pipeline/live-status`. The days have
 * the sst live-day shape (counts are pipeline rows); `days` is always empty and `horizonTd` null while serving is off.
 * It is assignable to `SstLiveStatus`, so the live-day helpers of `services/sst/mappers.ts` read it too.
 */
export interface PipelineLiveStatus {
	readonly servingEnabled: boolean;
	/** Trading day of the api_v1 pipeline release; live rows are served for later days only. */
	readonly horizonTd: string | null;
	readonly days: readonly SstLiveDay[];
	readonly asOfEt: string;
}
