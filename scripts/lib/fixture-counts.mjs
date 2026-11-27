// Counts derived from contracts/fixtures/v1 files. Shared by capture-fixtures.mjs (writes INDEX.json "snapshot")
// and verify-fixtures.mjs (recomputes and compares), so both use one implementation.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const SST_ORDER = ['poly-ethusd', 'poly-btcusd', 'fx-ethusd', 'fx-btcusd', 'amarket-ethusd', 'amarket-btcusd'];
export const PIPELINE_CHARTS = ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'];

/** The 30 trading-day labels 2026-09-01 .. 2026-09-30. */
export function septDays() {
	return Array.from({ length: 30 }, (_, i) => `2026-09-${String(i + 1).padStart(2, '0')}`);
}

/** Returns a reader of fixture JSON by path relative to the fixtures folder (forward slashes). */
export function makeReadJson(fixturesDir) {
	return (rel) => JSON.parse(readFileSync(join(fixturesDir, ...rel.split('/')), 'utf8'));
}

/**
 * Builds the INDEX.json "snapshot" block from the fixture bodies.
 * `readJson(rel)` returns the parsed fixture. Key order is fixed so the block compares by JSON text.
 */
export function computeSnapshot(readJson, capturedAt) {
	const sstSeptPerDay = {};
	let sstSeptTotal = 0;
	for (const day of septDays()) {
		const count = readJson(`sst-list/date_filter_${day}.json`).count;
		sstSeptPerDay[day] = count;
		sstSeptTotal += count;
	}
	const zone1 = readJson('sst-zones/_.json').zones.find((z) => z.zone === 'Zone 1');
	const snapshot = {
		capturedAt,
		sstTotal: readJson('sst-list/_.json').count,
		sstSeptTotal,
		sstSeptPerDay,
	};
	if (zone1) snapshot.sstZone1Total = zone1.count;
	const pipelineSeptPerChart = {};
	let pipelineSeptTotal = 0;
	for (const chart of PIPELINE_CHARTS) {
		const count = readJson(`pipeline-pair/${chart}__sept-2026.json`).count;
		pipelineSeptPerChart[chart] = count;
		pipelineSeptTotal += count;
	}
	snapshot.pipelineSeptTotal = pipelineSeptTotal;
	snapshot.pipelineSeptPerChart = pipelineSeptPerChart;
	return snapshot;
}

/** INDEX.json text with the snapshot block placed before `entries`. */
export function indexWithSnapshot(index, snapshot) {
	const { entries, snapshot: _old, ...head } = index;
	return `${JSON.stringify({ ...head, snapshot, entries }, null, 2)}\n`;
}

/** Differences between two snapshots as readable lines; empty when equal. */
export function diffSnapshots(stored, computed) {
	const lines = [];
	const walk = (a, b, path) => {
		if (a && b && typeof a === 'object' && typeof b === 'object') {
			for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[key], b[key], `${path}.${key}`);
		} else if (a !== b) {
			lines.push(`${path}: INDEX.json has ${JSON.stringify(a)}, files give ${JSON.stringify(b)}`);
		}
	};
	walk(stored, computed, 'snapshot');
	return lines;
}
