'use client';

import { WindowedList } from '@/components/windowed-list';
import { cn } from '@/lib/utils';
import { useViewSettings } from '@/stores/view-settings';
import type { PipelineRow } from '@/types/pipeline';
import { type McGroup, mcGroupTitle } from '../_lib/pipeline-view';

/**
 * Pipeline of one chart by Magnetic Cycle (MC): one card per MC, every row of the range inside it
 * (no cap, the page scrolls). A tag column names carry / tail rows and the grey "not in Prezone yet"
 * rows (grey is a tint plus a text tag, never colour alone). Cells render verbatim.
 */
/** First guess of one MC card in px; the real height is measured when the card mounts. */
const MC_CARD_ESTIMATE = 480;

const FOCUSABLE_SCROLL_REGION = { tabIndex: 0 } as const;

function McTable({
	group,
	columns,
	chart,
}: {
	group: McGroup<PipelineRow>;
	columns: readonly string[];
	chart: string;
}) {
	const greyTint = useViewSettings((state) => state.greyNotInPrezone);
	return (
		<section
			aria-label={`${mcGroupTitle(group)} rows of ${chart}, scrollable`}
			{...FOCUSABLE_SCROLL_REGION}
			className="w-full overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		>
			<table className="w-full border-collapse text-xs">
				<caption className="sr-only">
					{mcGroupTitle(group)} pipeline rows of {chart}, times in ET
				</caption>
				<thead>
					<tr className="bg-raised text-left text-[10px] font-semibold tracking-wider text-muted-foreground">
						<th scope="col" className="px-3 py-2 first:pl-4">
							Tag
						</th>
						{columns.map((column) => (
							<th key={column} scope="col" className="px-3 py-2 whitespace-nowrap">
								{column}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{group.rows.map((entry) => (
						<tr
							key={entry.row.id}
							data-slot="pipeline-row"
							data-kind={entry.kind || 'own'}
							data-grey={entry.grey ? 'true' : undefined}
							data-chart={chart}
							data-ref={entry.ref}
							title={entry.ref}
							aria-label={entry.ref}
							className={cn(
								'border-t border-border/40 align-top',
								entry.grey && greyTint && 'bg-not-in-prezone/6',
							)}
						>
							<td className="px-3 py-1.5 pl-4 font-mono whitespace-nowrap">
								{entry.kind !== '' ? (
									<span className="mr-1">{entry.kind}</span>
								) : null}
								{entry.grey ? <span>not in Prezone yet</span> : null}
							</td>
							{columns.map((column) => (
								<td
									key={column}
									className="px-3 py-1.5 font-mono whitespace-nowrap tabular-nums"
								>
									{entry.row.cells[column] ?? ''}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</section>
	);
}

function McCard({
	group,
	columns,
	chart,
}: {
	group: McGroup<PipelineRow>;
	columns: readonly string[];
	chart: string;
}) {
	const title = mcGroupTitle(group);
	return (
		<details
			open
			data-slot="mc-card"
			data-mc={group.key}
			className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs"
		>
			<summary className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring">
				<span
					className="font-mono text-sm font-semibold"
					title={group.mcId === '' ? 'Pipeline rows whose MC_id is empty' : undefined}
				>
					{title}
				</span>
				<span className="font-mono text-xs text-muted-foreground tabular-nums">
					{group.rows.length} {group.rows.length === 1 ? 'row' : 'rows'}
				</span>
				{group.mcId !== '' ? (
					<span className="font-mono text-xs text-muted-foreground">
						{group.start ? `${group.start.slice(0, 16)} ET` : 'start unknown'} {'->'}{' '}
						{group.end ? `${group.end.slice(0, 16)} ET` : 'still running'}
					</span>
				) : null}
				{group.carry > 0 ? (
					<span className="font-mono text-xs text-foreground">carry {group.carry}</span>
				) : null}
				{group.tail > 0 ? (
					<span className="font-mono text-xs text-foreground">tail {group.tail}</span>
				) : null}
				{group.grey > 0 ? (
					<span className="font-mono text-xs text-muted-foreground">
						not in Prezone yet {group.grey}
					</span>
				) : null}
			</summary>
			<div className="border-t border-border/60">
				<McTable group={group} columns={columns} chart={chart} />
			</div>
		</details>
	);
}

export function McSection({
	chart,
	groups,
	columns,
	rowCount,
}: {
	chart: string;
	groups: readonly McGroup<PipelineRow>[];
	columns: readonly string[];
	rowCount: number;
}) {
	return (
		<section
			aria-label={`Pipeline by Magnetic Cycle (MC) of ${chart}`}
			className="flex flex-col gap-3"
		>
			<h2 className="text-sm font-semibold">
				Pipeline by Magnetic Cycle (MC){' '}
				<span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">
					{rowCount} rows · {groups.length} groups
				</span>
			</h2>
			{groups.length === 0 ? (
				<div className="hatch rounded-2xl border border-border/80 px-4 py-5">
					<p className="text-sm font-semibold text-foreground">No data for {chart}</p>
				</div>
			) : (
				<WindowedList
					items={groups}
					getKey={(group) => group.key}
					estimateSize={MC_CARD_ESTIMATE}
					noun="MC groups"
					itemClassName="pb-3"
					renderItem={(group) => <McCard group={group} columns={columns} chart={chart} />}
				/>
			)}
		</section>
	);
}
