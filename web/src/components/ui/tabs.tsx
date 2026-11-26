'use client';

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion, useReducedMotion } from 'motion/react';
import { createContext, useContext, useId } from 'react';

import { DURATION, EASE_OUT, SPRING_CRISP } from '@/lib/motion';
import { cn } from '@/lib/utils';

type TabsVariant = 'pill' | 'line';

const TabsContext = createContext<{ id: string; variant: TabsVariant } | null>(null);
const IdContext = createContext('');

function useTabsContext() {
	const context = useContext(TabsContext);
	if (!context) throw new Error('TabsTrigger must be rendered inside TabsList');
	return context;
}

const tabsListVariants = cva('group/tabs-list relative flex items-center text-muted-foreground', {
	variants: {
		variant: {
			pill: 'h-9 w-fit gap-0.5 rounded-xl border border-border/20 bg-muted/40 p-1',
			line: 'w-full gap-2 border-b border-border',
		},
	},
	defaultVariants: {
		variant: 'pill',
	},
});

const tabsTriggerVariants = cva(
	"relative inline-flex shrink-0 items-center gap-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-active:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				pill: 'h-7 min-w-14 justify-center rounded-lg px-3 text-xs',
				line: 'h-9 rounded-sm px-1.5 focus-visible:ring-inset',
			},
		},
		defaultVariants: {
			variant: 'pill',
		},
	},
);

const indicatorVariants = cva('absolute', {
	variants: {
		variant: {
			pill: 'inset-0 rounded-lg bg-background shadow-sm',
			line: '-bottom-px left-0 h-0.5 w-full rounded-full bg-primary',
		},
	},
});

function Tabs({ className, ...props }: TabsPrimitive.Root.Props) {
	const id = useId();
	return (
		<IdContext.Provider value={id}>
			<TabsPrimitive.Root
				data-slot="tabs"
				className={cn('flex min-w-0 flex-col gap-4', className)}
				{...props}
			/>
		</IdContext.Provider>
	);
}

function TabsList({
	className,
	variant = 'pill',
	...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
	const resolved = variant ?? 'pill';
	const id = useContext(IdContext);
	return (
		<TabsContext.Provider value={{ id, variant: resolved }}>
			<TabsPrimitive.List
				data-slot="tabs-list"
				data-variant={resolved}
				activateOnFocus
				className={cn(tabsListVariants({ variant: resolved }), className)}
				{...props}
			/>
		</TabsContext.Provider>
	);
}

function TabsTrigger({
	className,
	children,
	count,
	...props
}: TabsPrimitive.Tab.Props & { count?: number }) {
	const { id, variant } = useTabsContext();
	const reduceMotion = useReducedMotion();
	return (
		<TabsPrimitive.Tab
			data-slot="tabs-trigger"
			className={cn(tabsTriggerVariants({ variant }), className)}
			{...props}
			render={(renderProps, state) => (
				<button {...renderProps}>
					{state.active ? (
						<motion.span
							layoutId={`${id}-indicator`}
							aria-hidden="true"
							transition={reduceMotion ? { duration: 0 } : SPRING_CRISP}
							className={indicatorVariants({ variant })}
						/>
					) : null}
					<span className="relative inline-flex items-center gap-1.5">{children}</span>
					{count === undefined ? null : (
						<span
							className={cn(
								'relative inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-border px-1.5 font-mono text-[10px] tabular-nums',
								state.active
									? 'bg-raised text-foreground'
									: 'bg-muted text-muted-foreground',
							)}
						>
							{count.toLocaleString('en-US')}
						</span>
					)}
				</button>
			)}
		/>
	);
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
	const reduceMotion = useReducedMotion();
	return (
		<TabsPrimitive.Panel
			data-slot="tabs-content"
			className={cn('flex-1 text-sm outline-none', className)}
			render={
				<motion.div
					initial={{ opacity: 0 }}
					animate={{
						opacity: 1,
						transition: { duration: reduceMotion ? 0 : DURATION.ui, ease: EASE_OUT },
					}}
				/>
			}
			{...props}
		/>
	);
}

export { Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants };
