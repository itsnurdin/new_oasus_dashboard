// Run: node --test scripts/lib/synthetic-fixtures.test.mjs
// Contract tests for the max_cap fields and the candles route (D23-D26), plus the checker for
// contracts/fixtures/synthetic (hand-written bodies, never part of the live v1 snapshot).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { makeReadJson } from './fixture-counts.mjs';
import { validate } from './schema-check.mjs';
import { coveredTemplates, loadSyntheticIndex, verifySyntheticFixtures } from './synthetic-fixtures.mjs';
import { parseYamlSubset } from './yaml-subset.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const spec = parseYamlSubset(readFileSync(join(repoRoot, 'contracts', 'openapi.yaml'), 'utf8'));
const dir = join(repoRoot, 'contracts', 'fixtures', 'synthetic');
const schemas = spec.components.schemas;
const candlesOp = spec.paths['/api/v2/pairs/{chart}/candles'].get;

function param(name) {
	return candlesOp.parameters.find((p) => p.name === name);
}

function load() {
	return { index: loadSyntheticIndex(dir), readJson: makeReadJson(dir) };
}

// A reader that serves a mutated copy of one fixture file.
function mutated(file, change) {
	const { index, readJson } = load();
	const reader = (rel) => {
		const body = structuredClone(readJson(rel));
		if (rel === file) change(body);
		return body;
	};
	return { index, reader };
}

test('v1 and v2 sst record schemas carry optional nullable max_cap and max_cap_cum (D25, D26)', () => {
	for (const name of ['SstRow', 'SstGroupedRecord', 'SstDayRecordV2']) {
		const schema = schemas[name];
		for (const field of ['max_cap', 'max_cap_cum']) {
			assert.deepEqual(schema.properties[field].type, ['number', 'null'], `${name}.${field} type`);
			assert.equal(schema.required.includes(field), false, `${name}.${field} must stay optional`);
		}
		assert.match(schema.properties.max_cap.description, /D25/);
		assert.match(schema.properties.max_cap.description, /D26/);
		assert.match(schema.properties.max_cap_cum.description, /D25/);
		assert.match(schema.properties.max_cap_cum.description, /D26/);
	}
});

test('a v1 sst row without the new fields still validates (v1 clients and golden fixtures)', () => {
	const row = {
		id: 1, timestamp: '2026-09-01T12:37:00+00:00', date: '2026-09-01', pair: 'poly-ethusd', story_action: 'x',
		type: 'Action Close', zone: 'Zone 1', detection_zone: 'Postzone', status: 'None', pips: null, aq_num: null,
		aq_type: null, action: null, glossary: [], created_at: null,
	};
	assert.deepEqual(validate(spec, schemas.SstRow, row), []);
	assert.deepEqual(validate(spec, schemas.SstRow, { ...row, max_cap: 1.5, max_cap_cum: null }), []);
	assert.notDeepEqual(validate(spec, schemas.SstRow, { ...row, max_cap: 'x' }), []);
});

test('candles route: tf enum, default, 422 for the window rule, 503 for the missing price feed', () => {
	assert.deepEqual(param('tf').schema.enum, [1, 5, 15, 60, 240]);
	assert.equal(param('tf').schema.default, 15);
	assert.equal(candlesOp['x-status'], undefined, 'served by the Go API since the GO-API stage');
	assert.deepEqual(Object.keys(candlesOp.responses).sort(), ['200', '404', '422', '503']);
	const text = `${candlesOp.description} ${param('from').description} ${param('to').description}`;
	assert.match(text, /17:00/);
	assert.match(text, /31/);
});

test('candles meta carries first and last (nullable) next to the old fields', () => {
	const meta = schemas.CandleSeriesV2.properties.meta;
	assert.deepEqual(meta.required, ['chart', 'tf', 'from', 'to', 'total', 'first', 'last']);
	assert.deepEqual(meta.properties.first.type, ['string', 'null']);
	assert.deepEqual(meta.properties.last.type, ['string', 'null']);
});

test('the synthetic fixtures are named synthetic and verify clean', () => {
	const { index, readJson } = load();
	assert.match(index.provenance, /synthetic/i);
	assert.deepEqual(verifySyntheticFixtures(spec, index, readJson, dir), []);
});

test('the synthetic set covers 200 with data, 200 empty, 422, 503 and both sst shapes', () => {
	const { index } = load();
	const keys = new Set(index.entries.map((e) => `${e.pathTemplate} ${e.status}`));
	for (const k of [
		'/api/v2/pairs/{chart}/candles 200', '/api/v2/pairs/{chart}/candles 422', '/api/v2/pairs/{chart}/candles 503',
		'/api/v2/sst/day/{day} 200', '/api/v1/sst/ 200', '/api/v1/sst/grouped 200',
	]) assert.ok(keys.has(k), `missing synthetic fixture for ${k}`);
	const { readJson } = load();
	const empties = index.entries.filter((e) => e.pathTemplate.includes('candles') && e.status === 200)
		.filter((e) => readJson(e.file).data.length === 0);
	assert.ok(empties.length >= 1, 'an empty window fixture (200, data [])');
	const nullEdges = empties.some((e) => readJson(e.file).meta.first === null);
	assert.ok(nullEdges, 'a chart with no stored minute (first and last null)');
});

test('checker rejects a candle off the 17:00 ET bucket grid', () => {
	const file = 'candles/peth__tf15__gap.json';
	const { index, reader } = mutated(file, (b) => { b.data[1].time = b.data[1].time.replace(/\d\d:\d\d:00$/, '17:07:00'); });
	assert.ok(verifySyntheticFixtures(spec, index, reader, dir).some((l) => /grid|align/i.test(l)));
});

test('checker rejects high below low, unsorted time, a wrong total and a candle outside the window', () => {
	const file = 'candles/peth__tf15__gap.json';
	const cases = [
		[(b) => { b.data[0].high = b.data[0].low - 1; }, /high/],
		[(b) => { b.data.reverse(); }, /ascending|order/i],
		[(b) => { b.meta.total += 1; }, /total/],
		[(b) => { b.data[0].time = '2020-01-01 17:00:00'; }, /window/],
	];
	for (const [change, pattern] of cases) {
		const { index, reader } = mutated(file, change);
		assert.ok(verifySyntheticFixtures(spec, index, reader, dir).some((l) => pattern.test(l)), String(pattern));
	}
});

test('checker rejects a schema violation and an unindexed or missing file', () => {
	const { index, reader } = mutated('candles/peth__tf15__gap.json', (b) => { delete b.meta.first; });
	assert.ok(verifySyntheticFixtures(spec, index, reader, dir).length > 0);
	const missing = structuredClone(load().index);
	missing.entries.push({ ...missing.entries[0], file: 'candles/nope.json' });
	assert.ok(verifySyntheticFixtures(spec, missing, load().readJson, dir).some((l) => /nope\.json/.test(l)));
	const orphan = structuredClone(load().index);
	orphan.entries.pop();
	assert.ok(verifySyntheticFixtures(spec, orphan, load().readJson, dir).some((l) => /not in INDEX/i.test(l)));
});

test('checker rejects a negative max_cap_cum and a lone max_cap (D26: both or neither), accepts cum below V', () => {
	const file = 'sst-day/2026-09-08__max-cap.json';
	const find = (b) => b.data.flatMap((c) => c.records).filter((r) => r.max_cap != null);
	const a = mutated(file, (b) => { find(b)[0].max_cap_cum = -1; });
	assert.ok(verifySyntheticFixtures(spec, a.index, a.reader, dir).some((l) => /max_cap_cum/.test(l)));
	const b2 = mutated(file, (b) => { find(b)[0].max_cap_cum = null; });
	assert.ok(verifySyntheticFixtures(spec, b2.index, b2.reader, dir).some((l) => /both|max_cap/.test(l)));
	const c = mutated(file, (b) => { const r = find(b)[0]; r.max_cap = 22.8; r.max_cap_cum = 0; });
	assert.deepEqual(verifySyntheticFixtures(spec, c.index, c.reader, dir), []);
});

test('coveredTemplates: a served route with no live capture is covered by a synthetic 200 body, not by an error body', () => {
	const live = { entries: [{ pathTemplate: '/api/v1/sst/dates', status: 200 }] };
	const covered = coveredTemplates(live, loadSyntheticIndex(dir));
	assert.ok(covered.has('/api/v1/sst/dates'));
	assert.ok(covered.has('/api/v2/pairs/{chart}/candles'));

	const errorsOnly = { entries: [{ pathTemplate: '/api/v2/x', status: 422 }] };
	assert.equal(coveredTemplates({ entries: [] }, errorsOnly).has('/api/v2/x'), false);
	assert.equal(coveredTemplates(live, null).has('/api/v1/sst/dates'), true, 'no synthetic folder is fine');
});

test('pipeline live-status (D-48): checker applies the live rules and the horizon rules', () => {
	const file = 'pipeline-live-status/serving-on__open-and-final.json';
	const { index, readJson } = load();
	assert.deepEqual(verifySyntheticFixtures(spec, index, readJson, dir), []);
	const cases = [
		[(b) => { b.data.horizon_td = b.data.days[0].trading_day; }, /horizon/],
		[(b) => { b.data.days.reverse(); }, /newest-first/],
		[(b) => { b.meta.total += 1; }, /total/],
	];
	for (const [change, pattern] of cases) {
		const { index: i, reader } = mutated(file, change);
		assert.ok(verifySyntheticFixtures(spec, i, reader, dir).some((l) => pattern.test(l)), String(pattern));
	}
	const off = mutated('pipeline-live-status/serving-off.json', (b) => { b.data.horizon_td = '2026-11-30'; });
	assert.ok(verifySyntheticFixtures(spec, off.index, off.reader, dir).some((l) => /horizon_td/.test(l)));
});
