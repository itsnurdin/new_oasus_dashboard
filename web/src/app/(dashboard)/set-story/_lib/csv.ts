import { formatEtDateTime, labelOf, type TradingDay } from '@/lib/trading-day';
import type { SstRecord } from '@/schemas/sst';
import type { VisibleChart } from './filters';

/**
 * CSV export of the visible rows. One line per sst record with its chart and trading-day context
 * (Max CAP `max_cap`, `max_cap_cum` last, empty when not stored);
 * text is written verbatim (RFC 4180 quoting). A text cell that a spreadsheet would run as a formula
 * (`=`, `+`, `-`, `@`, tab, CR at the start, and not a number) gets a leading `'`.
 */
export const CSV_COLUMNS = [
	'chart',
	'trading_day',
	'trading_day_label',
	'et',
	'id',
	'timestamp',
	'date',
	'pair',
	'story_action',
	'type',
	'detection_zone',
	'status',
	'pips',
	'aq_num',
	'aq_type',
	'action',
	'glossary',
	'max_cap',
	'max_cap_cum',
] as const;

const FORMULA_START = /^[=+\-@\t\r]/;
const NUMERIC = /^-?\d+(\.\d+)?$/;
const GLOSSARY_SEPARATOR = ' | ';

export function csvCell(value: string | number | null | undefined): string {
	if (value === null || value === undefined) return '';
	let text = String(value);
	if (typeof value === 'string' && FORMULA_START.test(text) && !NUMERIC.test(text)) {
		text = `'${text}`;
	}
	return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function lineOf(
	chart: string,
	day: TradingDay,
	record: SstRecord,
	pair: string,
	zone?: string | null,
): string {
	let et = record.timestamp;
	try {
		et = formatEtDateTime(record.timestamp);
	} catch {
		// Unparseable timestamp: the raw text is exported as is (nothing hidden).
	}
	return [
		chart,
		day,
		labelOf(day, zone),
		et,
		record.id,
		record.timestamp,
		record.date,
		pair,
		record.story_action,
		record.type,
		record.detection_zone,
		record.status,
		record.pips,
		record.aq_num,
		record.aq_type,
		record.action,
		record.glossary.join(GLOSSARY_SEPARATOR),
		record.max_cap,
		record.max_cap_cum,
	]
		.map(csvCell)
		.join(',');
}

/** The CSV text; `zone` (default Zone 1) names the trading day in `trading_day_label`. */
export function buildSetStoryCsv(
	visible: readonly VisibleChart[],
	day: TradingDay,
	zone?: string | null,
): string {
	const lines = visible.flatMap(({ entry, records }) =>
		records.map((record) =>
			lineOf(entry.chart?.id ?? entry.pair, day, record, entry.pair, zone),
		),
	);
	return `${[CSV_COLUMNS.join(','), ...lines].join('\r\n')}\r\n`;
}

export function csvFileName(day: TradingDay, zone: string): string {
	const safeZone = zone.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
	return `set-story_${day}_${safeZone || 'zone'}.csv`;
}
