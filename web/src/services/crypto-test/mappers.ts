import { CHARTS, type ChartId, chartById } from '@/config/charts';
import type { QuoteTimezone } from '@/routes';
import type { CryptoTestWire } from '@/schemas/crypto-test';
import { toMarketRows } from '@/services/pairs/mappers';
import type { CryptoTest, UnmappedRows } from '@/types/crypto-test';
import type { MarketRow } from '@/types/pairs';

/** Payload key of a chart: its history pair with `-` -> `_` (`amarkets-ethusd` -> `amarkets_ethusd`). */
export function cryptoTestKeyOf(chart: ChartId): string {
	return chartById(chart).historyPair.replaceAll('-', '_');
}

/** `tz` = the requested variant; its rows carry that zone's wall-clock `time` (base = New York). */
export function toCryptoTest(body: CryptoTestWire, tz: QuoteTimezone): CryptoTest {
	const keyToChart = new Map(CHARTS.map((chart) => [cryptoTestKeyOf(chart.id), chart.id]));
	const byChart = Object.fromEntries(
		CHARTS.map((chart) => [chart.id, [] as MarketRow[]]),
	) as Record<ChartId, MarketRow[]>;
	const unmapped: UnmappedRows[] = [];
	for (const [key, rows] of Object.entries(body.data)) {
		const chart = keyToChart.get(key.toLowerCase());
		if (chart) byChart[chart] = toMarketRows(rows, tz);
		else unmapped.push({ key, rows: toMarketRows(rows, tz) });
	}
	return {
		timezone: body.timezone,
		count: body.count,
		fetchedAt: body.timestamp ?? null,
		byChart,
		unmapped,
	};
}

/** Total rows across every key (mapped or not). */
export function cryptoTestRowCount(test: CryptoTest): number {
	const mapped = Object.values(test.byChart).reduce((sum, rows) => sum + rows.length, 0);
	return test.unmapped.reduce((sum, entry) => sum + entry.rows.length, mapped);
}
