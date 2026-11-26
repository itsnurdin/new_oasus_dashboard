'use client';

import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type * as React from 'react';
import { cn } from '@/lib/utils';
import { anchoredMotion, POPUP_SURFACE, type Side } from './overlay-motion';
import { OpenContext, useIsOpen, useOpenState } from './overlay-state';

function Popover({
	open,
	defaultOpen,
	onOpenChange,
	children,
	...props
}: Omit<PopoverPrimitive.Root.Props, 'children'> & { children?: React.ReactNode }) {
	const [current, setOpen] = useOpenState({ open, defaultOpen, onOpenChange });
	return (
		<PopoverPrimitive.Root data-slot="popover" open={current} onOpenChange={setOpen} {...props}>
			<OpenContext value={current}>{children}</OpenContext>
		</PopoverPrimitive.Root>
	);
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
	return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverContent({
	className,
	align = 'center',
	alignOffset = 0,
	side = 'bottom',
	sideOffset = 6,
	collisionPadding,
	...props
}: PopoverPrimitive.Popup.Props &
	Pick<
		PopoverPrimitive.Positioner.Props,
		'align' | 'alignOffset' | 'side' | 'sideOffset' | 'collisionPadding'
	>) {
	const open = useIsOpen();
	const reduceMotion = useReducedMotion();
	return (
		<AnimatePresence>
			{open ? (
				<PopoverPrimitive.Portal keepMounted key="popover">
					<PopoverPrimitive.Positioner
						align={align}
						alignOffset={alignOffset}
						side={side}
						sideOffset={sideOffset}
						collisionPadding={collisionPadding}
						className="isolate z-50"
					>
						<PopoverPrimitive.Popup
							data-slot="popover-content"
							className={cn(
								'z-50 flex w-72 origin-(--transform-origin) flex-col gap-3 p-3 text-sm',
								POPUP_SURFACE,
								className,
							)}
							render={<motion.div {...anchoredMotion(side as Side, reduceMotion)} />}
							{...props}
						/>
					</PopoverPrimitive.Positioner>
				</PopoverPrimitive.Portal>
			) : null}
		</AnimatePresence>
	);
}

function PopoverHeader({ className, ...props }: React.ComponentProps<'div'>) {
	return (
		<div
			data-slot="popover-header"
			className={cn('flex flex-col gap-0.5', className)}
			{...props}
		/>
	);
}

function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props) {
	return (
		<PopoverPrimitive.Title
			data-slot="popover-title"
			className={cn('text-sm leading-5 font-medium text-foreground', className)}
			{...props}
		/>
	);
}

function PopoverDescription({ className, ...props }: PopoverPrimitive.Description.Props) {
	return (
		<PopoverPrimitive.Description
			data-slot="popover-description"
			className={cn('text-xs leading-4 text-muted-foreground', className)}
			{...props}
		/>
	);
}

export { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger };
