#!/usr/bin/env node
// Verifies contracts/fixtures/v1 against contracts/openapi.yaml, with no dependencies.
//
// Usage (from the repo root): node scripts/verify-fixtures.mjs
// Checks:
//   1. MANIFEST.sha256 matches every fixture byte for byte (integrity).
//   2. Every fixture in INDEX.json validates against the response schema of its path + status in openapi.yaml.
//   3. Every served path in openapi.yaml has at least one fixture: a v1 capture or a synthetic 200 body (coverage).
//   4. Domain counts: list count = data length; grouped per day = list per day; grouped always 6 charts in gsheet order;
//      the counts recomputed from the files (scripts/lib/fixture-counts.mjs) equal INDEX.json "snapshot" (a dated
//      snapshot of the VM, not an invariant; it changes with every approved VM load).
//      Optional env OASUS_EXPECTED_SEPT_TOTAL=<n>: also assert snapshot.sstSeptTotal equals n.
//   5. contracts/fixtures/synthetic (hand-written, never part of the snapshot): schema, candles rules, Max CAP rules
//      (scripts/lib/synthetic-fixtures.mjs). Skipped when the folder does not exist.
//   One-off mode: --write-snapshot computes the snapshot from the existing files and writes it into INDEX.json only
//      when it is missing (no network).
// Exit 0 = all hard checks pass. Informational counts (live totals that may change with new loads) never fail.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PIPELINE_CHARTS, SST_ORDER, computeSnapshot, diffSnapshots, indexWithSnapshot, makeReadJson, septDays } from './lib/fixture-counts.mjs';
import { resolveRef, validate } from './lib/schema-check.mjs';
import { coveredTemplates, loadSyntheticIndex, verifySyntheticFixtures } from './lib/synthetic-fixtures.mjs';
import { parseYamlSubset } from './lib/yaml-subset.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixturesDir = join(repoRoot, 'contracts', 'fixtures', 'v1');
const syntheticDir = join(repoRoot, 'contracts', 'fixtures', 'synthetic');
const specPath = join(repoRoot, 'contracts', 'openapi.yaml');

const failures = [];
const notes = [];
const fail = (msg) => failures.push(msg);
const note = (msg) => notes.push(msg);

const readJson = makeReadJson(fixturesDir);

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
	const syntheticIndex = existsSync(join(syntheticDir, 'INDEX.json')) ? loadSyntheticIndex(syntheticDir) : null;
	const covered = coveredTemplates(index, syntheticIndex);
	for (const [template, item] of Object.entries(spec.paths)) {
		if (item.get?.['x-status'] === 'planned') continue;
		if (!covered.has(template)) fail(`coverage: no fixture for ${template}`);
	}
}

function checkCounts(index) {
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
	}
	for (const chart of PIPELINE_CHARTS) {
		const p = readJson(`pipeline-pair/${chart}__sept-2026.json`);
		if (p.count !== p.data.length) fail(`pipeline ${chart}: count ${p.count} != data length ${p.data.length}`);
	}
	checkSnapshot(index);
}

function checkSnapshot(index) {
	if (!index.snapshot) return fail('INDEX.json has no "snapshot" block: run capture-fixtures.mjs or verify-fixtures.mjs --write-snapshot');
	const computed = computeSnapshot(readJson, index.snapshot.capturedAt);
	for (const line of diffSnapshots(index.snapshot, computed)) fail(line);
	const expected = (process.env.OASUS_EXPECTED_SEPT_TOTAL ?? '').trim();
	if (expected !== '' && computed.sstSeptTotal !== Number(expected)) {
		fail(`sstSeptTotal ${computed.sstSeptTotal} != OASUS_EXPECTED_SEPT_TOTAL ${expected}`);
	}
	const s = computed;
	note(`snapshot ${s.capturedAt}: sst whole table ${s.sstTotal}, Sept 2026 ${s.sstSeptTotal} over 30 trading days, Zone 1 ${s.sstZone1Total ?? 'n/a'}`);
	note(`snapshot pipeline Sept 2026 = ${s.pipelineSeptTotal} (${PIPELINE_CHARTS.map((c) => `${c} ${s.pipelineSeptPerChart[c]}`).join(', ')})`);
}

function checkSynthetic(spec) {
	if (!existsSync(join(syntheticDir, 'INDEX.json'))) return note('synthetic: no contracts/fixtures/synthetic folder');
	const index = loadSyntheticIndex(syntheticDir);
	for (const line of verifySyntheticFixtures(spec, index, makeReadJson(syntheticDir), syntheticDir)) fail(`synthetic: ${line}`);
	note(`synthetic: ${index.entries.length} hand-written fixtures checked`);
}

function writeSnapshotIfMissing(index) {
	if (index.snapshot) {
		console.log('INDEX.json already has a snapshot block: nothing written');
		return;
	}
	const snapshot = computeSnapshot(readJson, index.capturedAt);
	writeFileSync(join(fixturesDir, 'INDEX.json'), indexWithSnapshot(index, snapshot), 'utf8');
	console.log(`snapshot written to INDEX.json (sstSeptTotal ${snapshot.sstSeptTotal}, capturedAt ${snapshot.capturedAt})`);
}
function main() {
	if (!existsSync(join(fixturesDir, 'INDEX.json'))) {
		console.error('contracts/fixtures/v1/INDEX.json is missing: run scripts/capture-fixtures.mjs first');
		process.exit(2);
	}
	const index0 = JSON.parse(readFileSync(join(fixturesDir, 'INDEX.json'), 'utf8'));
	if (process.argv.includes('--write-snapshot')) {
		writeSnapshotIfMissing(index0);
		process.exit(0);
	}
	const spec = parseYamlSubset(readFileSync(specPath, 'utf8'));
	const index = JSON.parse(readFileSync(join(fixturesDir, 'INDEX.json'), 'utf8'));
	checkManifest();
	checkSchemas(spec, index);
	checkCoverage(spec, index);
	checkCounts(index);
	checkSynthetic(spec);
	for (const n of notes) console.log(`info  ${n}`);
	for (const f of failures) console.log(`FAIL  ${f}`);
	console.log(failures.length === 0 ? 'RESULT PASS' : `RESULT FAIL (${failures.length})`);
	process.exit(failures.length === 0 ? 0 : 1);
}

main();
