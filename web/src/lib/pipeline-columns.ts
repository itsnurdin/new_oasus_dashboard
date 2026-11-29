import type { RowKind } from '@/lib/mc-ownership';
import { zoneOf } from '@/lib/trading-day';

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

const EXTRA_WIDTH = 168;
const KNOWN_KEYS = new Set(KNOWN.map((column) => column.key));

export const PIPELINE_COLUMN_KEYS: readonly string[] = KNOWN.map((column) => column.key);
export const PIPELINE_LABELS: readonly string[] = KNOWN.map((column) => column.label);

/** The twelve known columns in order, then every served extra column in served order. */
export function pipelineColumnsOf(
	served: readonly string[],
	options: { readonly tpPdLtimeAfterAqnum?: boolean } = {},
): PipelineColumn[] {
	const extras = served
		.filter((key) => !KNOWN_KEYS.has(key))
		.map((key): PipelineColumn => ({ key, label: key, width: EXTRA_WIDTH }));
	if (!options.tpPdLtimeAfterAqnum) return [...KNOWN, ...extras];
	const moved = KNOWN.find((column) => column.key === 'TpPdLtime');
	const rest = KNOWN.filter((column) => column.key !== 'TpPdLtime');
	const at = rest.findIndex((column) => column.key === 'AQnum') + 1;
	return [...rest.slice(0, at), ...(moved ? [moved] : []), ...rest.slice(at), ...extras];
}

/** Width of the Tag column in px (longest tag: "carry · not in Prezone yet"). */
export const TAG_WIDTH = 264;

const CLOCK = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?/;

/**
 * Tag text of a pipeline row. Grey rows say "not in Prezone yet"; every other row names its clock
 * zone ("Prezone" 17:00-00:59, "Postzone" 01:00-16:59, from `zoneOf`). A tail or carry kind keeps
 * its prefix. A clock that does not parse gets no zone.
 */
export function pipelineTag(kind: RowKind, grey: boolean, time: string): string {
	if (grey) return [kind, 'not in Prezone yet'].filter(Boolean).join(' · ');
	const match = CLOCK.exec(time.trim());
	const zone = match
		? zoneOf(`${match[1]}T${match[2]}:${match[3] ?? '00'}Z`) === 'PreZone'
			? 'Prezone'
			: 'Postzone'
		: '';
	return [kind, zone].filter(Boolean).join(' · ');
}

/** "HH:MM" of a stored clock, or the raw text when it does not parse. */
export function clockHhmm(time: string): string {
	const match = CLOCK.exec(time.trim());
	return match ? match[2] : time;
}
