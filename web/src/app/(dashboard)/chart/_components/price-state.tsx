import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import type { ChartId } from '@/config/charts';
import { toProblemError } from '@/lib/api/problem';
import type { PairCandles } from '@/types/pairs';

const PRICE_FEED_MISSING_STATUS = 503;

const etMinute = (clock: string) => `${clock.slice(0, 16)} ET`;

/**
 * The price area when it has nothing to plot: the candles failed (503 "price feed not loaded" or
 * another problem) or the window holds no candle. Every state names the chart and the trading
 * day(s). Renders nothing when there are candles to draw. The marker table below stays either way.
 */
export function PriceState({
	chart,
	rangeText,
	series,
	error,
	gapNote = null,
	onRetry,
}: {
	chart: ChartId;
	rangeText: string;
	series: PairCandles | undefined;
	error: unknown;
	/** D50: `data gap` note when the range overlaps a documented hole of this chart (`rangeGapOf`); shown with the empty state. */
	gapNote?: string | null;
	onRetry: () => void;
}) {
	if (error) {
		const problem = toProblemError(error);
		if (problem.status === PRICE_FEED_MISSING_STATUS) {
			return (
				<div role="status" data-slot="price-state" data-state="feed-missing">
					<EmptyState
						kind="empty"
						size="compact"
						framed
						title={`Price feed not loaded · ${chart} · ${rangeText}`}
						description="The server holds no candle table yet (candles_m1). The SST and PIPE markers in the table below are real."
					/>
				</div>
			);
		}
		return (
			<div data-slot="price-state" data-state="error" className="flex flex-col gap-1">
				<p className="m-0 text-xs text-muted-foreground">
					Price chart of {chart} · {rangeText} could not load.
				</p>
				<ProblemErrorState error={error} onRetry={onRetry} size="compact" />
			</div>
		);
	}
	if (!series || series.candles.length > 0) return null;
	const span =
		series.first && series.last
			? `Stored minutes of ${chart}: ${etMinute(series.first)} to ${etMinute(series.last)}.`
			: `No minute of ${chart} is stored.`;
	return (
		<div role="status" data-slot="price-state" data-state="empty">
			<EmptyState
				kind="no-data"
				size="compact"
				framed
				title={`No candles for ${chart} · ${rangeText}`}
				description={`${span} Gaps are shown as gaps, never filled.`}
			/>
			{gapNote ? (
				<p className="m-0 mt-1 text-xs text-muted-foreground">
					<DataGapPill note={gapNote} />
				</p>
			) : null}
		</div>
	);
}
