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

/** Header band of a chart's own table (Set Story by-chart): pair tint plus a solid underline. Identity only. */
export const PAIR_HEAD_CLASS: Readonly<Record<ChartId, string>> = {
	peth: 'bg-pair-peth/15 [&_tr]:border-b-2 [&_tr]:border-pair-peth',
	pbtc: 'bg-pair-pbtc/15 [&_tr]:border-b-2 [&_tr]:border-pair-pbtc',
	fxeth: 'bg-pair-fxeth/15 [&_tr]:border-b-2 [&_tr]:border-pair-fxeth',
	fxbtc: 'bg-pair-fxbtc/15 [&_tr]:border-b-2 [&_tr]:border-pair-fxbtc',
	aeth: 'bg-pair-aeth/15 [&_tr]:border-b-2 [&_tr]:border-pair-aeth',
	abtc: 'bg-pair-abtc/15 [&_tr]:border-b-2 [&_tr]:border-pair-abtc',
};

/** Same underline on the darker recap head (Single Story): the surface stays the recap tone. */
export const PAIR_RECAP_HEAD_CLASS: Readonly<Record<ChartId, string>> = {
	peth: 'bg-recap-head [&_tr]:border-b-2 [&_tr]:border-pair-peth',
	pbtc: 'bg-recap-head [&_tr]:border-b-2 [&_tr]:border-pair-pbtc',
	fxeth: 'bg-recap-head [&_tr]:border-b-2 [&_tr]:border-pair-fxeth',
	fxbtc: 'bg-recap-head [&_tr]:border-b-2 [&_tr]:border-pair-fxbtc',
	aeth: 'bg-recap-head [&_tr]:border-b-2 [&_tr]:border-pair-aeth',
	abtc: 'bg-recap-head [&_tr]:border-b-2 [&_tr]:border-pair-abtc',
};
