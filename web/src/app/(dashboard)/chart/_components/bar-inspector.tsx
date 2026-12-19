'use client';

import { ArrowLeftIcon, ArrowRightIcon, CopyIcon, CornerUpLeftIcon, XIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChartId } from '@/config/charts';
import type { ChartMarker, MarkerField } from '@/lib/chart-view/markers';
import { cn } from '@/lib/utils';
import type { PairCandle } from '@/types/pairs';
import { barOf } from '../_lib/bar-navigation';
import type { BarTooltip } from '../_lib/bar-tooltip';
import { EMPTY_VALUE, stampOf } from '../_lib/chart-markers';
import { spreadText } from '../_lib/spread';

/**
 * Stage 2 of the workbench (D28): the docked inspector of the pinned bar. It names the bar (chart ·
 * trading day · date time ET · candle size), its OHLCV, and lists EVERY record of the bar grouped
 * SST, Cycle, PIPE with every field verbatim. Empty fields ('—') are folded by default and the
 * fold says how many; "Empty (—)" shows them. MC copies to the clipboard; TpPdLtime pins the
 * origin bar. Prev / Next (also `[` `]`, and ← → while the inspector has focus) step through the
 * bars that hold records.
 */
/** How long the copy message stays (ms). */
const COPY_MESSAGE_MS = 2500;

const BUTTON =
	'inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11';

export interface InspectorProps {
	readonly chart: ChartId;
	readonly content: BarTooltip | null;
	readonly candle: PairCandle | null;
	readonly tf: number;
	/** Dataset zone of the bars (the bar grid follows its day start); absent = Zone 1. */
	readonly zone?: string;
	/** 1-based position of the pinned bar among the bars with records, and their count. */
	readonly position: number | null;
	readonly detected: number;
	readonly canPrev: boolean;
	readonly canNext: boolean;
	readonly onPrev: () => void;
	readonly onNext: () => void;
	readonly onClose: () => void;
	/** Pins the origin bar; only offered when `canJump` says the bar is in the loaded span. */
	readonly onJump: (bar: number) => void;
	readonly canJump: (bar: number) => boolean;
}

function FieldValue({
	field,
	record,
	tf,
	zone,
	onCopy,
	onJump,
	canJump,
}: {
	field: MarkerField;
	record: ChartMarker;
	tf: number;
	zone?: string;
	onCopy: (text: string) => void;
	onJump: (bar: number) => void;
	canJump: (bar: number) => boolean;
}) {
	const value = field.values.join(' ');
	if (field.name === 'MC' && value !== EMPTY_VALUE) {
		return (
			<span className="inline-flex items-start gap-1">
				<span className="break-all">{value}</span>
				<button
					type="button"
					aria-label={`Copy MC ${value}`}
					onClick={() => onCopy(value)}
					className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
				>
					<CopyIcon aria-hidden className="size-3" />
				</button>
			</span>
		);
	}
	const originBar = barOf(record.origin?.ms ?? null, tf, zone);
	if (field.name === 'TpPdLtime' && originBar !== null) {
		const own = barOf(record.ms, tf, zone) === originBar;
		if (!own && canJump(originBar)) {
			return (
				<button
					type="button"
					onClick={() => onJump(originBar)}
					aria-label={`Pin the TpPdL origin bar ${value} ET`}
					className="inline-flex items-center gap-1 pointer-coarse:min-h-11 pointer-coarse:px-2 rounded-sm text-right font-mono underline decoration-dotted underline-offset-2 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
				>
					{value}
					<CornerUpLeftIcon aria-hidden className="size-3" />
				</button>
			);
		}
		if (!own) {
			return (
				<span>
					{value}{' '}
					<span className="text-muted-foreground">(outside the loaded range)</span>
				</span>
			);
		}
	}
	return (
		<>
			{field.values.map((token, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a glossary may repeat a token.
				<span key={index} className="block break-all">
					{token}
				</span>
			))}
		</>
	);
}

function RecordCard({
	record,
	showEmpty,
	tf,
	zone,
	onCopy,
	onJump,
	canJump,
}: {
	record: ChartMarker;
	showEmpty: boolean;
	tf: number;
	zone?: string;
	onCopy: (text: string) => void;
	onJump: (bar: number) => void;
	canJump: (bar: number) => boolean;
}) {
	const fields: readonly MarkerField[] = record.fields ?? [
		{ name: 'text', values: [record.text === '' ? EMPTY_VALUE : record.text] },
		{ name: 'detail', values: [record.detail ? record.detail : EMPTY_VALUE] },
	];
	const isEmpty = (field: MarkerField) => field.values.every((value) => value === EMPTY_VALUE);
	const shown = showEmpty ? fields : fields.filter((field) => !isEmpty(field));
	const folded = fields.length - shown.length;
	return (
		<li
			data-slot="inspector-record"
			data-kind={record.kind}
			title={record.ref}
			aria-label={record.ref}
			className="flex flex-col gap-1 border-t border-border px-2.5 py-2 first:border-t-0"
		>
			<p className="m-0 flex items-center justify-between gap-2 font-mono text-[10.5px] text-muted-foreground tabular-nums">
				<span>{stampOf(record.ms)?.slice(11) ?? 'unparsed time'} ET</span>
				{record.grey ? (
					<span className="inline-flex items-center gap-1 font-sans">
						<span aria-hidden className="size-1.5 rounded-full bg-not-in-prezone" />
						not in Prezone yet
					</span>
				) : null}
			</p>
			<dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
				{shown.map((field) => (
					<div key={field.name} className="contents">
						<dt className="text-muted-foreground">{field.name}</dt>
						<dd className="m-0 text-right font-mono">
							<FieldValue
								field={field}
								record={record}
								tf={tf}
								zone={zone}
								onCopy={onCopy}
								onJump={onJump}
								canJump={canJump}
							/>
						</dd>
					</div>
				))}
			</dl>
			{folded > 0 ? (
				<p className="m-0 text-[10px] text-muted-foreground">
					{folded} empty {folded === 1 ? 'field' : 'fields'} (—) folded
				</p>
			) : null}
		</li>
	);
}

export function BarInspector({
	chart,
	content,
	candle,
	tf,
	zone,
	position,
	detected,
	canPrev,
	canNext,
	onPrev,
	onNext,
	onClose,
	onJump,
	canJump,
}: InspectorProps) {
	const [showEmpty, setShowEmpty] = useState(false);
	const [copied, setCopied] = useState('');

	// The copy message belongs to one bar: it clears after a moment and when the pin moves.
	const heading = content?.heading;
	// biome-ignore lint/correctness/useExhaustiveDependencies: the heading is the trigger (a new pinned bar).
	useEffect(() => {
		setCopied('');
	}, [heading]);
	useEffect(() => {
		if (copied === '') return;
		const timer = setTimeout(() => setCopied(''), COPY_MESSAGE_MS);
		return () => clearTimeout(timer);
	}, [copied]);

	function copy(text: string) {
		// No clipboard API outside a secure context (plain http): say so instead of doing nothing.
		if (!navigator.clipboard) {
			setCopied(`Copy failed (the clipboard needs https) · MC ${text}`);
			return;
		}
		navigator.clipboard
			.writeText(text)
			.then(() => setCopied(`Copied MC ${text}`))
			.catch(() => setCopied(`Copy failed · MC ${text}`));
	}

	return (
		<aside
			aria-label="Pinned bar inspector"
			data-slot="bar-inspector"
			onKeyDown={(event) => {
				if (event.target instanceof HTMLInputElement) return;
				if (event.key === 'ArrowLeft' && canPrev) onPrev();
				if (event.key === 'ArrowRight' && canNext) onNext();
			}}
			className="flex max-h-[640px] min-h-0 w-full shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-card @5xl:w-[360px]"
		>
			<div className="flex flex-col gap-2 border-b border-border bg-raised p-2.5">
				<div className="flex items-center justify-between gap-2">
					<h2 className="m-0 flex items-center gap-1.5 text-xs font-semibold">
						<span
							aria-hidden
							className={cn(
								'size-2 rounded-full',
								content ? 'bg-primary' : 'bg-muted-foreground',
							)}
						/>
						Pinned bar inspector
					</h2>
					<span className="flex items-center gap-1">
						<span className="rounded-full border border-border bg-card px-2 font-mono text-[11px] tabular-nums">
							{content
								? `${content.total} ${content.total === 1 ? 'record' : 'records'}`
								: 'nothing pinned'}
						</span>
						{content ? (
							<button
								type="button"
								aria-label="Unpin the bar"
								onClick={onClose}
								className="inline-flex size-6 items-center justify-center rounded-sm outline-none hover:bg-card focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
							>
								<XIcon aria-hidden className="size-3.5" />
							</button>
						) : null}
					</span>
				</div>
				{content ? (
					<div className="rounded-md border border-border bg-card px-2.5 py-1.5">
						<p
							data-slot="inspector-heading"
							className="m-0 font-mono text-[11px] font-semibold tabular-nums"
						>
							{content.heading}
						</p>
						<p
							data-slot="inspector-ohlc"
							className="m-0 font-mono text-[11px] text-muted-foreground tabular-nums"
						>
							{candle
								? `O ${candle.open} · H ${candle.high} · L ${candle.low} · C ${candle.close} · Vol ${candle.volume ?? '—'} · Spread ${spreadText(chart, candle.spread)}`
								: 'No candle in this bar'}
						</p>
					</div>
				) : null}
				<div className="flex flex-wrap items-center justify-between gap-2">
					<div className="flex items-center gap-1">
						<button
							type="button"
							onClick={onPrev}
							disabled={!canPrev}
							className={BUTTON}
							title="Previous bar with records ([)"
						>
							<ArrowLeftIcon aria-hidden className="size-3" />
							Prev marker
						</button>
						<button
							type="button"
							onClick={onNext}
							disabled={!canNext}
							className={BUTTON}
							title="Next bar with records (])"
						>
							Next marker
							<ArrowRightIcon aria-hidden className="size-3" />
						</button>
					</div>
					<span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
						{position === null
							? `${detected} bars with records`
							: `bar ${position} of ${detected}`}
					</span>
					<label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground pointer-coarse:min-h-11">
						<input
							type="checkbox"
							checked={showEmpty}
							onChange={(event) => setShowEmpty(event.target.checked)}
							className="size-3.5 accent-primary"
						/>
						Empty (—)
					</label>
				</div>
			</div>
			<p role="status" className="sr-only">
				{copied}
			</p>
			<section
				data-slot="inspector-body"
				// biome-ignore lint/a11y/noNoninteractiveTabindex: the record list scrolls and must be reachable by keyboard.
				tabIndex={0}
				aria-label={content ? `Records · ${content.heading}` : 'Records'}
				className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
			>
				{!content ? (
					<p className="m-0 rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
						Click a bar on the chart, a row of the marker table, or Next marker (]) to
						pin a bar. Every record of the pinned bar is listed here.
					</p>
				) : content.total === 0 ? (
					<p className="m-0 rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
						No SST, PIPE or Cycle record on this bar. Use Prev / Next marker to step to
						a bar with records.
					</p>
				) : (
					content.groups.map((group) => (
						<section
							key={group.kind}
							aria-label={`${group.title} (${group.records.length})`}
							className="overflow-hidden rounded-lg border border-border"
						>
							<h3 className="m-0 flex items-center justify-between border-b border-border bg-raised px-2.5 py-1.5 text-[11px] font-semibold">
								<span>
									{group.title} ({group.records.length})
								</span>
							</h3>
							<ul className="m-0 list-none p-0">
								{group.records.map((record) => (
									<RecordCard
										key={record.id}
										record={record}
										showEmpty={showEmpty}
										tf={tf}
										zone={zone}
										onCopy={copy}
										onJump={onJump}
										canJump={canJump}
									/>
								))}
							</ul>
						</section>
					))
				)}
			</section>
			{copied ? (
				<p
					aria-hidden
					className="m-0 border-t border-border px-2.5 py-1 text-[11px] text-muted-foreground"
				>
					{copied}
				</p>
			) : null}
		</aside>
	);
}
