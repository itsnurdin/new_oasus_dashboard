import { ArrowDownIcon, ArrowUpRightIcon, GitMergeIcon, HashIcon, RadioIcon } from 'lucide-react';
import type React from 'react';
import { BaseCard } from '@/components/card/base-card';
import { EmptyState } from '@/components/empty-state';
import { AqValue, SignalBadge, TextCell, ZoneBadge } from '@/components/market-cells';
import { Skeleton } from '@/components/ui/skeleton';
import type { ChartDef } from '@/config/charts';
import { timezoneLabel, toZonedView } from '@/lib/timezone';
import { describeTradingDay } from '@/lib/trading-day';
import type { QuoteTimezone } from '@/routes';
import { PAIR_HISTORY_TIMEZONE } from '@/services/pairs/mappers';
import type { MarketRow } from '@/types/pairs';

/**
 * Latest-row hero of the Single Story page (current page `App.jsx:394-464`): Entry / Exit,
 * MR & MCID, Cross & Route, Latest Signal with Type & Action and the signal time. The hardcoded
 * "BTC", "LIVE DATA" and "ACTIVE" texts are gone: venue/asset come from config/charts and the
 * signal class from the AQ sign.
 */
interface HeroCardProps {
	chart: ChartDef;
	latest: MarketRow | undefined;
	loading: boolean;
	fetchedAt: string | null;
	/** Display timezone of the signal time (D16); the UTC time stays beneath it. */
	tz: QuoteTimezone;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex min-w-0 flex-col gap-1">
			<span className="text-[10px] font-semibold tracking-wider text-muted-foreground">
				{label}
			</span>
			<div className="min-w-0 text-sm font-semibold break-words text-foreground">
				{children}
			</div>
		</div>
	);
}

function Pair({ left, right }: { left: string | null; right: string | null }) {
	return (
		<span className="inline-flex flex-wrap items-center gap-1">
			<TextCell value={left} mono />
			<span className="text-muted-foreground">/</span>
			<TextCell value={right} mono />
		</span>
	);
}

function SignalTime({ latest, tz }: { latest: MarketRow; tz: QuoteTimezone }) {
	const view = toZonedView(latest.time, PAIR_HISTORY_TIMEZONE, tz);
	if (!view) return <TextCell value={latest.time} mono />;
	return (
		<span className="flex flex-col" title={view.utc}>
			<span className="font-mono tabular-nums">
				{view.local} <span className="text-xs text-muted-foreground">{view.offset}</span>
			</span>
			<span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">
				{view.utc}
			</span>
		</span>
	);
}

function HeroBody({ latest, tz }: { latest: MarketRow; tz: QuoteTimezone }) {
	return (
		<div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
			<Field label="Entry / Exit">
				<span className="flex flex-col gap-1">
					<span className="inline-flex items-center gap-1">
						<ArrowUpRightIcon aria-hidden className="size-3.5 text-success" />
						<TextCell value={latest.entryType} />
					</span>
					<span className="inline-flex items-center gap-1">
						<ArrowDownIcon aria-hidden className="size-3.5 text-destructive" />
						<TextCell value={latest.exitType} />
					</span>
				</span>
			</Field>
			<Field label="MR & MCID">
				<span className="inline-flex items-center gap-1">
					<HashIcon aria-hidden className="size-3.5 text-muted-foreground" />
					<Pair left={latest.mr} right={latest.mcId} />
				</span>
			</Field>
			<Field label="Cross & Route">
				<span className="inline-flex items-center gap-1">
					<GitMergeIcon aria-hidden className="size-3.5 text-muted-foreground" />
					<Pair left={latest.crossnum} right={latest.route} />
				</span>
			</Field>
			<Field label="Latest signal">
				<span className="flex flex-wrap items-center gap-2">
					<SignalBadge signal={latest.signal} />
					<AqValue aqNum={latest.aqNum} aqText={latest.aqText} />
				</span>
			</Field>
			<Field label="Type & Action">
				<Pair left={latest.aqGtaType} right={latest.action} />
			</Field>
			<Field label={`Signal time · ${timezoneLabel(tz)}`}>
				<span className="flex flex-wrap items-center gap-2">
					<SignalTime latest={latest} tz={tz} />
					<ZoneBadge zone={latest.zone} />
				</span>
			</Field>
			<Field label="Trading day">
				{latest.tradingDay ? (
					describeTradingDay(latest.tradingDay)
				) : (
					<TextCell value={null} />
				)}
			</Field>
		</div>
	);
}

export function HeroCard({ chart, latest, loading, fetchedAt, tz }: HeroCardProps) {
	return (
		<BaseCard
			icon={RadioIcon}
			title={`${chart.label} · latest row`}
			description={`${chart.venue} ${chart.asset} · ${chart.historyPair}`}
			headerRight={
				fetchedAt ? (
					<span className="font-mono text-xs text-muted-foreground tabular-nums">
						fetched {fetchedAt}
					</span>
				) : null
			}
		>
			{loading ? (
				<div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
					<Skeleton className="h-10" />
					<Skeleton className="h-10" />
					<Skeleton className="h-10" />
					<Skeleton className="h-10" />
				</div>
			) : latest ? (
				<HeroBody latest={latest} tz={tz} />
			) : (
				<EmptyState
					kind="no-data"
					size="compact"
					title={`No data for ${chart.label}`}
					description="The result table returned no rows."
				/>
			)}
		</BaseCard>
	);
}
