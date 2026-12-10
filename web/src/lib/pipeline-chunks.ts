import { addTradingDays, type TradingDay } from '@/lib/trading-day';

/**
 * Fixed calendar chunks of pipeline dates (D44). The pipeline endpoint caps EACH chart at `PIPELINE_MAX_LIMIT` rows
 * (134-166 rows per chart per trading day), so a month in one request is cut and an MC start then looks later than it is.
 * Chunks of 8 dates stay far below the limit (about 1,330 rows per chart), are aligned to the epoch so every page asks
 * for the same chunks (one request, one cache entry per chunk) and a truncation can be told per chunk.
 */
export const PIPELINE_CHUNK_DAYS = 8;

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (day: TradingDay) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

/** The aligned chunks (inclusive dates) that cover `from..to`; an inverted span gives none. */
export function pipelineChunksOf(span: { from: TradingDay; to: TradingDay }): {
	from: TradingDay;
	to: TradingDay;
}[] {
	const first = dayNumber(span.from);
	const last = dayNumber(span.to);
	if (Number.isNaN(first) || Number.isNaN(last) || first > last) return [];
	const chunks: { from: TradingDay; to: TradingDay }[] = [];
	for (
		let start =
			first - (((first % PIPELINE_CHUNK_DAYS) + PIPELINE_CHUNK_DAYS) % PIPELINE_CHUNK_DAYS);
		start <= last;
		start += PIPELINE_CHUNK_DAYS
	) {
		const from = addTradingDays('1970-01-01', start);
		chunks.push({ from, to: addTradingDays(from, PIPELINE_CHUNK_DAYS - 1) });
	}
	return chunks;
}
