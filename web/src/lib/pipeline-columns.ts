import type { RowKind } from '@/lib/mc-ownership';
import { ZONE_NOT_CONFIGURED_TEXT, zoneOf, zoneSpecOf } from '@/lib/trading-day';

/**
 * The pipeline columns both pages (Single Story and TSP Log) show, in this fixed order and with
 * these header labels, whatever order the API serves them in. TpPdLnum and TpPdLtime are two
 * columns. A column the API serves beyond these twelve (for example DomainName) follows after
 * TpPdLtime with its name as the label, so nothing is hidden.
 */
export interface PipelineColumn {
	/** Key of the cell in the API row. */
	readonly key: string;
	/** Header text. */
	readonly label: string;
	/** Fixed width in px (the header strip and the rows share it). */
	readonly width: number;
	/** Tooltip of the header cell (a rule note); absent for the pipeline columns. */
	readonly hint?: string;
	/** Header text of the CSV file when it differs from the table header (the file has no tooltip). */
	readonly csvLabel?: string;
}

const KNOWN: readonly PipelineColumn[] = [
	{ key: 'time', label: 'Time', width: 72 },
	{ key: 'crossnum', label: 'CrossNum', width: 104 },
	{ key: 'MR', label: 'MR', width: 88 },
	{ key: 'MC_id', label: 'MC_id', width: 104 },
	{ key: 'EntryType', label: 'EntryType', width: 120 },
	{ key: 'ExitType', label: 'ExitType', width: 144 },
	{ key: 'AQnum', label: 'AQnum', width: 96 },
	{ key: 'AQGTAtype', label: 'AQGTAtype', width: 560 },
	{ key: 'action', label: 'Action', width: 264 },
	{ key: 'route', label: 'Route', width: 176 },
	{ key: 'TpPdLnum', label: 'TpPdLnum', width: 104 },
	{ key: 'TpPdLtime', label: 'TpPdLtime', width: 184 },
];

/**
 * TSP Log only (D58): the window kind, the sst status and the pips of the minute of a row, then the broker pips,
 * the side as read and the broker order (D60). They are not pipeline cells, so their keys are
 * prefixed to never meet a served column; all sit right after Time.
 */
export const TSP_LOG_KIND_KEY = 'tsp_kind';
export const TSP_LOG_STATUS_KEY = 'sst_status';
export const TSP_LOG_PIPS_KEY = 'sst_pips';
export const TSP_LOG_BROKER_PIPS_KEY = 'tsp_broker_pips';
export const TSP_LOG_SIDE_KEY = 'tsp_side';
export const TSP_LOG_BROKER_KEY = 'tsp_broker';
/** "Zone 1 01:00-11:00 ET": the real execute time of one zone, from the zone table (D-56, D-62). */
function executeTimeOf(zone?: string | null): string {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return `${spec.name}: ${ZONE_NOT_CONFIGURED_TEXT}`;
	return `${spec.name} ${spec.executeFrom}-${spec.executeTo} ET`;
}

/**
 * Header tooltip of the Broker order column and of Broker pips: the decided rule (operator D-51, D60, D-56) with the
 * execute time of the zone of the page (default Zone 1).
 */
export function brokerRuleNoteOf(zone?: string | null): string {
	return `Only a Set Story FrA<n>-<cMR|nMR> AO / AC record is an order; any other row shows a dash. No inversion in a tSP; in an iSP an InV action is sent to the broker as the opposite of the side read (BA(o) -> Open SHORT (SELL), SA(o) -> Open LONG (BUY)). Side (read) is the action as read (Open / Close Buy / Short); Broker order names the order and the position: Open SHORT (SELL), Open LONG (BUY), Close SHORT (BUY), Close LONG (SELL). A close closes the ticket that was opened, so its direction comes from that ticket. No order: #shadowVoid, an FSA (shadow) read, a chart in the eGVA state, an InV open outside an iSP window, an open outside the real execute time of its zone (${executeTimeOf(zone)}; a close is never held back), an anomaly, a stale ticket. ? = the side could not be joined to a pipeline row.`;
}
/** Header tooltip of the Pips column of the TSP Log (D69, D75). */
const PIPS_RULE_NOTE =
	'Pips of the FrA closes only. In an iSP the pips of an InV close are inverted: -4.80 read is +4.80, because the position is the opposite of the side read. A tSP is never inverted.';
const tspLogColumnsOf = (zone?: string | null): PipelineColumn[] => [
	{ key: TSP_LOG_KIND_KEY, label: 'Kind', width: 64 },
	{ key: TSP_LOG_STATUS_KEY, label: 'Status', width: 240 },
	{ key: TSP_LOG_PIPS_KEY, label: 'Pips', width: 88, hint: PIPS_RULE_NOTE },
	{ key: TSP_LOG_SIDE_KEY, label: 'Side (read)', width: 96 },
	{
		key: TSP_LOG_BROKER_KEY,
		label: 'Broker order',
		width: 232,
		hint: brokerRuleNoteOf(zone),
	},
];

/**
 * TSP Log only (D61): the real MT5 orders of the demo executor, an ADDITIONAL group of columns after Broker order. They
 * come from the trade ledger (`GET /v2/trade/orders`), never from the derived Broker order and never into Broker pips.
 * `MT5 time (server)` is the broker SERVER label (Europe/Athens), not UTC; `Fill time (ET)` is the primary time (D-28).
 */
export const TSP_LOG_MT5_STATUS_KEY = 'mt5_status';
export const TSP_LOG_MT5_SYMBOL_KEY = 'mt5_symbol';
export const TSP_LOG_MT5_TICKET_KEY = 'mt5_ticket';
export const TSP_LOG_MT5_FILL_ET_KEY = 'mt5_fill_et';
export const TSP_LOG_MT5_SERVER_TIME_KEY = 'mt5_server_time';
export const TSP_LOG_MT5_TYPE_KEY = 'mt5_type';
export const TSP_LOG_MT5_VOLUME_KEY = 'mt5_volume';
export const TSP_LOG_MT5_PRICE_OPEN_KEY = 'mt5_price_open';
export const TSP_LOG_MT5_SL_KEY = 'mt5_sl';
export const TSP_LOG_MT5_TP_KEY = 'mt5_tp';
export const TSP_LOG_MT5_PRICE_CLOSE_KEY = 'mt5_price_close';
export const TSP_LOG_MT5_SWAP_KEY = 'mt5_swap';
export const TSP_LOG_MT5_COMMISSION_KEY = 'mt5_commission';
export const TSP_LOG_MT5_PROFIT_KEY = 'mt5_profit';
export const TSP_LOG_MT5_COMMENT_KEY = 'mt5_comment';
/** D71: filled from the broker snapshot of the fills (lot_unit, margin, equity, equity_close); a value not recorded shows a dash (CSV: empty). */
export const TSP_LOG_MT5_LOT_UNIT_KEY = 'mt5_lot_unit';
export const TSP_LOG_MT5_MARGIN_KEY = 'mt5_margin';
export const TSP_LOG_MT5_EQUITY_KEY = 'mt5_equity';
/** Header tooltip of the first MT5 column. */
export const MT5_GROUP_NOTE =
	'Real orders of the demo executor, read from the MT5 ledger. Independent of the derived Broker order column: nothing here feeds Broker pips.';
/** Header tooltip, cell title and screen-reader text of the MT5 server time. */
export const MT5_TIME_NOTE =
	'Broker server time as the MT5 terminal prints it (Europe/Athens, UTC+2 in winter, UTC+3 in summer). Not UTC. The ET time is the column on its left.';
/** Screen-reader text after the broker label, and the tooltip when the executor could not convert the label (fail closed). */
export const MT5_TIME_SR_NOTE = 'broker server time, Europe/Athens, not UTC';
export const MT5_ET_MISSING_NOTE = 'The broker label could not be converted to UTC; not guessed.';
export const MT5_MONEY_NOTE = 'Position total in the account currency, as MT5 prints it.';
/** Header tooltips of the broker snapshot columns (D71). */
export const MT5_MARGIN_NOTE =
	'Open row: margin of this trade (USD) and, in brackets, the percent of the equity at the beginning of the trade. Close row: a dash, a closed position holds no margin.';
export const MT5_EQUITY_NOTE =
	'Open row: starting equity at the beginning of the trade. Close row: equity at the end of the trade. Account total equity from the MT5 terminal.';
/** D70 (operator 2026-12-21): the MT5 group drops Ticket, MT5 status, S/L and Swap; the keys stay exported for the join. */
const TSP_LOG_MT5_COLUMNS: readonly PipelineColumn[] = [
	{ key: TSP_LOG_MT5_SYMBOL_KEY, label: 'Symbol', width: 88, hint: MT5_GROUP_NOTE },
	{ key: TSP_LOG_MT5_FILL_ET_KEY, label: 'Fill time (ET)', width: 168 },
	{
		key: TSP_LOG_MT5_SERVER_TIME_KEY,
		label: 'MT5 time (server)',
		// The CSV has no tooltip, so the zone goes into the header text.
		csvLabel: 'MT5 time (server, Europe/Athens)',
		width: 168,
		hint: MT5_TIME_NOTE,
	},
	{ key: TSP_LOG_MT5_TYPE_KEY, label: 'Type', width: 64 },
	{ key: TSP_LOG_MT5_VOLUME_KEY, label: 'Volume', width: 72 },
	{ key: TSP_LOG_MT5_LOT_UNIT_KEY, label: 'Lot size unit', width: 104 },
	{ key: TSP_LOG_MT5_PRICE_OPEN_KEY, label: 'Price (open)', width: 112 },
	{ key: TSP_LOG_MT5_TP_KEY, label: 'T/P', width: 88 },
	{ key: TSP_LOG_MT5_PRICE_CLOSE_KEY, label: 'Price (close/current)', width: 128 },
	{ key: TSP_LOG_MT5_COMMISSION_KEY, label: 'Commission', width: 96, hint: MT5_MONEY_NOTE },
	{ key: TSP_LOG_MT5_PROFIT_KEY, label: 'Profit', width: 88, hint: MT5_MONEY_NOTE },
	{ key: TSP_LOG_MT5_MARGIN_KEY, label: 'Margin', width: 128, hint: MT5_MARGIN_NOTE },
	{ key: TSP_LOG_MT5_EQUITY_KEY, label: 'Total equity', width: 112, hint: MT5_EQUITY_NOTE },
	{ key: TSP_LOG_MT5_COMMENT_KEY, label: 'Comment', width: 152 },
];
const MT5_KEYS: ReadonlySet<string> = new Set(TSP_LOG_MT5_COLUMNS.map((column) => column.key));
/** True for the key of an MT5 column (the table and the CSV give these cells to the MT5 join). */
export const isMt5Key = (key: string): boolean => MT5_KEYS.has(key);
const TSP_LOG_DROPPED = new Set(['crossnum']);

const EXTRA_WIDTH = 168;
const KNOWN_KEYS = new Set(KNOWN.map((column) => column.key));

export const PIPELINE_COLUMN_KEYS: readonly string[] = KNOWN.map((column) => column.key);
export const PIPELINE_LABELS: readonly string[] = KNOWN.map((column) => column.label);

/**
 * The twelve known columns in order, then every served extra column in served order. `variant: 'tsp-log'` (D58)
 * drops CrossNum and puts Status and Pips after Time; the other variants keep the twelve unchanged.
 */
export function pipelineColumnsOf(
	served: readonly string[],
	options: {
		readonly variant?: 'tsp-log' | 'single-story';
		readonly mt5?: boolean;
		/** Zone of the page (default Zone 1): the execute time named by the Broker order hint. */
		readonly zone?: string | null;
	} = {},
): PipelineColumn[] {
	const extras = served
		.filter((key) => !KNOWN_KEYS.has(key))
		.map((key): PipelineColumn => ({ key, label: key, width: EXTRA_WIDTH }));
	if (options.variant === 'tsp-log') {
		const [time, ...rest] = KNOWN.filter((column) => !TSP_LOG_DROPPED.has(column.key));
		// D61: the MT5 group sits right after Broker order, before the pipeline columns (the TSP Log only).
		return [
			time,
			...tspLogColumnsOf(options.zone),
			...(options.mt5 ? TSP_LOG_MT5_COLUMNS : []),
			...rest,
			...extras,
		];
	}
	if (options.variant !== 'single-story') return [...KNOWN, ...extras];
	// Single Story: TpPdLtime then TpPdLnum right after AQnum, and AQGTAtype is labelled StoryChar.
	const moved = SINGLE_STORY_AFTER_AQNUM.flatMap((key) =>
		KNOWN.filter((column) => column.key === key),
	);
	const rest = KNOWN.filter((column) => !SINGLE_STORY_AFTER_AQNUM.includes(column.key)).map(
		(column) =>
			column.key === 'AQGTAtype'
				? { ...column, label: SINGLE_STORY_STORYCHAR, width: SINGLE_STORY_STORYCHAR_WIDTH }
				: column,
	);
	const at = rest.findIndex((column) => column.key === 'AQnum') + 1;
	return [...rest.slice(0, at), ...moved, ...rest.slice(at), ...extras];
}

/** Single Story only: these two columns follow AQnum, in this order. */
const SINGLE_STORY_AFTER_AQNUM = ['TpPdLtime', 'TpPdLnum'];
/** Single Story header of the AQGTAtype column (TSP Log keeps the stored name). */
export const SINGLE_STORY_STORYCHAR = 'StoryChar';
/**
 * Single Story width of StoryChar in px: one char per line as Set Story token pills, so it fits the longest single char of
 * Sept + Oct 2026 (`RT Blue VA2 normal xPip turn eGVA trigger`, 41 characters: 41 x 7 px of 11 px mono + 12 px pill padding
 * + 24 px cell padding = 323 px (measured pill 296 px in Chromium); the longest FSP range char is 37 characters) instead of the joined value. The old 46-character
 * label `... (after vGVA)` no longer occurs in the Sept or Oct B rows; 400 px stays (room for a longer char, no re-layout).
 */
export const SINGLE_STORY_STORYCHAR_WIDTH = 400;

/** Separator System B writes between the chars of one AQGTAtype cell. */
const STORYCHAR_SEPARATOR = '|';

/**
 * The chars of a stored AQGTAtype value, in order, each verbatim (Single Story shows one per line as Set Story
 * story-action token pills). Display only: the stored value, the CSV export and TSP Log keep the raw text.
 */
export function storyCharParts(value: string): string[] {
	return value
		.split(STORYCHAR_SEPARATOR)
		.map((part) => part.trim())
		.filter((part) => part !== '');
}

/** Width of the Tag column in px (longest tag: "carry · not in Prezone yet"); TSP Log. */
export const TAG_WIDTH = 264;
/** Single Story width of the Tag column in px (longest compact tag: "carry · Postzone", user 2026-12-05). */
export const SINGLE_STORY_TAG_WIDTH = 152;

/** Grey state of a pipeline row (full text: tooltip, legends, TSP Log). */
export const NOT_IN_PREZONE = 'not in Prezone yet';
/** Compact grey state of the Single Story Tag column; its tooltip and the card legend give the full text. */
export const NOT_IN_PREZONE_SHORT = 'noPZ';

/** Options of `pipelineTag`: `compact` writes the grey state as `noPZ` (Single Story); Prezone / Postzone stay as they are. */
export interface PipelineTagOptions {
	readonly compact?: boolean;
	/** Zone of the row (default Zone 1): the Prezone / Postzone split of its clock. */
	readonly zone?: string | null;
}

const CLOCK = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?/;

/**
 * Tag text of a pipeline row. Grey rows say "not in Prezone yet"; every other row names its clock
 * zone ("Prezone" / "Postzone" from `zoneOf` of the zone in `options`, default Zone 1: 17:00-00:59 / 01:00-16:59; Zone 2:
 * 23:00-06:59 / 07:00-22:59; Zone 3: 05:00-12:59 / 13:00-04:59). A tail or carry kind keeps its prefix. A clock that does not
 * parse and a zone the registry does not know get no zone name.
 */
export function pipelineTag(
	kind: RowKind,
	grey: boolean,
	time: string,
	options: PipelineTagOptions = {},
): string {
	if (grey)
		return [kind, options.compact ? NOT_IN_PREZONE_SHORT : NOT_IN_PREZONE]
			.filter(Boolean)
			.join(' · ');
	const match = CLOCK.exec(time.trim());
	const half = match
		? zoneOf(`${match[1]}T${match[2]}:${match[3] ?? '00'}Z`, options.zone ?? null)
		: null;
	const zone = half === 'PreZone' ? 'Prezone' : half === 'PostZone' ? 'Postzone' : '';
	return [kind, zone].filter(Boolean).join(' · ');
}

/** "HH:MM" of a stored clock, or the raw text when it does not parse. */
export function clockHhmm(time: string): string {
	const match = CLOCK.exec(time.trim());
	return match ? match[2] : time;
}
