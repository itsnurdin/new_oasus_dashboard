import { describe, expect, it } from 'vitest';
import { type AdoptionInput, adoptSameMinuteIds } from '@/lib/mc-adoption';

const at = (minute: string | null, mcId: string, exitType = ''): AdoptionInput => ({
	minute,
	mcId,
	exitType,
});
const M = '2026-10-02 12:10';

describe('adoptSameMinuteIds (rule R1)', () => {
	it('adopts the id of the next row when it has the same minute, an id and an ExitType', () => {
		const rows = [at(M, ''), at(M, 'own', 'BA(c)-MCEND')];
		expect(adoptSameMinuteIds(rows)).toEqual(['own', 'own']);
	});

	it('does not adopt when the next row sits in another minute', () => {
		const rows = [at(M, ''), at('2026-10-02 12:11', 'own', 'BA(c)-MCEND')];
		expect(adoptSameMinuteIds(rows)).toEqual(['', 'own']);
	});

	it('does not adopt across a minute even when an id sits in the id-less row own minute', () => {
		const rows = [at(M, 'A'), at(M, ''), at('2026-10-02 12:11', 'B', 'BA(c)-MCEND')];
		expect(adoptSameMinuteIds(rows)).toEqual(['A', '', 'B']);
	});

	it('does not adopt from a next row without an ExitType', () => {
		expect(adoptSameMinuteIds([at(M, ''), at(M, 'own', '')])).toEqual(['', 'own']);
	});

	it('does not adopt from a previous row, only from the next one', () => {
		expect(adoptSameMinuteIds([at(M, 'own', 'BA(c)-MCEND'), at(M, '')])).toEqual(['own', '']);
	});

	it('does not adopt when the next row has no id itself', () => {
		expect(adoptSameMinuteIds([at(M, ''), at(M, '', 'BA(c)-MCEND')])).toEqual(['', '']);
	});

	it('does not adopt when two distinct ids share the minute', () => {
		const rows = [at(M, ''), at(M, 'one', 'BA(c)-MCEND'), at(M, 'two', '')];
		expect(adoptSameMinuteIds(rows)).toEqual(['', 'one', 'two']);
	});

	it('adopts when the same id fills the whole minute', () => {
		const rows = [at(M, ''), at(M, 'one', 'BA(c)-MCEND'), at(M, 'one', '')];
		expect(adoptSameMinuteIds(rows)).toEqual(['one', 'one', 'one']);
	});

	it('never adopts a row without a parseable minute', () => {
		expect(adoptSameMinuteIds([at(null, ''), at(null, 'own', 'x')])).toEqual(['', 'own']);
	});

	it('keeps a stored id and leaves the input untouched', () => {
		const rows = Object.freeze([Object.freeze(at(M, 'kept')), Object.freeze(at(M, ''))]);
		expect(adoptSameMinuteIds(rows)).toEqual(['kept', '']);
	});

	it('returns one id per input and handles an empty list', () => {
		expect(adoptSameMinuteIds([])).toEqual([]);
	});
});
