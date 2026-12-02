import { describe, expect, it } from 'vitest';
import { spreadText } from '@/app/(dashboard)/chart/_lib/spread';

/** D29: MT5 spread in broker points; Polygon has none (never a fake 0). */
describe('spreadText', () => {
	it.each([
		['aeth', 260, '260 pt'],
		['abtc', 0, '0 pt'],
		['fxbtc', 204, '204 pt'],
		['fxeth', null, '—'],
		['peth', null, 'no spread (Polygon)'],
		['pbtc', 5, 'no spread (Polygon)'],
	] as const)('%s %s -> %s', (chart, spread, text) => {
		expect(spreadText(chart, spread)).toBe(text);
	});
});
