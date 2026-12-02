import { type ChartId, chartById } from '@/config/charts';

/**
 * The spread of a candle as text (D29). MT5 feeds (fx, amarkets) carry the broker spread in points
 * of the bucket's last stored minute; 0 is a real value. Polygon has no spread, so peth / pbtc say
 * so instead of a fake 0. A missing MT5 value reads '—'.
 */
export function spreadText(chart: ChartId, spread: number | null): string {
	if (chartById(chart).venue === 'Polygon') return 'no spread (Polygon)';
	return spread === null ? '—' : `${spread} pt`;
}
