'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { XIcon } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type * as React from 'react';
import { IconTile } from '@/components/card/icon-tile';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { backdropMotion, dialogMotion, OVERLAY_BACKDROP, OVERLAY_BEZEL } from './overlay-motion';
import { OpenContext, useIsOpen, useOpenState } from './overlay-state';

function Dialog({
	open,
	defaultOpen,
	onOpenChange,
	children,
	...props
}: Omit<DialogPrimitive.Root.Props, 'children'> & { children?: React.ReactNode }) {
	const [current, setOpen] = useOpenState({ open, defaultOpen, onOpenChange });
	return (
		<DialogPrimitive.Root data-slot="dialog" open={current} onOpenChange={setOpen} {...props}>
			<OpenContext value={current}>{children}</OpenContext>
		</DialogPrimitive.Root>
	);
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
	return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
	return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogContent({
	className,
	children,
	showCloseButton = true,
	...props
}: DialogPrimitive.Popup.Props & {
	showCloseButton?: boolean;
}) {
	const open = useIsOpen();
	const reduceMotion = useReducedMotion();
	return (
		<AnimatePresence>
			{open ? (
				<DialogPrimitive.Portal keepMounted key="dialog" data-slot="dialog-portal">
					<DialogPrimitive.Backdrop
						data-slot="dialog-overlay"
						className={OVERLAY_BACKDROP}
						render={<motion.div {...backdropMotion} />}
					/>
					<DialogPrimitive.Popup
						data-slot="dialog-content"
						className={cn(
							OVERLAY_BEZEL,
							'fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto p-4 sm:max-w-sm',
							className,
						)}
						render={<motion.div {...dialogMotion(reduceMotion)} />}
						{...props}
					>
						{children}
						{showCloseButton && (
							<DialogPrimitive.Close
								data-slot="dialog-close"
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
							</DialogPrimitive.Close>
						)}
					</DialogPrimitive.Popup>
				</DialogPrimitive.Portal>
			) : null}
		</AnimatePresence>
	);
}

function DialogHeader({
	className,
	icon,
	children,
	...props
}: React.ComponentProps<'div'> & { icon?: React.ComponentType<{ className?: string }> }) {
	return (
		<div
			data-slot="dialog-header"
			className={cn(
				'-mx-4 -mt-4 flex min-h-14 items-center gap-3 border-b border-border px-4 py-3 pr-12',
				className,
			)}
			{...props}
		>
			{icon ? <IconTile icon={icon} /> : null}
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>
		</div>
	);
}

function DialogFooter({
	className,
	showCloseButton = false,
	children,
	...props
}: React.ComponentProps<'div'> & {
	showCloseButton?: boolean;
}) {
	return (
		<div
			data-slot="dialog-footer"
			className={cn(
				'-mx-4 -mb-4 flex flex-col-reverse gap-2 border-t border-border px-4 py-3 sm:flex-row sm:justify-end',
				className,
			)}
			{...props}
		>
			{children}
			{showCloseButton && (
				<DialogPrimitive.Close render={<Button variant="outline" />}>
					Close
				</DialogPrimitive.Close>
			)}
		</div>
	);
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
	return (
		<DialogPrimitive.Title
			data-slot="dialog-title"
			className={cn('text-sm leading-5 font-medium text-foreground', className)}
			{...props}
		/>
	);
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
	return (
		<DialogPrimitive.Description
			data-slot="dialog-description"
			className={cn(
				'text-xs leading-4 text-pretty text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground',
				className,
			)}
			{...props}
		/>
	);
}

export {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
};
