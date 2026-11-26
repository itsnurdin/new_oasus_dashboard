#!/usr/bin/env node
// Verifies contracts/fixtures/v1 against contracts/openapi.yaml, with no dependencies.
//
// Usage (from the repo root): node scripts/verify-fixtures.mjs
// Checks:
//   1. MANIFEST.sha256 matches every fixture byte for byte (integrity).
//   2. Every fixture in INDEX.json validates against the response schema of its path + status in openapi.yaml.
//   3. Every v1 path in openapi.yaml has at least one fixture (coverage).
//   4. Domain counts: Sept 2026 sst total = 891 over the 30 trading days 2026-09-01..30 ("nothing hide" baseline);
//      list count = data length; grouped per day = list per day; grouped always 6 charts in gsheet order.
// Exit 0 = all hard checks pass. Informational counts (live totals that may change with new loads) never fail.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveRef, validate } from './lib/schema-check.mjs';
import { parseYamlSubset } from './lib/yaml-subset.mjs';

const EXPECTED_SEPT_TOTAL = 891;
const SST_ORDER = ['poly-ethusd', 'poly-btcusd', 'fx-ethusd', 'fx-btcusd', 'amarket-ethusd', 'amarket-btcusd'];

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixturesDir = join(repoRoot, 'contracts', 'fixtures', 'v1');
const specPath = join(repoRoot, 'contracts', 'openapi.yaml');

const failures = [];
const notes = [];
const fail = (msg) => failures.push(msg);
const note = (msg) => notes.push(msg);

function readJson(rel) {
	return JSON.parse(readFileSync(join(fixturesDir, ...rel.split('/')), 'utf8'));
}

function checkManifest() {
	const manifestPath = join(fixturesDir, 'MANIFEST.sha256');
	if (!existsSync(manifestPath)) return fail('MANIFEST.sha256 is missing');
	const lines = readFileSync(manifestPath, 'utf8').split('\n').filter(Boolean);
	for (const line of lines) {
		const [sha, rel] = [line.slice(0, 64), line.slice(66)];
		const file = join(fixturesDir, ...rel.split('/'));
		if (!existsSync(file)) {
			fail(`manifest: missing file ${rel}`);
			continue;
		}
		const actual = createHash('sha256').update(readFileSync(file)).digest('hex');
		if (actual !== sha) fail(`manifest: sha256 mismatch for ${rel}`);
	}
	note(`manifest: ${lines.length} files checked`);
}

function responseSchema(spec, template, status) {
	const op = spec.paths?.[template]?.get;
	if (!op) return { error: `no GET ${template} in openapi.yaml` };
	let response = op.responses?.[String(status)];
	if (!response) return { error: `GET ${template} documents no HTTP ${status}` };
	if (response.$ref) response = resolveRef(spec, response.$ref);
	const schema = response.content?.['application/json']?.schema;
	if (!schema) return { error: `GET ${template} ${status} has no application/json schema` };
	return { schema };
}

function checkSchemas(spec, index) {
	let valid = 0;
	for (const entry of index.entries) {
		const { schema, error } = responseSchema(spec, entry.pathTemplate, entry.status);
		if (error) {
			fail(`${entry.file}: ${error}`);
			continue;
		}
		const errors = validate(spec, schema, readJson(entry.file));
		if (errors.length > 0) fail(`${entry.file}: ${errors.slice(0, 3).join('; ')}`);
		else valid += 1;
	}
	note(`schema: ${valid}/${index.entries.length} fixtures valid`);
}

function checkCoverage(spec, index) {
	const covered = new Set(index.entries.map((e) => e.pathTemplate));
	for (const [template, item] of Object.entries(spec.paths)) {
		if (item.get?.['x-status'] === 'planned') continue;
		if (!covered.has(template)) fail(`coverage: no fixture for ${template}`);
	}
}

function septDays() {
	return Array.from({ length: 30 }, (_, i) => `2026-09-${String(i + 1).padStart(2, '0')}`);
}

function checkCounts() {
	let septTotal = 0;
	for (const day of septDays()) {
		const list = readJson(`sst-list/date_filter_${day}.json`);
		const grouped = readJson(`sst-grouped/date_filter_${day}__zone_Zone-1.json`);
		if (list.count !== list.data.length) fail(`sst-list ${day}: count ${list.count} != data length ${list.data.length}`);
		const pairs = grouped.data.map((g) => g.pair);
		if (JSON.stringify(pairs) !== JSON.stringify(SST_ORDER)) fail(`sst-grouped ${day}: chart order ${pairs.join(',')}`);
		const groupedSum = grouped.data.reduce((sum, g) => sum + g.count, 0);
		for (const g of grouped.data) {
			if (g.count !== g.records.length) fail(`sst-grouped ${day} ${g.pair}: count ${g.count} != records ${g.records.length}`);
		}
		if (groupedSum !== list.count) fail(`sst ${day}: grouped Zone 1 sum ${groupedSum} != list ${list.count}`);
		septTotal += list.count;
	}
	if (septTotal !== EXPECTED_SEPT_TOTAL) fail(`Sept 2026 sst total ${septTotal} != ${EXPECTED_SEPT_TOTAL}`);
	else note(`sst: Sept 2026 total = ${septTotal} rows over 30 trading days (expected ${EXPECTED_SEPT_TOTAL})`);
	const all = readJson('sst-list/_.json');
	note(`sst: whole table = ${all.count} rows (info)`);
	const zones = readJson('sst-zones/_.json');
	note(`sst: zones = ${zones.zones.map((z) => `${z.zone}:${z.count}`).join(', ')} (info)`);
	let pipeline = 0;
	const perChart = [];
	for (const chart of ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc']) {
		const p = readJson(`pipeline-pair/${chart}__sept-2026.json`);
		if (p.count !== p.data.length) fail(`pipeline ${chart}: count ${p.count} != data length ${p.data.length}`);
		pipeline += p.count;
		perChart.push(`${chart} ${p.count}`);
	}
	note(`pipeline: Sept 2026 = ${pipeline} rows (${perChart.join(', ')}) (info)`);
}

function main() {
	if (!existsSync(join(fixturesDir, 'INDEX.json'))) {
		console.error('contracts/fixtures/v1/INDEX.json is missing: run scripts/capture-fixtures.mjs first');
		process.exit(2);
	}
	const spec = parseYamlSubset(readFileSync(specPath, 'utf8'));
	const index = JSON.parse(readFileSync(join(fixturesDir, 'INDEX.json'), 'utf8'));
	checkManifest();
	checkSchemas(spec, index);
	checkCoverage(spec, index);
	checkCounts();
	for (const n of notes) console.log(`info  ${n}`);
	for (const f of failures) console.log(`FAIL  ${f}`);
	console.log(failures.length === 0 ? 'RESULT PASS' : `RESULT FAIL (${failures.length})`);
	process.exit(failures.length === 0 ? 0 : 1);
}

main();
