// Checker for contracts/fixtures/synthetic: hand-written bodies for contract changes that no live capture covers yet
// (Max CAP fields D25/D26, the v2 candles route D23, the v2 live-status route P3, the v2 trade orders route D61). They are NOT part of the live v1
// snapshot: capture-fixtures.mjs replaces contracts/fixtures/v1 and never touches this folder, and verify-fixtures.mjs counts only v1 there.
//
// Checks: INDEX.json provenance says "synthetic"; every indexed file exists and validates against the response
// schema of its path + status (application/json or application/problem+json); no unindexed file; candles follow the
// route rules (ET clock, bucket grid at the zone day start: 17:00 ET Zone 1, the zone day start of the other zones, ASC order, window, high/low, total); Max CAP fields are both-or-neither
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

// Offset in hours from Zone 1 per candle zone (D-56: every zone is a 24 h day, no dead window). meta.zone is present
// only for a non-default zone; absent = Zone 1. Trading day D starts at D 00:00 + (offset - 7) h on the ET clock.
const ZONE_OFFSET_HOURS = {
	'Zone 0': -6, 'Zone 0.5': -3, 'Zone 1': 0, 'Zone 1.5': 3, 'Zone 2': 6, 'Zone 2.5': 9, 'Zone 3': 12, 'Zone 3.5': 15,
};
const HOUR_MS = 3_600_000;

function zoneStartMinute(meta) {
	const offset = ZONE_OFFSET_HOURS[meta.zone ?? 'Zone 1'];
	return offset === undefined ? undefined : ((17 + offset) % 24) * 60;
}

// Clock text of the start of trading day `date` in the zone of meta.
function dayStart(meta, date) {
	const offset = ZONE_OFFSET_HOURS[meta.zone ?? 'Zone 1'];
	return new Date(dayMs(date) + (offset - 7) * HOUR_MS).toISOString().slice(0, 19).replace('T', ' ');
}

function nextDay(date) {
	return new Date(dayMs(date) + DAY_MS).toISOString().slice(0, 10);
}

function checkCandle(candle, meta, lower, upper, previous) {
	const out = [];
	const parts = CLOCK.exec(candle.time);
	if (!parts) return [`time "${candle.time}" is not 'YYYY-MM-DD HH:MM:SS'`];
	const startMinute = zoneStartMinute(meta);
	const minuteOfDay = Number(parts[2]) * 60 + Number(parts[3]);
	const sinceOpen = (minuteOfDay - startMinute + 1440) % 1440;
	if (parts[4] !== '00' || sinceOpen % meta.tf !== 0) {
		out.push(`${candle.time} is off the ${meta.tf}-minute bucket grid anchored at ${String(startMinute / 60).padStart(2, '0')}:00 ET (aligned buckets only)`);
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
	if (zoneStartMinute(meta) === undefined) {
		out.push(`meta.zone "${meta.zone}" has no configured clock (${Object.keys(ZONE_OFFSET_HOURS).join(', ')} only)`);
		return out;
	}
	const lower = dayStart(meta, meta.from);
	const upper = dayStart(meta, nextDay(meta.to));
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
function checkLiveStatus(body, request) {
	const out = [];
	const asked = new URL(request, 'http://fixture').searchParams.get('zone') || 'Zone 1';
	if (body.meta.zone !== asked) out.push(`meta.zone "${body.meta.zone}" is not the zone of the request "${asked}"`);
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
function checkPipelineLiveStatus(body, request) {
	const out = checkLiveStatus(body, request);
	const { horizon_td: horizon, serving_enabled: serving, days } = body.data;
	if (!serving && horizon !== null) out.push('horizon_td must be null while serving_enabled is false');
	for (const day of days) {
		if (horizon !== null && day.trading_day <= horizon) out.push(`day ${day.trading_day} is not after horizon_td ${horizon}`);
	}
	return out;
}

// Trade orders (D61): meta.total = data length, the API order (code-point compare, position_key NULLS LAST), state coherent with the
// statuses, deals and money rules, the broker label is the Europe/Athens wall clock of time_utc for THAT date (exact offset, never a
// fixed 7200 or 10800), a repeated or missing label hour has time_utc null unless its fold is verified, mode demo only.
const ATHENS = new Intl.DateTimeFormat('en-GB', {
	timeZone: 'Europe/Athens',
	hourCycle: 'h23',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
});
// Verified amarkets folds (domain/clock/broker.py VerifiedFold): the first pass (EEST, UTC+3) of the repeated label hour.
const VERIFIED_FOLDS = new Set(['2026-10-25']);
const MT5_COLUMNS = ['symbol', 'ticket', 'time_label', 'time_utc', 'time_et', 'type', 'volume', 'price_open', 'sl', 'tp', 'price_close_or_current', 'swap', 'commission', 'profit', 'fee', 'comment', 'close_type', 'close_comment', 'close_time_label', 'close_time_utc', 'close_time_et', 'deal_ticket_open', 'deal_ticket_close'];
const ENTRY_UNFILLED = new Set(['unresolved', 'sending', 'pending']);

function labelSeconds(label) {
	const m = /^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(label ?? '');
	return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])) / 1000 : null;
}

// Europe/Athens wall clock of an instant, as seconds since the epoch read as if the wall clock were UTC.
export function athensWallSeconds(epochSeconds) {
	const p = Object.fromEntries(ATHENS.formatToParts(new Date(epochSeconds * 1000)).map((x) => [x.type, x.value]));
	return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)) / 1000;
}

// The UTC instants a label can mean: one (normal), two (repeated hour) or none (missing hour).
export function athensCandidates(labelSec) {
	return [labelSec - 10800, labelSec - 7200].filter((utc) => athensWallSeconds(utc) - utc === labelSec - utc);
}

function checkOrderTimes(where, label, utc, et) {
	const out = [];
	if (label === null && (utc !== null || et !== null)) out.push(`${where}: time_utc / time_et without a label`);
	if ((utc === null) !== (et === null)) out.push(`${where}: time_utc and time_et must be both set or both null`);
	if (utc !== null && et !== null && Date.parse(utc) !== Date.parse(et)) out.push(`${where}: time_et is not the instant of time_utc`);
	if (label === null) return out;
	const labelSec = labelSeconds(label);
	const candidates = athensCandidates(labelSec);
	const utcSec = utc === null ? null : Date.parse(utc) / 1000;
	if (candidates.length === 1) {
		if (utcSec === null) out.push(`${where}: label ${label} is a unique Athens time and needs time_utc`);
		else if (utcSec !== candidates[0]) out.push(`${where}: label ${label} is ${labelSec - utcSec}s after ${utc}, the Athens offset of that date is ${labelSec - candidates[0]}s`);
	} else if (utcSec !== null) {
		const kind = candidates.length === 0 ? 'a missing Athens hour' : 'a repeated Athens hour';
		const verified = candidates.length === 2 && VERIFIED_FOLDS.has(label.slice(0, 10).replaceAll('.', '-')) && utcSec === candidates[0];
		if (!verified) out.push(`${where}: label ${label} is ${kind} without a verified fold, time_utc must be null`);
	}
	return out;
}

function checkOrderMoney(row, where) {
	const out = [];
	const money = ['swap', 'profit', 'fee'];
	if (row.state !== 'closed' && money.some((k) => row[k] !== null)) out.push(`${where}: swap, profit and fee are null unless the state is closed`);
	if (row.state !== 'closed' && row.state !== 'open' && row.commission !== null) out.push(`${where}: commission is null unless the state is open or closed`);
	return out;
}

function checkOrderState(row, where) {
	const out = [];
	const filled = row.status === 'filled';
	const closeFilled = row.close_status === 'filled';
	const attempts = row.close_attempts;
	if (row.state === 'closed') {
		if (!filled || row.price_close_or_current === null) out.push(`${where}: closed needs a filled open intent and an exit price`);
		// ledger = the close intent shown is filled, or its status lags its own filled trail row (then the status is any stored one)
		if (row.close_source === 'ledger' && row.close_status === null) out.push(`${where}: close_source ledger needs the close intent shown`);
		if (row.close_source === 'terminal' && closeFilled) out.push(`${where}: close_source terminal means the close intent shown is not filled`);
		if (row.close_source !== 'ledger' && row.close_source !== 'terminal') out.push(`${where}: closed needs close_source ledger or terminal`);
		if (row.close_source === 'terminal' && row.deal_ticket_close === null) out.push(`${where}: close_source terminal needs the exit deal ticket`);
	} else if (row.close_source !== null) {
		out.push(`${where}: close_source is null unless the state is closed`);
	}
	if (row.state === 'open' && (!filled || closeFilled || row.price_close_or_current !== null)) out.push(`${where}: open needs a filled open intent and no exit`);
	if (row.state === 'not_filled') {
		if (filled || row.status === null || ENTRY_UNFILLED.has(row.status) || closeFilled) out.push(`${where}: not_filled needs an open intent that never filled (and no filled close)`);
		if (MT5_COLUMNS.some((k) => row[k] !== null)) out.push(`${where}: a not_filled row carries no MT5 values`);
	}
	if (row.state === 'unknown') {
		// three cases: an unresolved / sending / pending open; a filled close with an unfilled open; any other unfilled open status
		// (failed, rejected_*, retry, dry_run_ok) while the trail proves a fill or a deal (an MT5 value is set only where a trail row proves it)
		const contradicted = !filled && row.status !== null && MT5_COLUMNS.some((k) => row[k] !== null);
		if (!(ENTRY_UNFILLED.has(row.status) || (!filled && closeFilled) || contradicted)) out.push(`${where}: unknown needs an unresolved, sending or pending open, a filled close with an unfilled open, or an unfilled open whose status the trail contradicts`);
		if (row.deal_ticket_open === null && row.deal_ticket_close === null && MT5_COLUMNS.some((k) => row[k] !== null)) {
			out.push(`${where}: an unknown row without a trail deal carries no MT5 values`);
		}
	}
	// the side and comment of a closing order show only for an exit the ledger proves (never for an intent that did not reach the broker)
	const exitProven = closeFilled || row.price_close_or_current !== null || row.deal_ticket_close !== null || row.close_time_label !== null;
	if (!exitProven && (row.close_type !== null || row.close_comment !== null)) out.push(`${where}: close_type and close_comment are null unless the ledger proves an exit`);
	if (exitProven && row.close_idem_key !== null && (row.close_type === null || row.close_comment === null)) out.push(`${where}: a proven exit of a close intent carries its close_type and close_comment`);
	if (row.state === 'orphan_close' && (row.open_idem_key !== null || row.close_idem_key === null)) {
		out.push(`${where}: orphan_close has a close intent and no open intent`);
	}
	if (row.state !== 'orphan_close' && row.open_idem_key === null) out.push(`${where}: only an orphan_close lacks open_idem_key`);
	if (!Number.isInteger(attempts) || attempts < 0) out.push(`${where}: close_attempts is a count`);
	else if ((row.close_idem_key === null) !== (attempts === 0)) out.push(`${where}: close_attempts is 0 exactly when no close intent is shown`);
	return out;
}

// Code-point compare (the API orders with COLLATE "C"); position_key NULLS LAST.
function codePoints(text) {
	return Array.from(text, (c) => c.codePointAt(0));
}
export function compareCodePoints(a, b) {
	const x = codePoints(a);
	const y = codePoints(b);
	for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
	return x.length - y.length;
}
export function compareOrders(a, b) {
	const nulls = (a.position_key === null ? 1 : 0) - (b.position_key === null ? 1 : 0);
	return (
		compareCodePoints(a.minute_et ?? a.close_minute_et, b.minute_et ?? b.close_minute_et) ||
		compareCodePoints(a.chart, b.chart) ||
		nulls ||
		(a.position_key === null ? 0 : compareCodePoints(a.position_key, b.position_key)) ||
		compareCodePoints(a.open_idem_key ?? a.close_idem_key, b.open_idem_key ?? b.close_idem_key)
	);
}

function checkTradeOrders(body) {
	const out = [];
	const { data, meta } = body;
	if (meta.total !== data.length) out.push(`meta.total ${meta.total} != data length ${data.length}`);
	if (meta.chart !== null && data.some((row) => row.chart !== meta.chart)) out.push('a row is not of the requested chart');
	data.forEach((row, i) => {
		const where = `order ${row.open_idem_key ?? row.close_idem_key}`;
		if (i > 0 && compareOrders(data[i - 1], row) > 0) {
			out.push(`${where}: breaks the byte-wise ASC order (minute_et, chart, position_key nulls last, idem key)`);
		}
		out.push(...checkOrderState(row, where), ...checkOrderMoney(row, where));
		out.push(...checkOrderTimes(where, row.time_label, row.time_utc, row.time_et));
		out.push(...checkOrderTimes(`${where} (close)`, row.close_time_label, row.close_time_utc, row.close_time_et));
		if (row.type !== null && row.close_type !== null && row.type === row.close_type) out.push(`${where}: close_type equals type`);
	});
	return out;
}

function domainChecks(entry, body) {
	if (entry.status !== 200) return [];
	if (entry.pathTemplate.endsWith('/candles')) return checkCandles(body);
	if (entry.pathTemplate === '/api/v2/sst/live-status') return checkLiveStatus(body, entry.request);
	if (entry.pathTemplate === '/api/v2/pipeline/live-status') return checkPipelineLiveStatus(body, entry.request);
	if (entry.pathTemplate === '/api/v2/trade/orders') return checkTradeOrders(body);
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
