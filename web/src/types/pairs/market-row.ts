import type { ChartId } from '@/config/charts';
import type { DayZone, TradingDay } from '@/lib/trading-day';

/**
 * Domain shape of one result-table row (`*_result` tables: pair history and crypto-test). Every
 * text value is kept verbatim from the wire; `null` means the column was empty. `time` is the
 * local wall clock of the table variant (New York for base tables; lib/timezone.ts). Trading day and
 * zone derive from its instant (market-quote variants only; see lib/timezone.ts).
 */
export type SignalClass = 'winner' | 'eggva' | 'ghost';

export interface MarketRow {
	readonly id: string;
	/** Wire text, e.g. "2026-11-26 09:55:00". */
	readonly time: string | null;
	readonly date: string | null;
	readonly clock: string | null;
	readonly tradingDay: TradingDay | null;
	readonly zone: DayZone | null;
	readonly crossnum: string | null;
	readonly mr: string | null;
	readonly mcId: string | null;
	readonly entryType: string | null;
	readonly exitType: string | null;
	readonly aqNum: number | null;
	readonly aqText: string | null;
	readonly aqGtaType: string | null;
	readonly action: string | null;
	readonly route: string | null;
	readonly tpPdlNum: string | null;
	readonly tpPdlTime: string | null;
	readonly signal: SignalClass;
}

export interface PairHistory {
	readonly chart: ChartId;
	readonly pair: string;
	readonly rows: readonly MarketRow[];
	readonly count: number;
	/** Upstream response timestamp (verbatim), when sent. */
	readonly fetchedAt: string | null;
}

export interface MarketRowFilter {
	readonly q: string;
	/** Inclusive trading-day bounds (ISO D); null = open. */
	readonly from: TradingDay | null;
	readonly to: TradingDay | null;
}
