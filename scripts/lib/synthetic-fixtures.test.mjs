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
import { athensCandidates, athensWallSeconds, compareOrders, coveredTemplates, loadSyntheticIndex, verifySyntheticFixtures } from './synthetic-fixtures.mjs';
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

// D-56: every zone is a 24 h day with no dead window: Zone 2 [from-1 23:00, to 23:00), Zone 3 [from 05:00, to+1 05:00).
test('candles checker reads meta.zone: Zone 2 and Zone 3 are 24 h days anchored at their day start', () => {
	const file = 'candles/peth__tf15__zone-2.json';
	const lines = (change) => {
		const { index, reader } = mutated(file, change);
		return verifySyntheticFixtures(spec, index, reader, dir);
	};
	const bars = (zone, tf, times) => (b) => {
		b.meta.zone = zone;
		b.meta.tf = tf;
		b.data = times.map((time) => ({ time, open: 1, high: 2, low: 1, close: 1.5, volume: 1, spread: null }));
		b.meta.total = b.data.length;
	};
	assert.deepEqual(lines(() => {}), [], 'the committed Zone 2 fixture is clean');
	assert.deepEqual(lines(bars('Zone 2', 240, ['2026-09-07 23:00:00', '2026-09-08 15:00:00', '2026-09-08 19:00:00'])), [], 'the Zone 2 grid runs to 23:00');
	assert.deepEqual(lines(bars('Zone 2', 15, ['2026-09-08 17:00:00', '2026-09-08 22:45:00'])), [], '17:00-22:59 belongs to the Zone 2 day');
	const onZone1Grid = lines(bars('Zone 2', 240, ['2026-09-08 05:00:00']));
	assert.ok(onZone1Grid.some((l) => /grid/.test(l) && /23:00/.test(l)), 'a 17:00-anchored bucket is off the Zone 2 grid');
	assert.ok(lines(bars('Zone 2', 15, ['2026-09-07 22:45:00'])).some((l) => /outside the window/.test(l)), 'before from-1 23:00');
	assert.ok(lines(bars('Zone 2', 15, ['2026-09-08 23:00:00'])).some((l) => /outside the window/.test(l)), 'at to 23:00');
	assert.deepEqual(lines(bars('Zone 3', 240, ['2026-09-08 05:00:00', '2026-09-09 01:00:00'])), [], 'the Zone 3 day ends to+1 05:00');
	assert.ok(lines(bars('Zone 3', 15, ['2026-09-08 04:45:00'])).some((l) => /outside the window/.test(l)), 'before from 05:00');
	assert.ok(lines(bars('Zone 3', 15, ['2026-09-09 05:00:00'])).some((l) => /outside the window/.test(l)), 'at to+1 05:00');
	const unknown = lines((b) => { b.meta.zone = 'Zone 5'; });
	assert.ok(unknown.some((l) => /no configured clock/.test(l)), 'an unconfigured meta.zone is an error');
});

test('candles checker keeps the Zone 1 behaviour: 17:00 grid and a 17:00 window start', () => {
	const file = 'candles/peth__tf15__gap.json';
	const { index, reader } = mutated(file, (b) => { b.data[0].time = '2026-09-07 16:45:00'; b.data[0].open = b.data[0].close = b.data[0].high = b.data[0].low = 1; });
	assert.ok(verifySyntheticFixtures(spec, index, reader, dir).some((l) => /outside the window/.test(l)), 'a Zone 1 candle before from-1 17:00 is outside the window');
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
		[(b) => { b.meta.zone = 'Zone 2'; }, /meta\.zone/],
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

test('trade orders (D61): the route is documented, implemented, additive and its fixtures verify clean', () => {
	const op = spec.paths['/api/v2/trade/orders'].get;
	assert.equal(op.operationId, 'listTradeOrders');
	assert.equal(op['x-status'], 'implemented');
	assert.deepEqual(op.parameters.filter((p) => p.required).map((p) => p.name), ['from', 'to']);
	assert.equal(op.parameters.find((p) => p.name === 'limit').schema.maximum, 5000);
	const order = schemas.TradeOrder;
	for (const key of ['symbol', 'ticket', 'time_label', 'type', 'volume', 'price_open', 'sl', 'tp', 'price_close_or_current', 'swap', 'commission', 'profit', 'comment', 'close_source', 'close_attempts']) {
		assert.ok(order.required.includes(key), `MT5 key ${key}`);
	}
	assert.deepEqual(order.properties.state.enum, ['closed', 'open', 'not_filled', 'unknown', 'orphan_close']);
	assert.deepEqual(order.properties.close_source.enum, ['ledger', 'terminal', null]);
	assert.deepEqual(schemas.TradeSwitch.required, ['kill', 'armed', 'changed_at_et']);
	assert.deepEqual(verifySyntheticFixtures(spec, ...Object.values(load()), dir).filter((l) => /trade-orders/.test(l)), []);
});

test('trade orders (D61): the 422 fixture is the validation-error problem the handler returns', () => {
	const problem = JSON.parse(readFileSync(join(dir, 'trade-orders', 'window-too-long.json'), 'utf8'));
	assert.equal(problem.type, 'https://github.com/itsnurdin/new_oasus_dashboard/problems/validation-error');
	assert.equal(problem.title, 'The request has invalid values');
});

test('trade orders (D61): Athens offsets are computed per date, the fall-back fold is verified, folds fail closed', () => {
	const wall = (iso) => athensWallSeconds(Date.parse(iso) / 1000) - Date.parse(iso) / 1000;
	assert.equal(wall('2026-12-17T15:08:08Z'), 7200);
	assert.equal(wall('2026-07-01T12:00:00Z'), 10800);
	assert.equal(wall('2026-10-25T00:59:59Z'), 10800);
	assert.equal(wall('2026-10-25T01:00:00Z'), 7200);
	const label = (iso) => Date.parse(iso) / 1000;
	assert.deepEqual(athensCandidates(label('2026-10-25T03:30:10Z')).map((u) => new Date(u * 1000).toISOString()), ['2026-10-25T00:30:10.000Z', '2026-10-25T01:30:10.000Z']);
	assert.deepEqual(athensCandidates(label('2026-10-25T04:00:00Z')).map((u) => new Date(u * 1000).toISOString()), ['2026-10-25T02:00:00.000Z']);
	assert.deepEqual(athensCandidates(label('2026-03-29T03:30:00Z')), []);
});

test('trade orders (D61): checker rejects a UTC label, an incoherent state, a wrong total and a wrong order', () => {
	const file = 'trade-orders/three-positions.json';
	const cases = [
		[(b) => { b.data[0].time_label = '2026.12.17 15:08:08'; }, /Athens offset/],
		[(b) => { b.data[0].price_close_or_current = null; }, /closed needs/],
		[(b) => { b.data[2].price_close_or_current = 1479; }, /open needs/],
		[(b) => { b.data[2].profit = 0; }, /null unless the state is closed/],
		[(b) => { b.data[0].close_source = 'terminal'; }, /terminal means/],
		[(b) => { b.data[2].close_source = 'ledger'; }, /close_source is null unless/],
		[(b) => { b.data[0].close_attempts = 0; }, /close_attempts is 0 exactly/],
		[(b) => { b.meta.total = 2; }, /meta\.total/],
		[(b) => { b.data.reverse(); }, /ASC order/],
		[(b) => { b.data[0].time_et = null; }, /both set or both null/],
	];
	for (const [change, pattern] of cases) {
		const { index, reader } = mutated(file, change);
		assert.ok(verifySyntheticFixtures(spec, index, reader, dir).some((l) => pattern.test(l)), String(pattern));
	}
	const orphan = mutated('trade-orders/not-filled-and-orphan.json', (b) => { b.data[0].ticket = 7; });
	assert.ok(verifySyntheticFixtures(spec, orphan.index, orphan.reader, dir).some((l) => /carries no MT5 values/.test(l)));
});

test('trade orders (D61): a winter label flipped to a +3 offset is rejected; a summer label needs +3', () => {
	const winter = mutated('trade-orders/three-positions.json', (b) => {
		b.data[0].time_label = '2026.12.17 18:08:08';
	});
	assert.ok(verifySyntheticFixtures(spec, winter.index, winter.reader, dir).some((l) => /Athens offset of that date is 7200s/.test(l)));
	const summer = mutated('trade-orders/three-positions.json', (b) => {
		const row = b.data[0];
		row.time_label = '2026.07.01 16:08:08';   // +2 in July: wrong
		row.time_utc = '2026-07-01T14:08:08+00:00';
		row.time_et = '2026-07-01T10:08:08-04:00';
	});
	assert.ok(verifySyntheticFixtures(spec, summer.index, summer.reader, dir).some((l) => /Athens offset of that date is 10800s/.test(l)));
});

test('trade orders (D61 round 3): the third unknown case, a lagging close status and the gated close side', () => {
	// the state doc names the three unknown cases
	const doc = schemas.TradeOrder.properties.state.description;
	assert.match(doc, /\(3\)/);
	assert.match(doc, /trail holds a filled event or a reconciled/);
	// third unknown case: a failed open with a fill proven by the trail verifies clean; without any trail value it is rejected
	const third = mutated('trade-orders/not-filled-and-orphan.json', () => {});
	assert.deepEqual(verifySyntheticFixtures(spec, third.index, third.reader, dir).filter((l) => /not-filled-and-orphan/.test(l)), []);
	assert.ok(third.reader('trade-orders/not-filled-and-orphan.json').data.some((r) => r.state === 'unknown' && r.status === 'failed' && r.close_status === null));
	const noTrail = mutated('trade-orders/not-filled-and-orphan.json', (b) => {
		const row = b.data.find((r) => r.position_key === 'FrA5-nMR');
		for (const k of ['symbol', 'ticket', 'time_label', 'time_utc', 'time_et', 'type', 'volume', 'price_open', 'sl', 'tp', 'comment', 'deal_ticket_open']) row[k] = null;
	});
	assert.ok(verifySyntheticFixtures(spec, noTrail.index, noTrail.reader, dir).some((l) => /unknown needs/.test(l)));
	// a close whose status lags its filled trail row: closed + ledger with close_status sending verifies; ledger with no close intent does not
	const lag = mutated('trade-orders/terminal-and-attempts.json', () => {});
	assert.deepEqual(verifySyntheticFixtures(spec, lag.index, lag.reader, dir).filter((l) => /terminal-and-attempts/.test(l)), []);
	assert.ok(lag.reader('trade-orders/terminal-and-attempts.json').data.some((r) => r.state === 'closed' && r.close_source === 'ledger' && r.close_status === 'sending'));
	const lagNull = mutated('trade-orders/terminal-and-attempts.json', (b) => { b.data[3].close_status = null; });
	assert.ok(verifySyntheticFixtures(spec, lagNull.index, lagNull.reader, dir).some((l) => /ledger needs the close intent shown/.test(l)));
	// the close side of a close intent that never reached the broker is null; a proven exit carries it
	const side = mutated('trade-orders/three-positions.json', (b) => { b.data[2].close_type = 'sell'; });
	assert.ok(verifySyntheticFixtures(spec, side.index, side.reader, dir).some((l) => /null unless the ledger proves an exit/.test(l)));
	const comment = mutated('trade-orders/terminal-and-attempts.json', (b) => { b.data[2].close_comment = 'ot:bbbbbbbbbbbb:c'; });
	assert.ok(verifySyntheticFixtures(spec, comment.index, comment.reader, dir).some((l) => /null unless the ledger proves an exit/.test(l)));
	const missing = mutated('trade-orders/three-positions.json', (b) => { b.data[0].close_type = null; });
	assert.ok(verifySyntheticFixtures(spec, missing.index, missing.reader, dir).some((l) => /carries its close_type/.test(l)));
});

test('trade orders (D61): the 2026-10-25 fall-back day holds, other repeated or missing hours need time_utc null', () => {
	const file = 'trade-orders/amarkets-fold.json';
	const ok = mutated(file, () => {});
	assert.deepEqual(verifySyntheticFixtures(spec, ok.index, ok.reader, dir).filter((l) => /amarkets-fold/.test(l)), []);
	const second = mutated(file, (b) => {   // the second pass of the repeated hour is not the verified one
		b.data[0].time_utc = '2026-10-25T01:30:10+00:00';
		b.data[0].time_et = '2026-10-24T21:30:10-04:00';
	});
	assert.ok(verifySyntheticFixtures(spec, second.index, second.reader, dir).some((l) => /repeated Athens hour without a verified fold/.test(l)));
	const spring = mutated(file, (b) => {   // 2026-03-29 03:30 does not exist (03:00 -> 04:00)
		b.data[0].time_label = '2026.03.29 03:30:10';
	});
	assert.ok(verifySyntheticFixtures(spec, spring.index, spring.reader, dir).some((l) => /missing Athens hour without a verified fold/.test(l)));
	const unique = mutated(file, (b) => { b.data[2].time_utc = null; b.data[2].time_et = null; });
	assert.ok(verifySyntheticFixtures(spec, unique.index, unique.reader, dir).some((l) => /unique Athens time and needs time_utc/.test(l)));
	const wrongFold = mutated(file, (b) => { b.data[2].time_utc = '2026-10-25T01:00:00+00:00'; b.data[2].time_et = '2026-10-24T21:00:00-04:00'; });
	assert.ok(verifySyntheticFixtures(spec, wrongFold.index, wrongFold.reader, dir).some((l) => /Athens offset of that date/.test(l)));
});

test('trade orders (D61): not_filled and an unknown row without a trail deal carry no MT5 value; the order is byte-wise', () => {
	const notFilled = mutated('trade-orders/not-filled-and-orphan.json', (b) => { b.data[0].symbol = 'ETHUSD'; });
	assert.ok(verifySyntheticFixtures(spec, notFilled.index, notFilled.reader, dir).some((l) => /a not_filled row carries no MT5 values/.test(l)));
	const unknown = mutated('trade-orders/not-filled-and-orphan.json', (b) => { b.data[3].volume = 0.01; });
	assert.ok(verifySyntheticFixtures(spec, unknown.index, unknown.reader, dir).some((l) => /unknown row without a trail deal/.test(l)));
	const filledClose = mutated('trade-orders/not-filled-and-orphan.json', (b) => { b.data[0].close_status = 'filled'; });
	assert.ok(verifySyntheticFixtures(spec, filledClose.index, filledClose.reader, dir).some((l) => /not_filled needs/.test(l)));
	// FrA1-nMR sorts before FrA10-cMR ('-' is below '0'); a locale compare would swap them; a null position_key is last
	const tie = mutated('trade-orders/order-tiebreak.json', (b) => { [b.data[1], b.data[2]] = [b.data[2], b.data[1]]; });
	assert.ok(verifySyntheticFixtures(spec, tie.index, tie.reader, dir).some((l) => /byte-wise ASC order/.test(l)));
	const nullFirst = mutated('trade-orders/order-tiebreak.json', (b) => { b.data.splice(1, 0, b.data.pop()); });
	assert.ok(verifySyntheticFixtures(spec, nullFirst.index, nullFirst.reader, dir).some((l) => /byte-wise ASC order/.test(l)));
	assert.ok(compareOrders({ minute_et: 'm', chart: 'aeth', position_key: 'FrA1-nMR', open_idem_key: 'a' }, { minute_et: 'm', chart: 'aeth', position_key: 'FrA10-cMR', open_idem_key: 'b' }) < 0);
	assert.ok(compareOrders({ minute_et: 'm', chart: 'aeth', position_key: null, open_idem_key: 'a' }, { minute_et: 'm', chart: 'aeth', position_key: 'Z', open_idem_key: 'b' }) > 0);
});

// D-62: the offsets of the five new zones; Zone 3.5 is [from 08:00, to+1 08:00), so its execute time crosses midnight.
test('candles checker knows the eight zones: the Zone 3.5 day runs over midnight and is anchored at 08:00', () => {
	const file = 'candles/peth__tf15__zone-35.json';
	const run = (change) => {
		const { index, reader } = mutated(file, change);
		return verifySyntheticFixtures(spec, index, reader, dir).filter((line) => line.startsWith(file));
	};
	assert.deepEqual(run(() => {}), [], 'the committed Zone 3.5 fixture is clean');
	for (const zone of ['Zone 0', 'Zone 0.5', 'Zone 1.5', 'Zone 2.5']) {
		assert.equal(run((b) => { b.meta.zone = zone; }).some((line) => /no configured clock/.test(line)), false, zone);
	}
	const at = (time) => run((b) => { b.data = [{ ...b.data[0], time }]; b.meta.total = 1; });
	assert.ok(at('2026-09-08 07:45:00').some((line) => /outside the window/.test(line)), 'before from 08:00');
	assert.ok(at('2026-09-09 08:00:00').some((line) => /outside the window/.test(line)), 'at to+1 08:00');
});
