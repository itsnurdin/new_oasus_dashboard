import { PAIR_STRIPE_CLASS, PAIR_TINT_CLASS } from '@/components/pair-filter/pair-style';
import { TableCell, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { type FlatRecord, withDateSeparators } from '../_lib/view-model';
import { PairChip } from './pair-chip';
import { refAttributes } from './sst-row';
import { SST_COLUMN_COUNT, SstHeadRow, SstTailCells, ZoneCell } from './sst-subrow';

/** Focusable so keyboard users reach the horizontal scroll of a wide table (axe). */
const FOCUSABLE_SCROLL_REGION = { tabIndex: 0 } as const;
const COLUMN_COUNT = SST_COLUMN_COUNT + 1;

/** Pair tint + stripe of a row: identity only. The chart chip text is the non-colour cue. */
export function pairRowClass(row: FlatRecord): string {
	return row.chart
		? cn('border-l-[3px]', PAIR_TINT_CLASS[row.chart.id], PAIR_STRIPE_CLASS[row.chart.id])
		: 'border-l-[3px] border-l-transparent';
}

/** Merge all charts: every record of every chart as its own row, in the order given. */
export function MergedTable({
	rows,
	dayLabel,
	compact,
}: {
	rows: readonly FlatRecord[];
	dayLabel: string;
	compact: boolean;
}) {
	return (
		<section
			aria-label="All charts merged, scrollable"
			{...FOCUSABLE_SCROLL_REGION}
			className="relative w-full overflow-x-auto rounded-2xl border border-border/80 bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		>
			<table data-slot="set-story-merged" className="w-full border-collapse text-xs">
				<caption className="sr-only">
					Set Story records of all charts on {dayLabel}, times in ET
				</caption>
				<SstHeadRow showChart />
				<tbody>
					{withDateSeparators(rows).map((entry) =>
						entry.kind === 'sep' ? (
							<tr
								key={`sep-${entry.date}`}
								data-slot="sst-date-sep"
								data-date={entry.date}
							>
								<th
									scope="colgroup"
									colSpan={COLUMN_COUNT}
									className="bg-raised px-4 py-1.5 text-left font-mono text-[11px] font-semibold text-muted-foreground"
								>
									{entry.label}
								</th>
							</tr>
						) : (
							<TableRow
								key={`${entry.row.chartKey}-${entry.row.record.id}`}
								data-slot="sst-subrow"
								{...refAttributes(entry.row.ref, entry.row.record)}
								className={cn(
									'align-top border-b border-border/40',
									compact && '[&>td]:py-1',
									pairRowClass(entry.row),
								)}
							>
								<ZoneCell record={entry.row.record} />
								<TableCell className="w-20 font-mono text-sm font-semibold tabular-nums">
									<time
										dateTime={
											entry.row.ref.date
												? `${entry.row.ref.date}T${entry.row.ref.time}`
												: undefined
										}
									>
										{entry.row.ref.time}
									</time>
								</TableCell>
								<TableCell>
									<PairChip
										chart={entry.row.chart}
										label={entry.row.chartLabel}
									/>
								</TableCell>
								<SstTailCells
									record={entry.row.record}
									context={entry.row.ref.text}
								/>
							</TableRow>
						),
					)}
				</tbody>
			</table>
		</section>
	);
}
