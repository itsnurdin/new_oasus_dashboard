'use client';

import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { AnimatePresence, type HTMLMotionProps, motion, useReducedMotion } from 'motion/react';
import type * as React from 'react';
import { createContext, use, useEffect, useId, useRef, useState } from 'react';
import { EASE_OUT } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { TOOLTIP_DURATION } from './overlay-motion';
import { useOpenState } from './overlay-state';

const OPEN_DELAY = 500;
const GROUP_TIMEOUT = 400;

type PopupRef = React.RefObject<HTMLElement | null>;

class TooltipGroup {
	private open = new Set<string>();
	private lastClose = 0;
	private popups = new Map<string, PopupRef>();

	register(id: string, popup: PopupRef) {
		this.popups.set(id, popup);
		return () => {
			this.popups.delete(id);
		};
	}

	track(id: string, next: boolean) {
		if (!next) {
			this.open.delete(id);
			this.lastClose = performance.now();
			return false;
		}
		const instant = this.open.size > 0 || performance.now() - this.lastClose < GROUP_TIMEOUT;
		for (const [other, ref] of this.popups) {
			if (other === id) ref.current?.style.removeProperty('visibility');
			else if (instant && ref.current) ref.current.style.visibility = 'hidden';
		}
		this.open.add(id);
		return instant;
	}
}

type TooltipState = {
	open: boolean;
	instant: boolean;
	popup: PopupRef;
};

const GroupContext = createContext<TooltipGroup | null>(null);
const TooltipStateContext = createContext<TooltipState | null>(null);

function TooltipProvider({
	delay = OPEN_DELAY,
	closeDelay = 0,
	timeout = GROUP_TIMEOUT,
	children,
	...props
}: TooltipPrimitive.Provider.Props) {
	const [group] = useState(() => new TooltipGroup());
	return (
		<TooltipPrimitive.Provider
			data-slot="tooltip-provider"
			delay={delay}
			closeDelay={closeDelay}
			timeout={timeout}
			{...props}
		>
			<GroupContext value={group}>{children}</GroupContext>
		</TooltipPrimitive.Provider>
	);
}

function useGroupMember(id: string, popup: PopupRef) {
	const group = use(GroupContext);
	useEffect(() => group?.register(id, popup), [group, id, popup]);

	return (next: boolean) => group?.track(id, next) ?? false;
}

function mergeRefs<T>(...refs: (React.Ref<T> | undefined)[]) {
	return (node: T | null) => {
		for (const ref of refs) {
			if (typeof ref === 'function') ref(node);
			else if (ref) ref.current = node;
		}
	};
}

function Tooltip({
	open,
	defaultOpen,
	onOpenChange,
	children,
	...props
}: Omit<TooltipPrimitive.Root.Props, 'children'> & { children?: React.ReactNode }) {
	const id = useId();
	const popup = useRef<HTMLElement | null>(null);
	const track = useGroupMember(id, popup);
	const [instant, setInstant] = useState(false);
	const [current, setOpen] = useOpenState({ open, defaultOpen, onOpenChange });

	const handleOpenChange: typeof setOpen = (next, details) => {
		const opensInstantly = track(next);
		if (next) setInstant(opensInstantly);
		setOpen(next, details);
	};

	return (
		<TooltipPrimitive.Root
			data-slot="tooltip"
			open={current}
			onOpenChange={handleOpenChange}
			{...props}
		>
			<TooltipStateContext value={{ open: current, instant, popup }}>
				{children}
			</TooltipStateContext>
		</TooltipPrimitive.Root>
	);
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
	return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function TooltipContent({
	className,
	side = 'top',
	sideOffset = 6,
	align = 'center',
	alignOffset = 0,
	children,
	...props
}: TooltipPrimitive.Popup.Props &
	Pick<TooltipPrimitive.Positioner.Props, 'align' | 'alignOffset' | 'side' | 'sideOffset'>) {
	const tooltip = use(TooltipStateContext);
	const reduceMotion = useReducedMotion();
	const fade = { duration: TOOLTIP_DURATION, ease: EASE_OUT };
	const hidden = reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 };

	return (
		<AnimatePresence>
			{tooltip?.open ? (
				<TooltipPrimitive.Portal keepMounted key="tooltip">
					<TooltipPrimitive.Positioner
						align={align}
						alignOffset={alignOffset}
						side={side}
						sideOffset={sideOffset}
						className="isolate z-50"
					>
						<TooltipPrimitive.Popup
							data-slot="tooltip-content"
							className={cn(
								'z-50 inline-flex w-fit max-w-xs origin-(--transform-origin) items-center gap-2 rounded-control bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-lg ring-1 ring-border has-data-[slot=kbd]:pr-1.5',
								className,
							)}
							render={(renderProps, state) => (
								<motion.div
									{...(renderProps as HTMLMotionProps<'div'>)}
									ref={mergeRefs(renderProps.ref, tooltip.popup)}
									initial={
										tooltip.instant || state.instant === 'delay'
											? false
											: hidden
									}
									animate={{ opacity: 1, scale: 1, transition: fade }}
									exit={{ ...hidden, transition: fade }}
								/>
							)}
							{...props}
						>
							{children}
						</TooltipPrimitive.Popup>
					</TooltipPrimitive.Positioner>
				</TooltipPrimitive.Portal>
			) : null}
		</AnimatePresence>
	);
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
