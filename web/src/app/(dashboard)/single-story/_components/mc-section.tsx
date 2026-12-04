'use client';

import { useMemo } from 'react';
import {
	ColGroup,
	ColumnStrip,
	FIXED_TABLE_CLASS,
	ScreenReaderHead,
	type StripColumn,
	useSyncedScrollX,
	widthOf,
} from '@/components/column-strip';
import { StoryAction } from '@/components/token-pill';
import { WindowedList } from '@/components/windowed-list';
import {
	clockHhmm,
	NOT_IN_PREZONE,
	NOT_IN_PREZONE_SHORT,
	pipelineColumnsOf,
	pipelineTag,
	SINGLE_STORY_TAG_WIDTH,
	storyCharParts,
} from '@/lib/pipeline-columns';
import { cn } from '@/lib/utils';
import { useViewSettings } from '@/stores/view-settings';
import type { PipelineRow } from '@/types/pipeline';
import { type McGroup, mcGroupTitle, type PipelineViewRow } from '../_lib/pipeline-view';

/**
 * Single Story encounter list of one chart, grouped by Magnetic Cycle (MC): one card per MC (titled MC-1, MC-2 ...; the unique id is in the MC_id column), every row of the range inside it
 * (no cap, the page scrolls). A tag column names carry / tail rows, the grey "not in Prezone yet"
 * rows (compact `noPZ`, an abbr whose title and the card legend spell it out) and the clock zone of every other row
 * (grey is a tint plus a text tag, never colour alone). StoryChar shows one char per line.
 * One sticky header strip above the list serves every card (see components/column-strip).
 * Cells render verbatim; Time shows HH:MM.
 */
/** First guess of one MC card in px; the real height is measured when the card mounts. */
const MC_CARD_ESTIMATE = 480;
/** Pipeline key of the column Single Story labels StoryChar. */
const STORYCHAR_KEY = 'AQGTAtype';

const FOCUSABLE_SCROLL_REGION = { tabIndex: 0 } as const;

/** Tag first, then the twelve pipeline columns in the Single Story order (TpPdLtime, TpPdLnum right after AQnum; AQGTAtype shown as StoryChar), then any extra served column. */
function stripColumnsOf(served: readonly string[]): StripColumn[] {
	return [
		{ id: 'tag', label: 'Tag', width: SINGLE_STORY_TAG_WIDTH },
		...pipelineColumnsOf(served, { variant: 'single-story' }).map((column) => ({
			id: column.key,
			label: column.label,
			width: column.width,
		})),
	];
}

const CELL_CLASS =
	'overflow-hidden px-3 py-1.5 font-mono text-ellipsis whitespace-nowrap tabular-nums first:pl-4 last:pr-4';

/** Compact Tag text; the `noPZ` part is an abbreviation whose title spells "not in Prezone yet". */
function TagText({ text }: { text: string }) {
	const parts = text.split(' · ');
	return parts.map((part, index) => (
		<span key={part}>
			{index > 0 ? ' · ' : null}
			{part === NOT_IN_PREZONE_SHORT ? (
				<abbr title={NOT_IN_PREZONE} className="no-underline">
					{part}
				</abbr>
			) : (
				part
			)}
		</span>
	));
}

/** The stored StoryChar text (with its separators) as the cell title, so the raw value stays one hover away. */
function storyCharTitle(entry: PipelineViewRow<PipelineRow>, column: string): string | undefined {
	if (column !== STORYCHAR_KEY) return undefined;
	const value = entry.row.cells[column] ?? '';
	return value === '' ? undefined : value;
}

function PipelineCell({ entry, column }: { entry: PipelineViewRow<PipelineRow>; column: string }) {
	const value = entry.row.cells[column] ?? '';
	if (column === 'time')
		return (
			<time dateTime={value.replace(' ', 'T')} className="font-semibold">
				{clockHhmm(value)}
			</time>
		);
	if (column === 'AQnum') return value === '' ? '—' : value;
	if (column === STORYCHAR_KEY) return <StoryChar value={value} />;
	return value;
}

/** StoryChar: one char per line, each rendered like a Set Story story action (token pills, verbatim); empty cell renders nothing. */
function StoryChar({ value }: { value: string }) {
	const parts = storyCharParts(value);
	if (parts.length === 0) return null;
	return (
		<ul data-slot="story-char" className="m-0 flex list-none flex-col gap-1 p-0">
			{parts.map((part, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: parts are positional and may repeat
				<li key={`${index}-${part}`}>
					<StoryAction value={part} />
				</li>
			))}
		</ul>
	);
}

function McTable({
	group,
	columns,
	chart,
	scrollRef,
	onScroll,
}: {
	group: McGroup<PipelineRow>;
	columns: readonly StripColumn[];
	chart: string;
	scrollRef: React.Ref<HTMLElement>;
	onScroll: React.UIEventHandler<HTMLElement>;
}) {
	const greyTint = useViewSettings((state) => state.greyNotInPrezone);
	return (
		<section
			ref={scrollRef}
			onScroll={onScroll}
			aria-label={`${mcGroupTitle(group)} rows of ${chart}, scrollable`}
			{...FOCUSABLE_SCROLL_REGION}
			className="w-full overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		>
			<table className={FIXED_TABLE_CLASS} style={{ minWidth: widthOf(columns) }}>
				<caption className="sr-only">
					{mcGroupTitle(group)} pipeline rows of {chart}, times in ET
				</caption>
				<ColGroup columns={columns} />
				<ScreenReaderHead columns={columns} />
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
							<td className={CELL_CLASS}>
								<TagText
									text={pipelineTag(entry.kind, entry.grey, entry.input.time, {
										compact: true,
									})}
								/>
							</td>
							{columns.slice(1).map((column) => (
								<td
									key={column.id}
									className={CELL_CLASS}
									title={storyCharTitle(entry, column.id)}
								>
									<PipelineCell entry={entry} column={column.id} />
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
	scrollRef,
	onScroll,
}: {
	group: McGroup<PipelineRow>;
	columns: readonly StripColumn[];
	chart: string;
	scrollRef: React.Ref<HTMLElement>;
	onScroll: React.UIEventHandler<HTMLElement>;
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
					<span
						data-slot="mc-span"
						className="font-mono text-sm font-bold text-foreground tabular-nums"
					>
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
						{NOT_IN_PREZONE_SHORT} = {NOT_IN_PREZONE} {group.grey}
					</span>
				) : null}
			</summary>
			<div className="border-t border-border/60">
				<McTable
					group={group}
					columns={columns}
					chart={chart}
					scrollRef={scrollRef}
					onScroll={onScroll}
				/>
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
	const stripColumns = useMemo(() => stripColumnsOf(columns), [columns]);
	const { stripRef, bodyRef, onBodyScroll } = useSyncedScrollX();
	return (
		<section
			aria-label={`Single Story encounter list of ${chart}`}
			className="flex flex-col gap-3"
		>
			<h2 className="text-sm font-semibold">
				Single Story encounter list{' '}
				<span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">
					{rowCount} rows · {groups.length} MC groups
				</span>
			</h2>
			{groups.length === 0 ? (
				<div className="hatch rounded-2xl border border-border/80 px-4 py-5">
					<p className="text-sm font-semibold text-foreground">No data for {chart}</p>
				</div>
			) : (
				<>
					<ColumnStrip columns={stripColumns} stripRef={stripRef} className="mx-px" />
					<WindowedList
						items={groups}
						getKey={(group) => group.key}
						estimateSize={MC_CARD_ESTIMATE}
						noun="MC groups"
						itemClassName="pb-3"
						renderItem={(group) => (
							<McCard
								group={group}
								columns={stripColumns}
								chart={chart}
								scrollRef={bodyRef}
								onScroll={onBodyScroll}
							/>
						)}
					/>
				</>
			)}
		</section>
	);
}
