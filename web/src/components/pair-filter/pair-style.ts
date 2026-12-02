import type { ChartId } from '@/config/charts';

/** Pair identity colour classes (static strings so Tailwind sees them). Identity only, never pass/fail. */
export const PAIR_DOT_CLASS: Readonly<Record<ChartId, string>> = {
	peth: 'bg-pair-peth',
	pbtc: 'bg-pair-pbtc',
	fxeth: 'bg-pair-fxeth',
	fxbtc: 'bg-pair-fxbtc',
	aeth: 'bg-pair-aeth',
	abtc: 'bg-pair-abtc',
};

/** Row tint of a pair (identity only, never pass/fail). Static strings so Tailwind sees them. */
export const PAIR_TINT_CLASS: Readonly<Record<ChartId, string>> = {
	peth: 'bg-pair-peth/6',
	pbtc: 'bg-pair-pbtc/6',
	fxeth: 'bg-pair-fxeth/6',
	fxbtc: 'bg-pair-fxbtc/6',
	aeth: 'bg-pair-aeth/6',
	abtc: 'bg-pair-abtc/6',
};

/** Left stripe colour of a tinted row. */
export const PAIR_STRIPE_CLASS: Readonly<Record<ChartId, string>> = {
	peth: 'border-l-pair-peth',
	pbtc: 'border-l-pair-pbtc',
	fxeth: 'border-l-pair-fxeth',
	fxbtc: 'border-l-pair-fxbtc',
	aeth: 'border-l-pair-aeth',
	abtc: 'border-l-pair-abtc',
};

/** Border in the pair colour (Chart lane pills and counts). Identity only. */
export const PAIR_BORDER_CLASS: Readonly<Record<ChartId, string>> = {
	peth: 'border-pair-peth',
	pbtc: 'border-pair-pbtc',
	fxeth: 'border-pair-fxeth',
	fxbtc: 'border-pair-fxbtc',
	aeth: 'border-pair-aeth',
	abtc: 'border-pair-abtc',
};

/** Header band of a chart card (Set Story by-chart): the pair tint, no underline. Identity only. */
export const PAIR_HEAD_CLASS: Readonly<Record<ChartId, string>> = {
	peth: 'bg-pair-peth/15',
	pbtc: 'bg-pair-pbtc/15',
	fxeth: 'bg-pair-fxeth/15',
	fxbtc: 'bg-pair-fxbtc/15',
	aeth: 'bg-pair-aeth/15',
	abtc: 'bg-pair-abtc/15',
};
