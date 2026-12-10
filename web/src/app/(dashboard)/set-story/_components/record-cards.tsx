import { AqNum } from '@/components/aq-num';
import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import { OwnerDayPill } from '@/components/display-pill/owner-day-pill';
import { GlossaryLine } from '@/components/glossary-line';
import { StoryAction } from '@/components/token-pill';
import { cn } from '@/lib/utils';
import { type FlatRecord, withDateSeparators } from '../_lib/view-model';
import { pairRowClass } from './merged-table';
import { PairChip } from './pair-chip';
import { ShownStatus } from './shown-status';
import { refAttributes } from './sst-row';
import { MaxCapValue } from './sst-subrow';

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex min-w-0 flex-col">
			<dt className="text-[10px] text-muted-foreground">{label}</dt>
			<dd className="font-mono text-xs break-words">{children}</dd>
		</div>
	);
}

function dash(value: string | null) {
	return value === null ? <span className="text-muted-foreground">—</span> : value;
}

/**
 * Story Cards: one card per sst record. Cards are not clickable, so no hover lift and no accent
 * bar; the chart chip carries the identity. `tint` colours the card by pair (merge mode).
 */
export function RecordCards({
	rows,
	showChart,
	tint,
	compact,
	tone = 'detail',
}: {
	rows: readonly FlatRecord[];
	showChart: boolean;
	tint: boolean;
	compact: boolean;
	tone?: 'detail' | 'recap';
}) {
	return (
		<ul
			data-slot="set-story-cards"
			className={cn(
				'm-0 grid list-none grid-cols-1 p-0 lg:grid-cols-2',
				compact ? 'gap-2 p-2' : 'gap-3 p-3',
			)}
		>
			{withDateSeparators(rows).map((entry) =>
				entry.kind === 'sep' ? (
					<li
						key={`sep-${entry.date}`}
						data-slot="sst-date-sep"
						data-date={entry.date}
						className={cn(
							'col-span-full rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold text-muted-foreground',
							tone === 'recap' ? 'bg-recap-head' : 'bg-raised',
						)}
					>
						{entry.label}
					</li>
				) : (
					<li key={`${entry.row.chartKey}-${entry.row.record.id}`} className="min-w-0">
						<article
							data-slot="sst-card"
							{...refAttributes(entry.row.ref, entry.row.record)}
							className={cn(
								'flex flex-col gap-2 rounded-xl border border-border/80',
								tone === 'recap' ? 'bg-recap' : 'bg-card',
								compact ? 'p-2' : 'p-3',
								tint && pairRowClass(entry.row),
							)}
						>
							<header className="flex flex-wrap items-center gap-2">
								<time className="font-mono text-sm font-semibold tabular-nums">
									{entry.row.ref.time}
								</time>
								{showChart ? (
									<PairChip
										chart={entry.row.chart}
										label={entry.row.chartLabel}
									/>
								) : null}
								<ShownStatus
									record={entry.row.record}
									context={entry.row.ref.text}
								/>
							</header>
							<div>
								<StoryAction value={entry.row.record.story_action} />
								{entry.row.record.displayGap ? (
									<DataGapPill note={entry.row.record.displayGap.note} />
								) : null}
								{entry.row.record.displayOwner ? (
									<OwnerDayPill
										timestamp={entry.row.record.timestamp}
										mark={entry.row.record.displayOwner}
									/>
								) : null}
							</div>
							<dl className="m-0 grid grid-cols-3 gap-x-3 gap-y-1">
								<Fact label="Detection zone">
									{dash(entry.row.record.detection_zone)}
								</Fact>
								<Fact label="AQ #">
									<AqNum value={entry.row.record.aq_num} />
								</Fact>
								<Fact label="Max CAP">
									<MaxCapValue record={entry.row.record} />
								</Fact>
							</dl>
							<GlossaryLine
								entries={entry.row.record.glossary}
								addedAt={entry.row.record.displayAdded}
								copiedAt={entry.row.record.displayCopied}
								copiedFrom={entry.row.record.displayFrom}
								moved={entry.row.record.displayMoved}
							/>
						</article>
					</li>
				),
			)}
		</ul>
	);
}
