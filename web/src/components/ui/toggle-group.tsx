'use client';

import { Toggle as TogglePrimitive } from '@base-ui/react/toggle';
import { ToggleGroup as ToggleGroupPrimitive } from '@base-ui/react/toggle-group';

import { cn } from '@/lib/utils';

/**
 * ciora pill segmented control (`rounded-full h-8 px-3.5 text-xs`, active = primary fill).
 * Not in the reference kit (it has no toggle-group); built on the same @base-ui primitives.
 */
function ToggleGroup({ className, ...props }: ToggleGroupPrimitive.Props) {
	return (
		<ToggleGroupPrimitive
			data-slot="toggle-group"
			className={cn(
				'inline-flex w-fit items-center gap-1 rounded-full border border-border/20 bg-muted/40 p-1',
				className,
			)}
			{...props}
		/>
	);
}

function ToggleGroupItem({ className, ...props }: TogglePrimitive.Props) {
	return (
		<TogglePrimitive
			data-slot="toggle-group-item"
			className={cn(
				"inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 data-pressed:bg-primary data-pressed:text-primary-foreground [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5",
				className,
			)}
			{...props}
		/>
	);
}

export { ToggleGroup, ToggleGroupItem };
