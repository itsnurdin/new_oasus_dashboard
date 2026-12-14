import type { TradingDay } from '@/lib/trading-day';
import { openLiveDaysOf } from '@/services/sst/mappers';
import type { PipelineLiveStatus } from '@/types/pipeline';

/**
 * D-48: the open (not final) live Single Story trading days that the page range shows. Only their queries poll at
 * LIVE_REFETCH_MS; none while the status is unknown (loading, 503 ledger not installed) or serving is off.
 */
export function openLiveDaysInRange(
	live: PipelineLiveStatus | undefined,
	shown: readonly TradingDay[],
): ReadonlySet<TradingDay> {
	const open = openLiveDaysOf(live);
	return new Set(shown.filter((day) => open.has(day)));
}
