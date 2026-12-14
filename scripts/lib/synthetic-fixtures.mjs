// Checker for contracts/fixtures/synthetic: hand-written bodies for contract changes that no live capture covers yet
// (Max CAP fields D25/D26, the v2 candles route D23, the v2 live-status route P3). They are NOT part of the live v1
// snapshot: capture-fixtures.mjs replaces contracts/fixtures/v1 and never touches this folder, and verify-fixtures.mjs counts only v1 there.
//
// Checks: INDEX.json provenance says "synthetic"; every indexed file exists and validates against the response
// schema of its path + status (application/json or application/problem+json); no unindexed file; candles follow the
// route rules (ET clock, 17:00 ET bucket grid, ASC order, window, high/low, total); Max CAP fields are both-or-neither
// and non-negative. max_cap_cum may be below max_cap (an event the CAP-01 gate rejects prints V but adds 0; Sept 2026
// fxbtc / abtc 26 Sep 09:22 ET: V 22.8, cum 0).

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { resolveRef, validate } from './schema-check.mjs';

const CLOCK = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
const DAY_MS = 86_400_000;
const MAX_TRADING_DAYS = 31;

export function loadSyntheticIndex(dir) {
	return JSON.parse(readFileSync(join(dir, 'INDEX.json'), 'utf8'));
}

// Path templates that have at least one fixture: every live v1 capture, plus every route a synthetic 200 body covers
// (a served route no read-only capture can reach yet, e.g. candles while table candles_m1 does not exist). An error
// body alone does not cover a route.
export function coveredTemplates(liveIndex, syntheticIndex) {
	const covered = new Set(liveIndex.entries.map((entry) => entry.pathTemplate));
	for (const entry of syntheticIndex?.entries ?? []) {
		if (entry.status === 200) covered.add(entry.pathTemplate);
	}
	return covered;
}

function responseSchema(spec, entry) {
	const op = spec.paths?.[entry.pathTemplate]?.get;
	if (!op) return { error: `no GET ${entry.pathTemplate} in openapi.yaml` };
	let response = op.responses?.[String(entry.status)];
	if (!response) return { error: `GET ${entry.pathTemplate} documents no HTTP ${entry.status}` };
	if (response.$ref) response = resolveRef(spec, response.$ref);
	const type = entry.contentType ?? 'application/json';
	const schema = response.content?.[type]?.schema;
	if (!schema) return { error: `GET ${entry.pathTemplate} ${entry.status} has no ${type} schema` };
	return { schema };
}

function dayMs(date) {
	return Date.parse(`${date}T00:00:00Z`);
}

function previousDay(date) {
	return new Date(dayMs(date) - DAY_MS).toISOString().slice(0, 10);
}

function checkCandle(candle, meta, lower, upper, previous) {
	const out = [];
	const parts = CLOCK.exec(candle.time);
	if (!parts) return [`time "${candle.time}" is not 'YYYY-MM-DD HH:MM:SS'`];
	const minuteOfDay = Number(parts[2]) * 60 + Number(parts[3]);
	const sinceOpen = (minuteOfDay - 17 * 60 + 1440) % 1440;
	if (parts[4] !== '00' || sinceOpen % meta.tf !== 0) {
		out.push(`${candle.time} is off the ${meta.tf}-minute bucket grid anchored at 17:00 ET (aligned buckets only)`);
	}
	if (candle.time < lower || candle.time >= upper) out.push(`${candle.time} is outside the window [${lower}, ${upper})`);
	if (candle.time <= previous) out.push(`${candle.time} breaks the ascending time order (no duplicate bucket)`);
	if (candle.high < candle.low) out.push(`${candle.time} high ${candle.high} is below low ${candle.low}`);
	if (candle.high < Math.max(candle.open, candle.close) || candle.low > Math.min(candle.open, candle.close)) {
		out.push(`${candle.time} open/close lie outside high/low`);
	}
	return out;
}

function checkCandles(body) {
	const out = [];
	const { data, meta } = body;
	if (meta.total !== data.length) out.push(`meta.total ${meta.total} != data length ${data.length}`);
	const span = (dayMs(meta.to) - dayMs(meta.from)) / DAY_MS;
	if (span < 0 || span + 1 > MAX_TRADING_DAYS) {
		out.push(`window ${meta.from}..${meta.to} is outside 1..${MAX_TRADING_DAYS} trading days`);
	}
	if ((meta.first === null) !== (meta.last === null)) out.push('meta.first and meta.last must be both null or both set');
	if (meta.first !== null && meta.last !== null && meta.first > meta.last) out.push('meta.first is after meta.last');
	const lower = `${previousDay(meta.from)} 17:00:00`;
	const upper = `${meta.to} 17:00:00`;
	let previous = '';
	for (const candle of data) {
		out.push(...checkCandle(candle, meta, lower, upper, previous));
		previous = candle.time;
	}
	return out;
}

function checkMaxCap(record) {
	const out = [];
	const cap = record.max_cap ?? null;
	const cum = record.max_cap_cum ?? null;
	const where = `record ${record.id}`;
	if ((cap === null) !== (cum === null)) out.push(`${where}: max_cap and max_cap_cum must be both set or both null (D26)`);
	if (cap !== null && cap < 0) out.push(`${where}: max_cap ${cap} is negative (V = max(AC, 0))`);
	if (cum !== null && cum < 0) out.push(`${where}: max_cap_cum ${cum} is negative`);
	return out;
}

function sstRecords(entry, body) {
	if (entry.pathTemplate === '/api/v1/sst/') return body.data;
	return body.data.flatMap((group) => group.records);
}

function checkSstCounts(body) {
	const out = [];
	for (const group of body.data) {
		if (group.count !== group.records.length) {
			out.push(`${group.chart ?? group.pair} count ${group.count} != records ${group.records.length}`);
		}
	}
	const total = body.data.reduce((sum, g) => sum + g.records.length, 0);
	if (body.meta && body.meta.total !== total) out.push(`meta.total ${body.meta.total} != record count ${total}`);
	return out;
}

function listFiles(dir, base = dir) {
	return readdirSync(dir).flatMap((name) => {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) return listFiles(full, base);
		return [full.slice(base.length + 1).split('\\').join('/')];
	});
}

const GSHEET_CHARTS = ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'];

// Live status (P3, D-43): no day while serving is off, newest first, six charts in gsheet order, coverage only on a
// final day, is_final equals run_status complete, meta.total = days length.
function checkLiveStatus(body) {
	const out = [];
	const { days, serving_enabled: serving } = body.data;
	if (body.meta.total !== days.length) out.push(`meta.total ${body.meta.total} != days length ${days.length}`);
	if (!serving && days.length > 0) out.push('days must be [] while serving_enabled is false');
	days.forEach((day, i) => {
		const where = `day ${day.trading_day}`;
		if (i > 0 && day.trading_day >= days[i - 1].trading_day) out.push(`${where} breaks the newest-first order`);
		if (day.is_final !== (day.run_status === 'complete')) out.push(`${where}: is_final must equal run_status complete`);
		if (day.charts.map((c) => c.chart).join() !== GSHEET_CHARTS.join()) out.push(`${where}: charts not in gsheet order`);
		if ((day.coverage_complete === null) !== (day.coverage.length === 0)) {
			out.push(`${where}: coverage is [] exactly when coverage_complete is null`);
		}
	});
	return out;
}

// Pipeline live status (D-48): the live-status rules, horizon_td null exactly while serving is off, every day after it.
function checkPipelineLiveStatus(body) {
	const out = checkLiveStatus(body);
	const { horizon_td: horizon, serving_enabled: serving, days } = body.data;
	if (!serving && horizon !== null) out.push('horizon_td must be null while serving_enabled is false');
	for (const day of days) {
		if (horizon !== null && day.trading_day <= horizon) out.push(`day ${day.trading_day} is not after horizon_td ${horizon}`);
	}
	return out;
}

function domainChecks(entry, body) {
	if (entry.status !== 200) return [];
	if (entry.pathTemplate.endsWith('/candles')) return checkCandles(body);
	if (entry.pathTemplate === '/api/v2/sst/live-status') return checkLiveStatus(body);
	if (entry.pathTemplate === '/api/v2/pipeline/live-status') return checkPipelineLiveStatus(body);
	if (!entry.pathTemplate.includes('/sst/')) return [];
	const out = sstRecords(entry, body).flatMap(checkMaxCap);
	return entry.pathTemplate.startsWith('/api/v2/') ? [...out, ...checkSstCounts(body)] : out;
}

export function verifySyntheticFixtures(spec, index, readJson, dir) {
	const failures = [];
	if (!/synthetic/i.test(index.provenance ?? '')) failures.push('INDEX.json "provenance" must say the fixtures are synthetic');
	for (const entry of index.entries) {
		if (!existsSync(join(dir, ...entry.file.split('/')))) {
			failures.push(`${entry.file}: indexed file is missing`);
			continue;
		}
		const { schema, error } = responseSchema(spec, entry);
		if (error) {
			failures.push(`${entry.file}: ${error}`);
			continue;
		}
		const body = readJson(entry.file);
		const lines = [...validate(spec, schema, body).slice(0, 3), ...domainChecks(entry, body)];
		failures.push(...lines.map((line) => `${entry.file}: ${line}`));
	}
	const indexed = new Set(index.entries.map((e) => e.file));
	for (const file of listFiles(dir)) {
		if (file !== 'INDEX.json' && !indexed.has(file)) failures.push(`${file}: file is not in INDEX.json`);
	}
	return failures;
}
