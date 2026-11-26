import type { TargetAndTransition, Transition } from 'motion/react';
import { EASE_OUT } from '@/lib/motion';

export const POPUP_IN = 0.16;
export const POPUP_OUT = 0.12;
export const TOOLTIP_DURATION = 0.125;
export const DIALOG_IN = 0.2;
export const DIALOG_OUT = 0.15;
export const BACKDROP_DURATION = 0.18;

export type Side = 'top' | 'bottom' | 'left' | 'right' | 'inline-start' | 'inline-end';

function offsetFor(side: Side, distance: number) {
	if (side === 'top') return { y: distance };
	if (side === 'bottom') return { y: -distance };
	if (side === 'left' || side === 'inline-start') return { x: distance };
	return { x: -distance };
}

const transition = (duration: number): Transition => ({ duration, ease: EASE_OUT });

export function anchoredMotion(side: Side, reduceMotion: boolean | null) {
	const hidden: TargetAndTransition = reduceMotion
		? { opacity: 0 }
		: { opacity: 0, scale: 0.96, ...offsetFor(side, 4) };
	return {
		initial: hidden,
		animate: { opacity: 1, scale: 1, x: 0, y: 0, transition: transition(POPUP_IN) },
		exit: { ...hidden, transition: transition(POPUP_OUT) },
	};
}

export function dialogMotion(reduceMotion: boolean | null) {
	const hidden: TargetAndTransition = reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 };
	return {
		initial: hidden,
		animate: { opacity: 1, scale: 1, transition: transition(DIALOG_IN) },
		exit: { ...hidden, transition: transition(DIALOG_OUT) },
	};
}

export type SheetSide = 'top' | 'right' | 'bottom' | 'left';

const SHEET_IN = 0.24;
const SHEET_OUT = 0.18;
const SHEET_OFFSCREEN = 'calc(100% + 1rem)';

function sheetOffset(side: SheetSide) {
	if (side === 'top') return { y: `-${SHEET_OFFSCREEN}` };
	if (side === 'bottom') return { y: SHEET_OFFSCREEN };
	if (side === 'left') return { x: `-${SHEET_OFFSCREEN}` };
	return { x: SHEET_OFFSCREEN };
}

export function sheetMotion(side: SheetSide, reduceMotion: boolean | null) {
	if (reduceMotion) {
		return {
			initial: { opacity: 0 },
			animate: { opacity: 1, transition: transition(SHEET_IN) },
			exit: { opacity: 0, transition: transition(SHEET_OUT) },
		};
	}
	const hidden = sheetOffset(side);
	return {
		initial: hidden,
		animate: { x: 0, y: 0, transition: transition(SHEET_IN) },
		exit: { ...hidden, transition: transition(SHEET_OUT) },
	};
}

export const backdropMotion = {
	initial: { opacity: 0 },
	animate: { opacity: 1, transition: transition(BACKDROP_DURATION) },
	exit: { opacity: 0, transition: transition(DIALOG_OUT) },
};

export const POPUP_SURFACE =
	'rounded-panel bg-popover text-popover-foreground shadow-lg ring-1 ring-border outline-none';

export const OVERLAY_BACKDROP =
	'fixed inset-0 z-50 bg-background/60 supports-backdrop-filter:backdrop-blur-xs data-closed:pointer-events-none';

export const OVERLAY_BEZEL =
	'flex flex-col overflow-hidden rounded-frame bg-popover text-sm text-popover-foreground shadow-lg ring-3 ring-frame outline-none data-closed:pointer-events-none';

export const POPUP_TRANSITION =
	'transition-[opacity,scale,translate] duration-150 ease-out-strong data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-120 motion-safe:data-starting-style:scale-96 motion-safe:data-ending-style:scale-96 motion-safe:data-[side=bottom]:data-starting-style:-translate-y-1 motion-safe:data-[side=bottom]:data-ending-style:-translate-y-1 motion-safe:data-[side=top]:data-starting-style:translate-y-1 motion-safe:data-[side=top]:data-ending-style:translate-y-1 motion-safe:data-[side=left]:data-starting-style:translate-x-1 motion-safe:data-[side=left]:data-ending-style:translate-x-1 motion-safe:data-[side=inline-start]:data-starting-style:translate-x-1 motion-safe:data-[side=inline-start]:data-ending-style:translate-x-1 motion-safe:data-[side=right]:data-starting-style:-translate-x-1 motion-safe:data-[side=right]:data-ending-style:-translate-x-1 motion-safe:data-[side=inline-end]:data-starting-style:-translate-x-1 motion-safe:data-[side=inline-end]:data-ending-style:-translate-x-1';
