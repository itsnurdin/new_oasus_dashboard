import type { UTCTimestamp } from 'lightweight-charts';
import type { ChartId } from '@/config/charts';
import type { TradingDay } from '@/lib/trading-day';
import type { CandleTimeframe } from '@/schemas/pairs';

/** One OHLC bar of a chart. `clock` is the bucket open on the ET clock as served (D19). */
export interface PairCandle {
	readonly clock: string;
	/** `clock` as chart time (ET clock digits read as seconds, `lib/chart-view/time-axis`). */
	readonly time: UTCTimestamp;
	readonly open: number;
	readonly high: number;
	readonly low: number;
	readonly close: number;
	/** Summed volume of the bucket; null when the source has none. */
	readonly volume: number | null;
	/** MT5 spread in broker points of the bucket's last stored minute (D29); null for Polygon or when absent. */
	readonly spread: number | null;
}

/** Candles of one chart over a trading-day window; every served bar is kept, gaps stay gaps. */
export interface PairCandles {
	readonly chart: ChartId;
	readonly tf: CandleTimeframe;
	readonly from: string;
	readonly to: string;
	readonly total: number;
	/** ET clock of the earliest / latest stored minute of the chart, whatever the window; null when none. */
	readonly first: string | null;
	readonly last: string | null;
	readonly candles: readonly PairCandle[];
	/** Zone of the window; present only for a non-default zone (the response meta carries it only then). */
	readonly zone?: string;
}

/** Request of the candles route: trading days `from..to` (window `[from-1 17:00 ET, to 17:00 ET)` for Zone 1, `[from-1 23:00 ET, to 17:00 ET)` for Zone 2). */
export interface PairCandlesParams {
	readonly chart: ChartId;
	readonly from: TradingDay;
	readonly to: TradingDay;
	readonly tf: CandleTimeframe;
	/** Dataset zone (verbatim). Sent and keyed ONLY when it is not the default Zone 1. */
	readonly zone?: string;
}
