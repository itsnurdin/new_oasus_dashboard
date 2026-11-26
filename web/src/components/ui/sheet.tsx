'use client';

import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { XIcon } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type * as React from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
	backdropMotion,
	OVERLAY_BACKDROP,
	OVERLAY_BEZEL,
	type SheetSide,
	sheetMotion,
} from './overlay-motion';
import { OpenContext, useIsOpen, useOpenState } from './overlay-state';

const PLACEMENT: Record<SheetSide, string> = {
	top: 'inset-x-3 top-3 max-h-[calc(100%-1.5rem)] sm:inset-x-auto sm:left-1/2 sm:w-full sm:max-w-2xl sm:-translate-x-1/2',
	right: 'inset-y-3 right-3 w-[calc(100%-1.5rem)] sm:max-w-sm',
	bottom: 'inset-x-3 bottom-3 max-h-[calc(100%-1.5rem)] sm:inset-x-auto sm:left-1/2 sm:w-full sm:max-w-2xl sm:-translate-x-1/2',
	left: 'inset-y-3 left-3 w-[calc(100%-1.5rem)] sm:max-w-sm',
};

function Sheet({
	open,
	defaultOpen,
	onOpenChange,
	children,
	...props
}: Omit<SheetPrimitive.Root.Props, 'children'> & { children?: React.ReactNode }) {
	const [current, setOpen] = useOpenState({ open, defaultOpen, onOpenChange });
	return (
		<SheetPrimitive.Root data-slot="sheet" open={current} onOpenChange={setOpen} {...props}>
			<OpenContext value={current}>{children}</OpenContext>
		</SheetPrimitive.Root>
	);
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
	return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
	return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetContent({
	className,
	children,
	side = 'right',
	showCloseButton = true,
	overlayClassName,
	...props
}: SheetPrimitive.Popup.Props & {
	side?: SheetSide;
	showCloseButton?: boolean;
	overlayClassName?: string;
}) {
	const open = useIsOpen();
	const reduceMotion = useReducedMotion();
	return (
		<AnimatePresence>
			{open ? (
				<SheetPrimitive.Portal keepMounted key="sheet" data-slot="sheet-portal">
					<SheetPrimitive.Backdrop
						data-slot="sheet-overlay"
						className={cn(OVERLAY_BACKDROP, overlayClassName)}
						render={<motion.div {...backdropMotion} />}
					/>
					<SheetPrimitive.Popup
						data-slot="sheet-content"
						data-side={side}
						className={cn('fixed z-50', OVERLAY_BEZEL, PLACEMENT[side], className)}
						render={<motion.div {...sheetMotion(side, reduceMotion)} />}
						{...props}
					>
						{children}
						{showCloseButton && (
							<SheetPrimitive.Close
								data-slot="sheet-close"
								render={
									<Button
										variant="ghost"
										className="absolute top-3 right-3"
										size="icon-sm"
									/>
								}
							>
								<XIcon />
								<span className="sr-only">Close</span>
							</SheetPrimitive.Close>
						)}
					</SheetPrimitive.Popup>
				</SheetPrimitive.Portal>
			) : null}
		</AnimatePresence>
	);
}

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
	return (
		<div
			data-slot="sheet-header"
			className={cn(
				'flex min-h-14 flex-col justify-center gap-0.5 border-b border-border px-4 py-3 pr-12',
				className,
			)}
			{...props}
		/>
	);
}

function SheetFooter({ className, ...props }: React.ComponentProps<'div'>) {
	return (
		<div
			data-slot="sheet-footer"
			className={cn(
				'mt-auto flex flex-col gap-2 border-t border-border px-4 py-3',
				className,
			)}
			{...props}
		/>
	);
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
	return (
		<SheetPrimitive.Title
			data-slot="sheet-title"
			className={cn('text-sm leading-5 font-medium text-foreground', className)}
			{...props}
		/>
	);
}

function SheetDescription({ className, ...props }: SheetPrimitive.Description.Props) {
	return (
		<SheetPrimitive.Description
			data-slot="sheet-description"
			className={cn('text-xs leading-4 text-muted-foreground', className)}
			{...props}
		/>
	);
}

export {
	Sheet,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
};
