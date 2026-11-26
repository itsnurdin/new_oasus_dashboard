'use client';

import { ScrollArea as ScrollAreaPrimitive } from '@base-ui/react/scroll-area';

import { cn } from '@/lib/utils';

const FADE =
	'pointer-events-none absolute z-10 opacity-0 transition-opacity duration-150 ease-out-strong motion-reduce:transition-none';

function ScrollArea({
	className,
	children,
	fadeClassName = 'from-card',
	...props
}: ScrollAreaPrimitive.Root.Props & { fadeClassName?: string }) {
	return (
		<ScrollAreaPrimitive.Root
			data-slot="scroll-area"
			className={cn('group/scroll relative min-h-0', className)}
			{...props}
		>
			<ScrollAreaPrimitive.Viewport
				data-slot="scroll-area-viewport"
				className="size-full overscroll-contain rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
			>
				{children}
			</ScrollAreaPrimitive.Viewport>
			<span
				aria-hidden
				className={cn(
					FADE,
					'inset-x-0 top-0 h-8 bg-linear-to-b to-transparent group-data-overflow-y-start/scroll:opacity-100',
					fadeClassName,
				)}
			/>
			<span
				aria-hidden
				className={cn(
					FADE,
					'inset-x-0 bottom-0 h-8 bg-linear-to-t to-transparent group-data-overflow-y-end/scroll:opacity-100',
					fadeClassName,
				)}
			/>
			<span
				aria-hidden
				className={cn(
					FADE,
					'inset-y-0 left-0 w-8 bg-linear-to-r to-transparent group-data-overflow-x-start/scroll:opacity-100',
					fadeClassName,
				)}
			/>
			<span
				aria-hidden
				className={cn(
					FADE,
					'inset-y-0 right-0 w-8 bg-linear-to-l to-transparent group-data-overflow-x-end/scroll:opacity-100',
					fadeClassName,
				)}
			/>
			<ScrollBar />
			<ScrollAreaPrimitive.Corner />
		</ScrollAreaPrimitive.Root>
	);
}

function ScrollBar({
	className,
	orientation = 'vertical',
	...props
}: ScrollAreaPrimitive.Scrollbar.Props) {
	return (
		<ScrollAreaPrimitive.Scrollbar
			data-slot="scroll-area-scrollbar"
			data-orientation={orientation}
			orientation={orientation}
			className={cn(
				'z-20 flex touch-none p-0.5 opacity-0 transition-opacity duration-150 select-none data-hovering:opacity-100 data-scrolling:opacity-100 data-horizontal:h-2 data-horizontal:flex-col data-vertical:h-full data-vertical:w-2 motion-reduce:transition-none',
				className,
			)}
			{...props}
		>
			<ScrollAreaPrimitive.Thumb
				data-slot="scroll-area-thumb"
				className="relative flex-1 rounded-full bg-muted-foreground/40 hover:bg-muted-foreground/60"
			/>
		</ScrollAreaPrimitive.Scrollbar>
	);
}

export { ScrollArea, ScrollBar };
