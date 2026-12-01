import type { CandleTimeframe } from '@/schemas/pairs';

/** Short name of a candle size: the controls and the tooltip heading ("4h bar"). */
export const TF_LABEL: Readonly<Record<CandleTimeframe, string>> = {
	1: '1m',
	5: '5m',
	15: '15m',
	60: '1h',
	240: '4h',
};
