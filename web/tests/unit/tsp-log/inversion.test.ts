import { describe, expect, it } from 'vitest';
import {
	brokerOrderOf,
	invOf,
	phaseOfType,
	sideOfType,
	storyLabelOf,
} from '@/app/(dashboard)/tsp-log/_lib/inversion';

/**
 * Side and broker order of the TSP Log (operator decisions D-51, D60): no inversion in tSP; in
 * an iSP the broker order is the OPPOSITE of the side as read, and the close of an inverted position closes the ticket
 * that was opened (the opposite of the broker open side).
 */
describe('sideOfType / phaseOfType: the prefix of EntryType / ExitType', () => {
	it.each([
		['BA(o)-1', 'Buy', 'open'],
		['BA(o)-n', 'Buy', 'open'],
		['SA(o)-2', 'Short', 'open'],
		['FSA(o)-n', 'Shadow', 'open'],
		['BA(c)-2', 'Buy', 'close'],
		['SA(c)-MR1END', 'Short', 'close'],
		['FSA(c)-3', 'Shadow', 'close'],
		['BA(c)', 'Buy', 'close'],
		[' SA(o)-1 ', 'Short', 'open'],
	])('%j is side %s, phase %s', (value, side, phase) => {
		expect(sideOfType(value)).toBe(side);
		expect(phaseOfType(value)).toBe(phase);
	});

	it('an empty value has no side and no phase, an unknown value is "?" with no phase', () => {
		expect(sideOfType('')).toBeNull();
		expect(phaseOfType('')).toBeNull();
		expect(sideOfType('MCEND-x')).toBe('?');
		expect(phaseOfType('MCEND-x')).toBeNull();
		expect(sideOfType('XBA(o)-1')).toBe('?');
	});
});

describe('invOf: the InV prefix of a Set Story label', () => {
	it.each([
		['InV FrA1-nMR AO', { label: 'FrA1-nMR AO', phase: 'open' }],
		['InV FrA2-cMR AC', { label: 'FrA2-cMR AC', phase: 'close' }],
		['InV  FrA1-nMR AC ', { label: 'FrA1-nMR AC', phase: 'close' }],
		['InV nMRE-Landing', { label: 'nMRE-Landing', phase: null }],
	])('%j is an InV record', (storyAction, expected) => {
		expect(invOf(storyAction)).toEqual(expected);
	});

	it.each([['FrA1-nMR AO'], ['Inversion-nP-1SP'], ['InVx FrA1 AO'], [''], [null]])(
		'%j is no InV record (the InV prefix is a Set Story word only)',
		(storyAction) => {
			expect(invOf(storyAction)).toBeNull();
		},
	);
});

describe('storyLabelOf: one AQGTAtype part without its {tag}', () => {
	it('drops a trailing {range} tag and trims', () => {
		expect(storyLabelOf('FrA1-nMR AO {FSP range = 14 minutes}')).toBe('FrA1-nMR AO');
		expect(storyLabelOf('  FrA2-nMR AO ')).toBe('FrA2-nMR AO');
		expect(storyLabelOf('regSVA {EZreg range = 4 minutes}')).toBe('regSVA');
	});
});

describe('brokerOrderOf', () => {
	it.each([
		// as read (tSP, or an iSP row that is no InV record)
		['Buy', 'open', false, 'Open LONG (BUY)'],
		['Short', 'open', false, 'Open SHORT (SELL)'],
		['Buy', 'close', false, 'Close LONG (SELL)'],
		['Short', 'close', false, 'Close SHORT (BUY)'],
		// inverted (an InV record inside an iSP window): the opposite of what is read
		['Buy', 'open', true, 'Open SHORT (SELL)'],
		['Short', 'open', true, 'Open LONG (BUY)'],
		['Buy', 'close', true, 'Close SHORT (BUY)'],
		['Short', 'close', true, 'Close LONG (SELL)'],
	] as const)('%s %s inverted=%s -> %s', (side, phase, inverted, expected) => {
		expect(brokerOrderOf(side, phase, inverted)).toBe(expected);
	});

	it('the close of an inverted position is the opposite of its broker open side', () => {
		// read Buy open -> broker SELL; its read close BA(c) -> broker BUY (closes the short).
		expect(brokerOrderOf('Buy', 'open', true)).toBe('Open SHORT (SELL)');
		expect(brokerOrderOf('Buy', 'close', true)).toBe('Close SHORT (BUY)');
		// read Short open -> broker BUY; its read close SA(c) -> broker SELL (closes the long).
		expect(brokerOrderOf('Short', 'open', true)).toBe('Open LONG (BUY)');
		expect(brokerOrderOf('Short', 'close', true)).toBe('Close LONG (SELL)');
	});

	it('a shadow action is never an order, whatever the inversion', () => {
		expect(brokerOrderOf('Shadow', 'open', false)).toBe('No order (shadow)');
		expect(brokerOrderOf('Shadow', 'close', true)).toBe('No order (shadow)');
	});

	it('an unknown side or phase is "?", never a guess; no side at all is null', () => {
		expect(brokerOrderOf('?', 'open', true)).toBe('?');
		expect(brokerOrderOf('Buy', null, false)).toBe('?');
		expect(brokerOrderOf(null, null, false)).toBeNull();
	});
});
