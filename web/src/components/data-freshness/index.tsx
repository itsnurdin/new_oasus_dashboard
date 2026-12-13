import { Badge } from '@/components/ui/badge';
import { LIVE_ENGINE_PAUSED, LIVE_ENGINE_PAUSED_NOTICE } from '@/config/live-engine';
import {
	type ChartFreshnessEntry,
	type FreshnessState,
	freshnessAriaLabel,
	STALE_AFTER_MS,
} from '@/lib/data-freshness';

type BadgeTone = 'warning' | 'success' | 'muted';

/** State -> badge text and tone. `unknown` (clock not known yet) shows no badge. */
const BADGE: Record<Exclude<FreshnessState, 'unknown'>, { text: string; tone: BadgeTone }> = {
	stale: { text: 'stale', tone: 'warning' },
	fresh: { text: 'fresh', tone: 'success' },
	empty: { text: 'no live row', tone: 'muted' },
	unreadable: { text: 'time unreadable', tone: 'muted' },
};

const NOT_PAUSED_NOTICE = `No new row for over ${STALE_AFTER_MS / 60_000} min on a chart marked stale.`;

function FreshnessItem({ entry }: { entry: ChartFreshnessEntry }) {
	const badge = entry.state === 'unknown' ? null : BADGE[entry.state];
	return (
		<li
			data-chart={entry.chart}
			data-state={entry.state}
			aria-label={freshnessAriaLabel(entry.chart, entry)}
			className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5 text-xs"
		>
			<span className="font-semibold text-foreground">{entry.chart}</span>
			{entry.newestEt ? (
				<span className="font-mono text-muted-foreground tabular-nums">
					{entry.newestEt} ET
				</span>
			) : null}
			{entry.ageLabel ? (
				<span className="font-mono text-muted-foreground tabular-nums">
					{entry.ageLabel} ago
				</span>
			) : null}
			{badge ? <Badge variant={badge.tone}>{badge.text}</Badge> : null}
		</li>
	);
}

/**
 * D52: age of the newest live row per chart, on the ET clock (D19). Stale charts get the warning badge and one
 * status line; no row of any table is hidden or changed by this strip.
 */
export function FreshnessStrip({
	entries,
	paused = LIVE_ENGINE_PAUSED,
}: {
	entries: readonly ChartFreshnessEntry[];
	paused?: boolean;
}) {
	const anyStale = entries.some((entry) => entry.state === 'stale');
	return (
		<section aria-label="Live data freshness (ET)" className="flex flex-col gap-2">
			<ul className="flex flex-wrap gap-2">
				{entries.map((entry) => (
					<FreshnessItem key={entry.chart} entry={entry} />
				))}
			</ul>
			{anyStale ? (
				<p
					role="status"
					className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground"
				>
					{paused ? LIVE_ENGINE_PAUSED_NOTICE : NOT_PAUSED_NOTICE}
				</p>
			) : null}
		</section>
	);
}
