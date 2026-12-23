'use client';

import Link from 'next/link';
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
import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import { TokenPill } from '@/components/token-pill';
import { WindowedList } from '@/components/windowed-list';
import { isChartId } from '@/config/charts';
import { withZone } from '@/lib/nuqs/zone-params';
import {
	clockHhmm,
	NOT_IN_PREZONE,
	NOT_IN_PREZONE_SHORT,
	pipelineColumnsOf,
	pipelineTag,
	SINGLE_STORY_TAG_WIDTH,
	storyCharParts,
} from '@/lib/pipeline-columns';
import { labelOf } from '@/lib/trading-day';
import { cn } from '@/lib/utils';
import { routes } from '@/routes';
import { useViewSettings } from '@/stores/view-settings';
import type { PipelineRow } from '@/types/pipeline';
import {
	type CarryPointer,
	carryPointerParts,
	carryPointerTitle,
	type McGroup,
	mcGroupTitle,
	mcSpanText,
	mcSpanTitle,
	mcStartNote,
	type PipelineViewRow,
	pluralise,
	rowCountText,
	withDateRows,
} from '../_lib/pipeline-view';

/**
 * Single Story encounter list of one chart, grouped by Magnetic Cycle (MC): one card per MC (titled MC-1, MC-2 ...; the unique id is in the MC_id column), every row of the range inside it
 * (no cap, the page scrolls). A tag column names carry / tail rows, the grey "not in Prezone yet"
 * rows (compact `noPZ`, an abbr whose title and the card legend spell it out) and the clock zone of every other row
 * (grey is a tint plus a text tag, never colour alone). StoryChar shows one char per line.
 * One sticky header strip above the list serves every card (see components/column-strip).
 * Cells render verbatim; Time shows HH:MM, and a full ET date row ("Wed 28 Oct 2026 ET", the Set Story separator)
 * opens each card and every change of calendar date (D46). The card span reads TpPdL -> cMCE (D45).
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

/** Marker of an adopted row (MC_id empty in the data, listed with the MC of its same-minute MCEND row), shown in its MC_id cell (D43). */
export const ADOPTED_MARK = '~';
export const ADOPTED_LEGEND = 'MC_id empty in the data, listed with this MC';
const ADOPTED_RULE = 'MC_id empty in the data, listed with MC';
/** Note of the fallback card: rows no MC close row in the same minute can list them with (rule R1 of mc-adoption.ts). */
export const NO_OWNER_NOTE = 'MC_id empty, no same-minute MC close row to list it with';
export const NO_OWNER_TITLE =
	'Rows whose MC_id is empty and whose minute has no single MC close row (MCEND or BA(c)-n) to list them with. In the Sept + Oct 2026 data these are the last candle snapshot rows of the data files (Sept seam, 31 Oct)';

/** Title and screen-reader text of the marker: the rule, the MC, then chart + trading day + HH:MM ET of the row. */
export function adoptedNote(
	chart: string,
	entry: PipelineViewRow<PipelineRow>,
	zone?: string | null,
): string {
	const day = entry.day === null ? '' : ` · ${labelOf(entry.day, zone)}`;
	return `${ADOPTED_RULE} ${entry.groupId} · ${chart}${day} · ${clockHhmm(entry.input.time)} ET`;
}

/** MC_id cell of an adopted row (D43): the stored cell is empty, the muted marker `~ <MC id>` stands in it. */
function AdoptedMarker({
	chart,
	entry,
	zone,
}: {
	chart: string;
	entry: PipelineViewRow<PipelineRow>;
	zone: string | null | undefined;
}) {
	const note = adoptedNote(chart, entry, zone);
	return (
		<abbr
			data-slot="adopted-marker"
			title={note}
			className="text-muted-foreground no-underline"
		>
			{`${ADOPTED_MARK} ${entry.groupId}`}
			<span className="sr-only"> ({note})</span>
		</abbr>
	);
}

/** Tag cell: the compact tag text only (D43: the adopted marker moved to the MC_id column). */
function TagCell({
	entry,
	zone,
}: {
	entry: PipelineViewRow<PipelineRow>;
	zone: string | null | undefined;
}) {
	return (
		<TagText
			text={pipelineTag(entry.kind, entry.grey, entry.input.time, { compact: true, zone })}
		/>
	);
}

/** The stored StoryChar text (with its separators) as the cell title, so the raw value stays one hover away. */
function storyCharTitle(entry: PipelineViewRow<PipelineRow>, column: string): string | undefined {
	if (column !== STORYCHAR_KEY) return undefined;
	const value = entry.row.cells[column] ?? '';
	return value === '' ? undefined : value;
}

function PipelineCell({
	entry,
	column,
	chart,
	zone,
}: {
	entry: PipelineViewRow<PipelineRow>;
	column: string;
	chart: string;
	zone: string | null | undefined;
}) {
	const value = entry.row.cells[column] ?? '';
	if (column === 'MC_id' && entry.adopted && value === '')
		return <AdoptedMarker chart={chart} entry={entry} zone={zone} />;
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

/** StoryChar: one char per line, each char ONE Set Story token pill (verbatim; only the B " | " splits); empty cell renders nothing. */
function StoryChar({ value }: { value: string }) {
	const parts = storyCharParts(value);
	if (parts.length === 0) return null;
	return (
		<ul data-slot="story-char" className="m-0 flex list-none flex-col gap-1 p-0">
			{parts.map((part, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: parts are positional and may repeat
				<li key={`${index}-${part}`}>
					<TokenPill token={part} />
				</li>
			))}
		</ul>
	);
}

function McTable({
	group,
	columns,
	chart,
	zone,
	scrollRef,
	onScroll,
}: {
	group: McGroup<PipelineRow>;
	columns: readonly StripColumn[];
	chart: string;
	zone: string | null | undefined;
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
					{withDateRows(group.rows).map((item) => {
						if (item.kind === 'sep')
							return (
								<tr
									key={`sep-${item.date}`}
									data-slot="pipeline-date-sep"
									data-date={item.date}
								>
									<th
										scope="colgroup"
										colSpan={columns.length}
										className="bg-raised px-4 py-1.5 text-left font-mono text-[11px] font-semibold text-muted-foreground"
									>
										{item.label}
									</th>
								</tr>
							);
						const entry = item.row;
						return (
							<tr
								key={entry.row.id}
								data-slot="pipeline-row"
								data-kind={entry.kind || 'own'}
								data-grey={entry.grey ? 'true' : undefined}
								data-adopted={entry.adopted ? 'true' : undefined}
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
									<TagCell entry={entry} zone={zone} />
								</td>
								{columns.slice(1).map((column) => (
									<td
										key={column.id}
										className={CELL_CLASS}
										title={storyCharTitle(entry, column.id)}
									>
										<PipelineCell
											entry={entry}
											column={column.id}
											chart={chart}
											zone={zone}
										/>
									</td>
								))}
							</tr>
						);
					})}
				</tbody>
			</table>
		</section>
	);
}

function McCard({
	group,
	columns,
	chart,
	zone,
	scrollRef,
	onScroll,
}: {
	group: McGroup<PipelineRow>;
	columns: readonly StripColumn[];
	chart: string;
	zone: string | null | undefined;
	scrollRef: React.Ref<HTMLElement>;
	onScroll: React.UIEventHandler<HTMLElement>;
}) {
	const title = mcGroupTitle(group);
	const spanTitle = mcSpanTitle(chart, group, zone);
	// D45: the first detection row stays reachable for a screen reader when the span starts at the TpPdL.
	const startNote = group.mcId === '' ? null : mcStartNote(chart, group, zone);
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
					title={group.mcId === '' ? NO_OWNER_TITLE : undefined}
				>
					{title}
				</span>
				<span className="font-mono text-xs text-muted-foreground tabular-nums">
					{rowCountText(group.rows.length)}
				</span>
				{group.mcId === '' ? (
					<span className="font-mono text-xs text-muted-foreground">{NO_OWNER_NOTE}</span>
				) : null}
				{group.mcId !== '' ? (
					<span
						data-slot="mc-span"
						title={spanTitle}
						className="font-mono text-sm font-bold text-foreground tabular-nums"
					>
						{mcSpanText(group)}
					</span>
				) : null}
				{startNote ? (
					<span data-slot="mc-start-note" className="sr-only">
						{startNote}
					</span>
				) : null}
				{group.gapNote ? <DataGapPill note={group.gapNote} /> : null}
				{group.carry > 0 ? (
					<span className="font-mono text-xs text-foreground">carry {group.carry}</span>
				) : null}
				{group.tail > 0 ? (
					<span className="font-mono text-xs text-foreground">tail {group.tail}</span>
				) : null}
				{group.adopted > 0 ? (
					<span className="font-mono text-xs text-muted-foreground">
						{ADOPTED_MARK} ({rowCountText(group.adopted)}) = {ADOPTED_LEGEND}
					</span>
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
					zone={zone}
					scrollRef={scrollRef}
					onScroll={onScroll}
				/>
			</div>
		</details>
	);
}

const NO_POINTERS: readonly CarryPointer[] = [];

/**
 * D41 R3: one muted line per MC of the previous day whose rows fall in this clock window. They are listed under their
 * owner day (not here), so the line says so and links that day: always shown, also above "No data".
 */
function CarryPointers({
	chart,
	context,
	pointers,
	zone,
}: {
	chart: string;
	context: string;
	pointers: readonly CarryPointer[];
	zone: string | null | undefined;
}) {
	if (pointers.length === 0) return null;
	return (
		<ul data-slot="carry-pointers" className="m-0 flex list-none flex-col gap-1 p-0">
			{pointers.map((pointer) => {
				const { lead, label, day } = carryPointerParts(pointer, zone);
				return (
					<li
						key={pointer.mcId}
						data-slot="carry-pointer"
						data-mc={pointer.mcId}
						title={carryPointerTitle(chart, context, pointer, zone)}
						className="font-mono text-xs text-muted-foreground"
					>
						{lead}
						{isChartId(chart) ? (
							<Link
								href={withZone(
									`${routes.web.singleStory.chart(chart)}?start=${day}&end=${day}`,
									{ get: () => zone ?? null },
								)}
								className="text-foreground underline underline-offset-2"
							>
								{label}
							</Link>
						) : (
							label
						)}
					</li>
				);
			})}
		</ul>
	);
}

export function McSection({
	chart,
	groups,
	columns,
	rowCount,
	pointers = NO_POINTERS,
	pointerContext = '',
	emptyGapNote = null,
	zone,
}: {
	chart: string;
	groups: readonly McGroup<PipelineRow>[];
	columns: readonly string[];
	rowCount: number;
	/** D41 R3: the previous day MCs whose rows fall in this window (`carryPointersOf`); none by default. */
	pointers?: readonly CarryPointer[];
	/** `pointerContextOf(range)`: trading day + clock window, for the title of a pointer line. */
	pointerContext?: string;
	/** D50: the `data gap` note when the whole range lies in a documented hole (`rangeGapOf`); shown with "No data". */
	emptyGapNote?: string | null;
	/** The zone of the page (default Zone 1): the tag column reads its clock and the pointer link carries it. */
	zone?: string | null;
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
					{rowCountText(rowCount)} · {pluralise(groups.length, 'MC group')}
				</span>
			</h2>
			<CarryPointers chart={chart} context={pointerContext} pointers={pointers} zone={zone} />
			{groups.length === 0 ? (
				<div className="hatch rounded-2xl border border-border/80 px-4 py-5">
					<p className="text-sm font-semibold text-foreground">
						No data for {chart}
						{emptyGapNote ? <DataGapPill note={emptyGapNote} /> : null}
					</p>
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
								zone={zone}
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
