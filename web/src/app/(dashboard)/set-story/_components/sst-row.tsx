import { TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { SstRecord } from '@/schemas/sst';
import type { MinuteRow } from '../_lib/group-by-minute';
import { contextRefOf, type RecordRef } from '../_lib/view-model';
import { SstSubRowCells } from './sst-subrow';

/**
 * One ET minute of one chart: a row-group whose time cell (HH:MM only) spans one sub-row per sst
 * record. The trading day and the date live in the page filter and the date separator rows; each
 * sub-row still carries its context ref (chart, trading day, full ET date + time) in `title`,
 * `aria-label` and data attributes.
 */
interface SstRowProps {
	row: MinuteRow;
	chartLabel: string;
	/** Trading day of the page block (fallback for an unparseable time). */
	day: string;
	compact: boolean;
}

/** Attributes that make a row or card self-describing (Context on every row). */
export function refAttributes(ref: RecordRef, record: SstRecord) {
	return {
		title: ref.text,
		'aria-label': ref.text,
		'data-record-id': record.id,
		'data-chart': ref.chart,
		'data-day': ref.day,
		'data-ref': ref.text,
	} as const;
}

export function SstRow({ row, chartLabel, day, compact }: SstRowProps) {
	return (
		<tbody data-slot="sst-minute" data-minute={row.key} className="border-b border-border/60">
			{row.records.map((record, index) => (
				<TableRow
					key={record.id}
					data-slot="sst-subrow"
					{...refAttributes(contextRefOf(chartLabel, day, record), record)}
					className={cn(
						'align-top',
						compact && '[&>td]:py-1',
						index > 0 && 'border-border/30 border-dashed',
					)}
				>
					{index === 0 ? (
						<th
							scope="rowgroup"
							rowSpan={row.records.length}
							className="w-20 border-r border-border/40 bg-raised/40 py-2 pr-3 pl-4 text-left align-top font-normal"
						>
							<time
								dateTime={row.instant ?? undefined}
								className="font-mono text-sm font-semibold text-foreground tabular-nums"
							>
								{row.time}
							</time>
						</th>
					) : null}
					<SstSubRowCells record={record} />
				</TableRow>
			))}
		</tbody>
	);
}
