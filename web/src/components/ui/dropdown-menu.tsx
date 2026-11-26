'use client';

import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { CheckIcon, ChevronRightIcon } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type * as React from 'react';
import { cn } from '@/lib/utils';
import { anchoredMotion, POPUP_SURFACE, type Side } from './overlay-motion';
import { OpenContext, useIsOpen, useOpenState } from './overlay-state';

const ITEM =
	"group/dropdown-menu-item relative flex min-h-8 py-1 cursor-default items-center gap-2 rounded-control px-2 text-sm text-foreground outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-raised data-inset:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground";

const INDICATOR =
	'pointer-events-none absolute left-2 flex size-4 items-center justify-center [&_svg]:text-foreground';

function DropdownMenu({
	open,
	defaultOpen,
	onOpenChange,
	children,
	...props
}: Omit<MenuPrimitive.Root.Props, 'children'> & { children?: React.ReactNode }) {
	const [current, setOpen] = useOpenState({ open, defaultOpen, onOpenChange });
	return (
		<MenuPrimitive.Root
			data-slot="dropdown-menu"
			open={current}
			onOpenChange={setOpen}
			{...props}
		>
			<OpenContext value={current}>{children}</OpenContext>
		</MenuPrimitive.Root>
	);
}

function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
	return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({
	align = 'start',
	alignOffset = 0,
	side = 'bottom',
	sideOffset = 6,
	className,
	...props
}: MenuPrimitive.Popup.Props &
	Pick<MenuPrimitive.Positioner.Props, 'align' | 'alignOffset' | 'side' | 'sideOffset'>) {
	const open = useIsOpen();
	const reduceMotion = useReducedMotion();
	return (
		<AnimatePresence>
			{open ? (
				<MenuPrimitive.Portal keepMounted key="menu">
					<MenuPrimitive.Positioner
						className="isolate z-50 outline-none"
						align={align}
						alignOffset={alignOffset}
						side={side}
						sideOffset={sideOffset}
					>
						<MenuPrimitive.Popup
							data-slot="dropdown-menu-content"
							className={cn(
								'max-h-(--available-height) min-w-[max(12rem,var(--anchor-width))] origin-(--transform-origin) overflow-x-hidden overflow-y-auto p-1',
								POPUP_SURFACE,
								className,
							)}
							render={<motion.div {...anchoredMotion(side as Side, reduceMotion)} />}
							{...props}
						/>
					</MenuPrimitive.Positioner>
				</MenuPrimitive.Portal>
			) : null}
		</AnimatePresence>
	);
}

function DropdownMenuGroup({ ...props }: MenuPrimitive.Group.Props) {
	return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />;
}

function DropdownMenuLabel({
	className,
	inset,
	...props
}: MenuPrimitive.GroupLabel.Props & {
	inset?: boolean;
}) {
	return (
		<MenuPrimitive.GroupLabel
			data-slot="dropdown-menu-label"
			data-inset={inset}
			className={cn(
				'flex h-7 items-center px-2 text-xs text-muted-foreground data-inset:pl-8',
				className,
			)}
			{...props}
		/>
	);
}

function DropdownMenuItem({
	className,
	inset,
	variant = 'default',
	...props
}: MenuPrimitive.Item.Props & {
	inset?: boolean;
	variant?: 'default' | 'destructive';
}) {
	return (
		<MenuPrimitive.Item
			data-slot="dropdown-menu-item"
			data-inset={inset}
			data-variant={variant}
			className={cn(
				ITEM,
				'data-[variant=destructive]:text-destructive data-[variant=destructive]:data-highlighted:bg-destructive/10 data-[variant=destructive]:*:[svg]:text-destructive',
				className,
			)}
			{...props}
		/>
	);
}

function DropdownMenuSub({
	open,
	defaultOpen,
	onOpenChange,
	children,
	...props
}: Omit<MenuPrimitive.SubmenuRoot.Props, 'children'> & { children?: React.ReactNode }) {
	const [current, setOpen] = useOpenState({ open, defaultOpen, onOpenChange });
	return (
		<MenuPrimitive.SubmenuRoot
			data-slot="dropdown-menu-sub"
			open={current}
			onOpenChange={setOpen}
			{...props}
		>
			<OpenContext value={current}>{children}</OpenContext>
		</MenuPrimitive.SubmenuRoot>
	);
}

function DropdownMenuSubTrigger({
	className,
	inset,
	children,
	...props
}: MenuPrimitive.SubmenuTrigger.Props & {
	inset?: boolean;
}) {
	return (
		<MenuPrimitive.SubmenuTrigger
			data-slot="dropdown-menu-sub-trigger"
			data-inset={inset}
			className={cn(ITEM, 'data-popup-open:bg-raised', className)}
			{...props}
		>
			{children}
			<ChevronRightIcon className="ml-auto" />
		</MenuPrimitive.SubmenuTrigger>
	);
}

function DropdownMenuSubContent({
	align = 'start',
	alignOffset = -5,
	side = 'right',
	sideOffset = 4,
	className,
	...props
}: React.ComponentProps<typeof DropdownMenuContent>) {
	return (
		<DropdownMenuContent
			data-slot="dropdown-menu-sub-content"
			className={cn('min-w-40', className)}
			align={align}
			alignOffset={alignOffset}
			side={side}
			sideOffset={sideOffset}
			{...props}
		/>
	);
}

function DropdownMenuCheckboxItem({
	className,
	children,
	checked,
	inset,
	...props
}: MenuPrimitive.CheckboxItem.Props & {
	inset?: boolean;
}) {
	return (
		<MenuPrimitive.CheckboxItem
			data-slot="dropdown-menu-checkbox-item"
			data-inset={inset}
			className={cn(ITEM, 'pl-8', className)}
			checked={checked}
			{...props}
		>
			<span className={INDICATOR} data-slot="dropdown-menu-checkbox-item-indicator">
				<MenuPrimitive.CheckboxItemIndicator>
					<CheckIcon />
				</MenuPrimitive.CheckboxItemIndicator>
			</span>
			{children}
		</MenuPrimitive.CheckboxItem>
	);
}

function DropdownMenuRadioGroup({ ...props }: MenuPrimitive.RadioGroup.Props) {
	return <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
}

function DropdownMenuRadioItem({
	className,
	children,
	inset,
	...props
}: MenuPrimitive.RadioItem.Props & {
	inset?: boolean;
}) {
	return (
		<MenuPrimitive.RadioItem
			data-slot="dropdown-menu-radio-item"
			data-inset={inset}
			className={cn(ITEM, 'pl-8', className)}
			{...props}
		>
			<span className={INDICATOR} data-slot="dropdown-menu-radio-item-indicator">
				<MenuPrimitive.RadioItemIndicator>
					<CheckIcon />
				</MenuPrimitive.RadioItemIndicator>
			</span>
			{children}
		</MenuPrimitive.RadioItem>
	);
}

function DropdownMenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
	return (
		<MenuPrimitive.Separator
			data-slot="dropdown-menu-separator"
			className={cn('-mx-1 my-1 h-px bg-border', className)}
			{...props}
		/>
	);
}

function DropdownMenuShortcut({ className, ...props }: React.ComponentProps<'span'>) {
	return (
		<span
			data-slot="dropdown-menu-shortcut"
			className={cn('ml-auto pl-4 font-mono text-xs text-muted-foreground', className)}
			{...props}
		/>
	);
}

export {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuShortcut,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
};
