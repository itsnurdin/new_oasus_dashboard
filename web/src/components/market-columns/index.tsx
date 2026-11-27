'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { type DataTableFeatures, sortableHeader } from '@/components/data-table';
import { AqValue, TextCell, TimeCell, ZoneBadge } from '@/components/market-cells';
import { timezoneLabel, toZonedView } from '@/lib/timezone';
import { labelOf } from '@/lib/trading-day';
import type { QuoteTimezone } from '@/routes';
import type { MarketRow } from '@/types/pairs';

/**
 * The 12 result-table columns shared by Single Story and Crypto Test (the current Crypto Test grid:
 * Datetime, Zone, MR / MC ID, Entry / Exit, AQ, Type / Action, Cross / Route, TP/PdL, one value per
 * column). Sorting is typed: AQ sorts as a number, the rest as natural text; empty values last.
 */
type MarketColumn = ColumnDef<DataTableFeatures, MarketRow>;

function textColumn(
	id: keyof MarketRow,
	title: string,
	options: { mono?: boolean } = {},
): MarketColumn {
	return {
		id,
		accessorFn: (row) => (row[id] as string | null) ?? undefined,
		header: sortableHeader<MarketRow>(title),
		cell: ({ row }) => (
			<TextCell value={row.original[id] as string | null} mono={options.mono} />
		),
		sortFn: 'alphanumeric',
		sortUndefined: 'last',
		meta: { label: title, align: 'start' },
	};
}

/**
 * Column set of a result table. `source` is the zone the wire `time` is stored in (the variant for
 * Crypto Test, New York for Single Story); `display` is the selected zone (D16). The time column
 * shows the wire text verbatim when they match, the zone label in the header and the derived UTC as
 * secondary text; an unreadable time shows its raw text. Every other column is timezone-free.
 */
export function createMarketColumns(
	source: QuoteTimezone,
	display: QuoteTimezone = source,
): MarketColumn[] {
	const zoneLabel = timezoneLabel(display);
	return [
		{
			id: 'time',
			accessorFn: (row) => row.time ?? undefined,
			header: sortableHeader<MarketRow>(`Time · ${zoneLabel}`),
			cell: ({ row }) => (
				<TimeCell
					time={row.original.time}
					dayLabel={row.original.tradingDay ? labelOf(row.original.tradingDay) : null}
					view={toZonedView(row.original.time, source, display)}
				/>
			),
			sortFn: 'text',
			sortUndefined: 'last',
			meta: { label: `Time (${zoneLabel})`, align: 'start', skeleton: 'w-40' },
		},
		...sharedColumns,
	];
}

const sharedColumns: MarketColumn[] = [
	{
		id: 'zone',
		accessorFn: (row) => row.zone ?? undefined,
		header: sortableHeader<MarketRow>('Zone (UTC)'),
		cell: ({ row }) => <ZoneBadge zone={row.original.zone} />,
		sortFn: 'text',
		sortUndefined: 'last',
		meta: { label: 'Zone (UTC)', align: 'start' },
	},
	textColumn('mr', 'MR', { mono: true }),
	textColumn('mcId', 'MC ID', { mono: true }),
	textColumn('entryType', 'Entry'),
	textColumn('exitType', 'Exit'),
	{
		id: 'aqNum',
		accessorFn: (row) => row.aqNum ?? undefined,
		header: sortableHeader<MarketRow>('AQ'),
		cell: ({ row }) => <AqValue aqNum={row.original.aqNum} aqText={row.original.aqText} />,
		sortFn: 'basic',
		sortUndefined: 'last',
		meta: { label: 'AQ', align: 'end' },
	},
	textColumn('aqGtaType', 'AQ type'),
	textColumn('action', 'Action'),
	textColumn('crossnum', 'Cross', { mono: true }),
	textColumn('route', 'Route'),
	{
		id: 'tpPdl',
		accessorFn: (row) => row.tpPdlNum ?? undefined,
		header: sortableHeader<MarketRow>('TP/PdL'),
		cell: ({ row }) => (
			<span className="flex flex-col">
				<TextCell value={row.original.tpPdlNum} mono />
				{row.original.tpPdlTime ? (
					<span className="font-mono text-[10px] text-muted-foreground tabular-nums">
						{row.original.tpPdlTime}
					</span>
				) : null}
			</span>
		),
		sortFn: 'alphanumeric',
		sortUndefined: 'last',
		meta: { label: 'TP/PdL', align: 'start' },
	},
];
