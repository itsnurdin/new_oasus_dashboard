import { type BadgeVariant, badgeVariants } from '@/components/ui/badge';
import {
	type LiveChartPill,
	type LiveSrPill,
	type LiveTone,
	liveAgeText,
	liveFreshnessOf,
} from '@/lib/live-day-status';
import type { SstLiveDay } from '@/types/sst';

/**
 * D54: marks of a live Set Story trading day (P3, D-43). Semantic tokens only: fresh = neutral (muted), delayed =
 * warning (amber), stalled = destructive (red), final = success, final with a chart not ok = warning, SR set extended
 * (D-44) = info. Text is never re-cased.
 */
const VARIANT: Record<LiveTone, BadgeVariant> = {
	neutral: 'secondary',
	muted: 'muted',
	success: 'success',
	warning: 'warning',
	destructive: 'destructive',
	info: 'info',
};

export const LIVE_PROVISIONAL_TEXT = 'LIVE · provisional';

/** Rows of a trading day that is not final yet (D-32, D-43). */
export function LiveProvisionalBadge({ context }: { context: string }) {
	return (
		<span
			data-slot="live-provisional"
			title={`${context} · rows are provisional until the trading day is final`}
			className={badgeVariants({ variant: 'outline' })}
		>
			{LIVE_PROVISIONAL_TEXT}
		</span>
	);
}

/** Freshness badge of the live day plus its data age (open day) or the final coverage note (closed day). */
export function LiveDayFreshness({ day, context }: { day: SstLiveDay; context: string }) {
	const freshness = liveFreshnessOf(day);
	const age =
		!day.isFinal && day.dataAgeSeconds !== null ? liveAgeText(day.dataAgeSeconds) : null;
	return (
		<span
			data-slot="live-freshness"
			data-state={freshness.state}
			title={`${context} · ${freshness.text}${freshness.detail ? ` · ${freshness.detail}` : ''}${age ? ` · data age ${age}` : ''}`}
			className="inline-flex items-center gap-2"
		>
			<span className={badgeVariants({ variant: VARIANT[freshness.tone] })}>
				{freshness.text}
			</span>
			{age ? (
				<span className="font-mono text-xs text-muted-foreground tabular-nums">
					data age {age}
				</span>
			) : null}
		</span>
	);
}

/**
 * One chart whose last cycle is not ok (`fxeth down (circuit_open)`, `peth held: SR edge (from 2026-12-09 17:00 ET)`);
 * full context in the title.
 */
export function LiveChartPillBadge({ pill }: { pill: LiveChartPill }) {
	return (
		<span
			data-slot="live-chart-pill"
			data-chart={pill.chart}
			data-state={pill.state}
			title={pill.title}
			className={badgeVariants({ variant: VARIANT[pill.tone] })}
		>
			{pill.text}
		</span>
	);
}

/** D-44: one chart whose SR set the worker extended by its edge pattern (`peth SR extended +9 below`), info tone. */
export function LiveSrPillBadge({ pill }: { pill: LiveSrPill }) {
	return (
		<span
			data-slot="live-sr-pill"
			data-chart={pill.chart}
			title={pill.title}
			className={badgeVariants({ variant: VARIANT[pill.tone] })}
		>
			{pill.text}
		</span>
	);
}
