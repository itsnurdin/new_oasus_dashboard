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
