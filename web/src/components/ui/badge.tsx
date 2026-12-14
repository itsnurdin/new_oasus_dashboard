'use client';

import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

/** Tone classes of the pill, shared with the TokenPill status tones (D57) so one tint per tone exists. */
const BADGE_TONE_CLASS = {
	default: 'bg-primary/15 text-foreground ring-1 ring-primary/40 ring-inset',
	secondary: 'bg-muted text-muted-foreground',
	success: 'bg-success/15 text-success',
	warning: 'bg-warning/15 text-warning',
	destructive: 'bg-destructive/15 text-destructive',
	info: 'bg-info/15 text-info',
	violet: 'bg-violet/15 text-violet',
	/* #shadowVoid: secondary surface, full-contrast ink, hairline ring (distinct from the hatched None and the dashed legacy outline) */
	neutral: 'bg-secondary text-secondary-foreground ring-1 ring-foreground/40 ring-inset',
	muted: 'bg-muted text-muted-foreground',
	outline: 'border-border text-foreground',
	ghost: 'hover:bg-raised hover:text-foreground',
} as const;

/**
 * ciora status pill: `rounded-full px-2 py-0.5 text-[10px] font-semibold`, tinted `bg-<tone>/15
 * text-<tone>`. Text is never re-cased: status tokens such as `#dePrio` render verbatim.
 */
const badgeVariants = cva(
	'group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 text-[10px] font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:pointer-events-none [&>svg]:size-3!',
	{
		variants: {
			variant: BADGE_TONE_CLASS,
		},
		defaultVariants: {
			variant: 'default',
		},
	},
);

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

type BadgeProps = useRender.ComponentProps<'span'> & VariantProps<typeof badgeVariants>;

function Badge({ className, variant = 'default', render, ...props }: BadgeProps) {
	return useRender({
		defaultTagName: 'span',
		props: mergeProps<'span'>(
			{
				className: cn(badgeVariants({ variant }), className),
			},
			props,
		),
		render,
		state: {
			slot: 'badge',
			variant,
		},
	});
}

export type { BadgeProps, BadgeVariant };
export { BADGE_TONE_CLASS, Badge, badgeVariants };
