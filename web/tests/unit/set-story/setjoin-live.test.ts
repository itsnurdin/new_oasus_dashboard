import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { splitStoryAction, storyTokenRole } from '@/lib/glossary-tokens';
import { readSstDump } from './owner-day-helpers';

/**
 * D47 over the REAL data: the live sst table (read-only dump, `OWNER_SST_DUMP`, 1,883 rows after migration 103, which
 * carries the `#setjoin=N` rows); skipped without it or with an older dump that has none. Every `#setjoin=N` token of
 * every story_action is a Set-family token (role `set`, like `#Set=N`), the text splits back unchanged.
 */
const DUMP = process.env.OWNER_SST_DUMP ?? '';
const hasDump = DUMP !== '' && existsSync(DUMP);
const records = hasDump ? readSstDump(DUMP) : [];
const joined = records.filter((record) => /#setjoin=/.test(record.story_action ?? ''));

describe.skipIf(joined.length === 0)('real data: #setjoin=N on the sst story_action (D47)', () => {
	const tokens = joined.flatMap((record) => splitStoryAction(record.story_action));

	it('reads every #setjoin row of the dump and never loses a character when splitting', () => {
		expect([records.length, joined.length]).toEqual([1883, 167]);
		for (const record of joined)
			expect(splitStoryAction(record.story_action).join(' '), String(record.id)).toBe(
				(record.story_action ?? '').replace(/\s+/g, ' ').trim(),
			);
	});

	it('every #setjoin=N token (N >= 1) is a Set-family token, never the generic pill', () => {
		const join = tokens.filter((token) => token.startsWith('#setjoin='));
		const counts = new Map<string, number>();
		for (const token of join) counts.set(token, (counts.get(token) ?? 0) + 1);
		expect([...counts].sort()).toEqual([
			['#setjoin=1', 111],
			['#setjoin=2', 44],
			['#setjoin=3', 12],
		]);
		for (const token of join) expect(storyTokenRole(token), token).toBe('set');
	});

	it('#setjoin=N follows #Set=N in the same story_action; the real rows with N = 1 and N >= 2 are among them', () => {
		for (const record of joined) {
			const parts = splitStoryAction(record.story_action);
			const at = parts.findIndex((token) => token.startsWith('#setjoin='));
			expect(parts[at - 1], String(record.id)).toMatch(/^#Set=\d+$/);
		}
		const texts = new Set(joined.map((record) => record.story_action));
		expect(texts.has('RT pink normal xPip #Set=1 #setjoin=1')).toBe(true);
		expect(texts.has('0SP Blue cMCE #Set=0 #setjoin=1')).toBe(true);
		expect([...texts].some((text) => /#setjoin=([2-9]|\d\d)$/.test(text ?? ''))).toBe(true);
	});
});
