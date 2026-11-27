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
	peth: 'bg-pair-peth/10',
	pbtc: 'bg-pair-pbtc/10',
	fxeth: 'bg-pair-fxeth/10',
	fxbtc: 'bg-pair-fxbtc/10',
	aeth: 'bg-pair-aeth/10',
	abtc: 'bg-pair-abtc/10',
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
