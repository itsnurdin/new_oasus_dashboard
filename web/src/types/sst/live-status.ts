import type { TradingDay } from '@/lib/trading-day';

/**
 * Domain shape of the live Set Story status (P3, D-43, D54), mapped from `GET /api/v2/sst/live-status`. Instants are
 * ISO-8601 ET with offset as served (D28); tokens are verbatim. `days` is always empty while serving is off.
 */
export interface SstLiveChart {
	readonly chart: string;
	readonly pair: string;
	/** As stored: ok, stale, down, held_sr_edge, held_b_error, unknown, or any other token (shown verbatim). */
	readonly state: string;
	readonly reason: string | null;
	readonly lastBarEt: string | null;
	/** D-44: SR levels added below / above the chart's set by its edge pattern; null when not reported. */
	readonly srAddedBelow: number | null;
	readonly srAddedAbove: number | null;
}

export interface SstLiveCoverage {
	readonly chart: string;
	/** As stored: ok, absent, held_sr_edge, held_b_error, incomplete or unknown. */
	readonly state: string;
}

export interface SstLiveDay {
	readonly tradingDay: TradingDay;
	/** The zone the day belongs to, for its name ("22-23 Dec" or "23 Dec"); undefined = Zone 1. */
	readonly zone?: string | undefined;
	readonly runStatus: 'loading' | 'complete';
	readonly isFinal: boolean;
	readonly rowsServed: number;
	readonly rowsProvisional: number;
	readonly rowsWithdrawn: number;
	readonly lastCycleAtEt: string | null;
	readonly lastClosedMinuteEt: string | null;
	/** null while the day is open; false = finalized at the deadline as incomplete. */
	readonly coverageComplete: boolean | null;
	readonly coverage: readonly SstLiveCoverage[];
	readonly dataAgeSeconds: number | null;
	readonly outcome: string | null;
	readonly charts: readonly SstLiveChart[];
	/** Cycle-level worker texts (`ALERT <scope>: ...`), verbatim; the same list on every listed day. */
	readonly alerts: readonly string[];
}

export interface SstLiveStatus {
	readonly servingEnabled: boolean;
	readonly days: readonly SstLiveDay[];
	readonly asOfEt: string;
}

/** Which live status merges its days into the day list: `sst` (Set Story, D54), `pipeline` (Single Story, D-48), none. */
export type LiveSource = 'sst' | 'pipeline' | false;
