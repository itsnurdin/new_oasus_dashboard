import { describe, expect, it } from 'vitest';
import { recordTypeOf } from '@/app/(dashboard)/tsp-log/_lib/pips';

describe('recordTypeOf (D69 Status-column bullet)', () => {
	it('FrA rows are FrA, with the InV prefix and the | tail', () => {
		expect(recordTypeOf('FrA1-cMR AO')).toBe('FrA');
		expect(recordTypeOf('InV FrA2-nMR AC')).toBe('FrA');
		expect(recordTypeOf('FrA1-nMR AC | EZreg')).toBe('FrA');
	});
	it('every xPip row is xPip (AQH, vGVA, pink / Blue VA2, to eGVA)', () => {
		for (const action of [
			'nP-0SP AQH xPip',
			'P-offPost AQH xPip',
			'Blue vGVA xPip',
			'RT pink normal xPip',
			'RT Blue VA2 normal xPip',
			'Blue-VA2-XPip to eGVA',
		])
			expect(recordTypeOf(action)).toBe('xPip');
	});
	it('other rows and empty values have no bullet', () => {
		for (const action of ['FSP', 'cMCE', 'regSVA', '', null, undefined])
			expect(recordTypeOf(action)).toBeNull();
	});
});
