// Run: node --test scripts/lib/fixture-counts.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeSnapshot, diffSnapshots, indexWithSnapshot, septDays } from './fixture-counts.mjs';

function fakeReader({ perDay = 3, all = 100, zone1 = 99, pipeline = 7 } = {}) {
	return (rel) => {
		if (rel.startsWith('sst-list/date_filter_')) return { count: perDay };
		if (rel === 'sst-list/_.json') return { count: all };
		if (rel === 'sst-zones/_.json') return { zones: [{ zone: 'Zone 1', count: zone1 }, { zone: '', count: 1 }] };
		if (rel.startsWith('pipeline-pair/')) return { count: pipeline };
		throw new Error(`unexpected ${rel}`);
	};
}

test('computeSnapshot sums the per-day and per-chart counts', () => {
	const s = computeSnapshot(fakeReader(), '2026-11-27T00:00:00.000Z');
	assert.equal(s.capturedAt, '2026-11-27T00:00:00.000Z');
	assert.equal(s.sstTotal, 100);
	assert.equal(s.sstSeptTotal, 90);
	assert.equal(Object.keys(s.sstSeptPerDay).length, 30);
	assert.equal(s.sstSeptPerDay['2026-09-30'], 3);
	assert.equal(s.sstZone1Total, 99);
	assert.equal(s.pipelineSeptTotal, 42);
	assert.deepEqual(Object.keys(s.pipelineSeptPerChart), ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc']);
});

test('computeSnapshot omits sstZone1Total when Zone 1 is absent', () => {
	const reader = (rel) => (rel === 'sst-zones/_.json' ? { zones: [] } : fakeReader()(rel));
	assert.equal('sstZone1Total' in computeSnapshot(reader, 'x'), false);
});

test('diffSnapshots reports a hand-edited count and is empty for equal snapshots', () => {
	const a = computeSnapshot(fakeReader(), 'x');
	assert.deepEqual(diffSnapshots(a, structuredClone(a)), []);
	const edited = structuredClone(a);
	edited.sstSeptPerDay['2026-09-05'] = 4;
	const lines = diffSnapshots(edited, a);
	assert.equal(lines.length, 1);
	assert.match(lines[0], /sstSeptPerDay\.2026-09-05/);
});

test('indexWithSnapshot keeps head keys, places snapshot before entries, ends with LF', () => {
	const text = indexWithSnapshot({ capturedAt: 'c', source: 's', count: 1, entries: [{ file: 'f' }] }, { sstTotal: 1 });
	assert.deepEqual(Object.keys(JSON.parse(text)), ['capturedAt', 'source', 'count', 'snapshot', 'entries']);
	assert.ok(text.endsWith('}\n'));
	assert.equal(septDays().length, 30);
});
