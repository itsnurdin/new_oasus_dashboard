import { TableRow } from '@/components/ui/table';
import { ZoneChip } from '@/components/zone-chip';
import { cn } from '@/lib/utils';
import type { MinuteRow } from '../_lib/group-by-minute';
import { SstSubRowCells } from './sst-subrow';

/**
 * One UTC minute of one chart: a row-group whose header cell (time, date, zone chip and the
 * `chart · 7-8 Sep · 2026-09-08 02:55 UTC` context) spans one sub-row per sst record.
 */
interface SstRowProps {
	row: MinuteRow;
	chartLabel: string;
	dayLabel: string;
}

export function minuteContext(chartLabel: string, dayLabel: string, row: MinuteRow): string {
	if (row.instant === null) return `${chartLabel} · ${dayLabel} · ${row.time} (unparsed time)`;
	return `${chartLabel} · ${dayLabel} · ${row.date} ${row.time} UTC`;
}

export function SstRow({ row, chartLabel, dayLabel }: SstRowProps) {
	const context = minuteContext(chartLabel, dayLabel, row);
	return (
		<tbody data-slot="sst-minute" data-minute={row.key} className="border-b border-border/60">
			{row.records.map((record, index) => (
				<TableRow
					key={record.id}
					data-slot="sst-subrow"
					data-record-id={record.id}
					className={cn('align-top', index > 0 && 'border-border/30 border-dashed')}
				>
					{index === 0 ? (
						<th
							scope="rowgroup"
							rowSpan={row.records.length}
							aria-label={context}
							className="w-40 border-r border-border/40 bg-raised/40 py-2 pr-3 pl-4 text-left align-top font-normal"
						>
							<span className="flex flex-col gap-1">
								<time
									dateTime={row.instant ?? undefined}
									className="font-mono text-sm font-semibold text-foreground tabular-nums"
								>
									{row.time}
								</time>
								<span className="font-mono text-[11px] text-muted-foreground">
									{row.date}
								</span>
								{row.zone ? <ZoneChip zone={row.zone} /> : null}
								<span className="text-[10px] leading-tight text-muted-foreground">
									{context}
								</span>
								{row.records.length > 1 ? (
									<span className="text-[10px] text-muted-foreground">
										{row.records.length} records
									</span>
								) : null}
							</span>
						</th>
					) : null}
					<SstSubRowCells record={record} />
				</TableRow>
			))}
		</tbody>
	);
}
