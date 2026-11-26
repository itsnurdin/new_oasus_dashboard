import { describe, expect, it } from 'vitest';
import { groupByMinute } from '@/app/(dashboard)/set-story/_lib/group-by-minute';
import { sstRecordSchema } from '@/schemas/sst';

/** Nothing hide at the boundary: an odd record is kept (raw), never fails the day's payload. */
const base = {
	id: 31978,
	timestamp: '2026-09-08T02:55:00+00:00',
	date: '2026-09-08',
	story_action: 'regSVA',
	type: null,
	detection_zone: 'Postzone',
	status: '#dePrio',
	pips: null,
	aq_num: null,
	aq_type: null,
	action: null,
};

describe('sstRecordSchema tolerance', () => {
	it('keeps string glossary tokens verbatim', () => {
		const parsed = sstRecordSchema.parse({ ...base, glossary: ['pass RTQ - {tag}'] });
		expect(parsed.glossary).toEqual(['pass RTQ - {tag}']);
	});

	it('normalises a null glossary to []', () => {
		expect(sstRecordSchema.parse({ ...base, glossary: null }).glossary).toEqual([]);
	});

	it('keeps a non-string glossary item as its JSON text', () => {
		const parsed = sstRecordSchema.parse({ ...base, glossary: ['a', 7, { x: 1 }, null] });
		expect(parsed.glossary).toEqual(['a', '7', '{"x":1}', 'null']);
	});

	it('accepts an empty timestamp and gives it its own raw minute row', () => {
		const parsed = sstRecordSchema.parse({ ...base, timestamp: '', glossary: [] });
		const rows = groupByMinute([parsed]);
		expect(rows).toHaveLength(1);
		expect(rows[0].key).toBe('raw:');
		expect(rows[0].records).toHaveLength(1);
	});
});
