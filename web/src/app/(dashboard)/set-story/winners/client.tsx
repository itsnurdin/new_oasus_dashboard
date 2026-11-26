'use client';

import { useQueryStates } from 'nuqs';
import { AqNum } from '@/components/aq-num';
import { BaseCard } from '@/components/card/base-card';
import { ChartBadge } from '@/components/chart-badge';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { GlossaryLine } from '@/components/glossary-line';
import { PageHeader, PageShell } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { StoryAction } from '@/components/token-pill';
import { TradingDayPicker } from '@/components/trading-day-picker';
import { chartBySstPair } from '@/config/charts';
import { labelOf } from '@/lib/trading-day';
import { useSstDates } from '@/services/sst/get-sst-dates';
import { useSstWinners } from '@/services/sst/get-sst-winners';
import { DEFAULT_ZONE, latestDayOf } from '@/services/sst/mappers';
import type { SstWinner } from '@/services/sst/winners-schema';
import { ChartCardsSkeleton } from '../_components/states';
import { setStorySearchParams, setStoryUrlOptions } from '../search-params';

const WINNER_PARAMS = { day: setStorySearchParams.day, zone: setStorySearchParams.zone };

function WinnerCard({ winner, dayLabel }: { winner: SstWinner; dayLabel: string }) {
	const chart = chartBySstPair(winner.pair);
	return (
		<BaseCard
			title={<ChartBadge chart={chart} pair={winner.pair} />}
			description={`${chart?.id ?? winner.pair} · ${dayLabel} · ${winner.date} ${winner.timestamp} UTC`}
			headerRight={<StatusBadge status={winner.status} />}
		>
			<div className="flex flex-col gap-3 p-4 text-xs">
				<div className="flex flex-wrap items-center gap-3">
					<StoryAction value={winner.story_action} />
					<span className="font-mono text-muted-foreground">{winner.domain ?? '—'}</span>
					<AqNum value={winner.pips} signed={false} />
				</div>
				<GlossaryLine entries={winner.glossary} />
				{winner.children.map((child) => (
					<div
						key={child.pair}
						className="flex flex-col gap-1 rounded-xl bg-muted/50 p-3"
					>
						<span className="flex items-center gap-2 font-mono">
							{child.pair} <StatusBadge status={child.status} />
						</span>
						<ul className="flex flex-col gap-0.5 font-mono">
							{child.history.map((entry, index) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: history rows carry no id
								<li key={index} className="flex flex-wrap gap-3">
									<span>{entry.time ?? '—'}</span>
									<span>{entry.zone ?? '—'}</span>
									<AqNum value={entry.aq_num} />
									<span>{entry.aq_type ?? '—'}</span>
									<span>{entry.action ?? '—'}</span>
									<GlossaryLine entries={entry.glossary} />
								</li>
							))}
						</ul>
					</div>
				))}
			</div>
		</BaseCard>
	);
}

/** Every winners row of the day, verbatim (legacy statuses such as `iWinner-2` render as outline badges). */
export function WinnersClient() {
	const [url, setUrl] = useQueryStates(WINNER_PARAMS, setStoryUrlOptions);
	const dates = useSstDates();
	const day = url.day ?? (dates.data ? latestDayOf(dates.data) : undefined);
	const zone = url.zone || DEFAULT_ZONE;
	const winners = useSstWinners(day ? { day, zone } : undefined);
	const dayLabel = day ? labelOf(day) : '';

	return (
		<PageShell>
			<PageHeader
				title="Set Story winners (legacy)"
				description="Legacy view: the endpoint only matches May 2025 tokens (iWinner-N, eGVA, isoeGVA)."
				actions={
					<TradingDayPicker
						options={dates.data ?? []}
						value={day}
						onChange={(next) => setUrl({ day: next })}
						disabled={!dates.data}
					/>
				}
			/>
			{winners.isError ? (
				<ProblemErrorState error={winners.error} onRetry={() => void winners.refetch()} />
			) : !winners.isSuccess ? (
				<ChartCardsSkeleton />
			) : winners.data.data.length === 0 ? (
				<EmptyState
					kind="no-data"
					framed
					title={`No winners for ${dayLabel}`}
					description={`${day} · ${zone}`}
				/>
			) : (
				<div className="flex flex-col gap-4">
					{winners.data.data.map((winner) => (
						<WinnerCard key={winner.id} winner={winner} dayLabel={dayLabel} />
					))}
				</div>
			)}
		</PageShell>
	);
}
