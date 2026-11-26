import type React from 'react';
import { IconTile, type TileTone } from '@/components/card/icon-tile';
import { cn } from '@/lib/utils';

/**
 * Standard content card (reference BaseCard API, ciora surface: `rounded-2xl border-border/80
 * bg-card shadow-2xs`, `hover:border-primary/50` when interactive).
 */
interface BaseCardProps {
	title?: React.ReactNode;
	description?: React.ReactNode;
	icon?: React.ComponentType<{ className?: string }>;
	iconTone?: TileTone;
	headerRight?: React.ReactNode;
	footer?: React.ReactNode;
	interactive?: boolean;
	className?: string;
	headerClassName?: string;
	contentClassName?: string;
	footerClassName?: string;
	children: React.ReactNode;
}

export function BaseCard({
	title,
	description,
	icon,
	iconTone,
	headerRight,
	footer,
	interactive = false,
	className,
	headerClassName,
	contentClassName,
	footerClassName,
	children,
}: BaseCardProps) {
	return (
		<section
			data-slot="base-card"
			className={cn(
				'flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card text-card-foreground shadow-2xs',
				interactive &&
					'transition-[border-color,transform] hover:-translate-y-0.5 hover:border-primary/50',
				className,
			)}
		>
			{title ? (
				<header
					data-slot="base-card-header"
					className={cn('flex min-h-14 items-center gap-3 px-4 py-3', headerClassName)}
				>
					{icon ? <IconTile icon={icon} tone={iconTone} /> : null}
					<div className="flex min-w-0 flex-1 flex-col">
						<h2 className="truncate text-sm leading-5 font-semibold text-foreground">
							{title}
						</h2>
						{description ? (
							<p className="truncate text-xs leading-4 text-muted-foreground">
								{description}
							</p>
						) : null}
					</div>
					{headerRight ? (
						<div
							data-slot="base-card-action"
							className="flex shrink-0 items-center gap-2"
						>
							{headerRight}
						</div>
					) : null}
				</header>
			) : null}
			<div
				className={cn(
					'min-w-0 flex-1',
					title && 'border-t border-border/60',
					contentClassName,
				)}
			>
				{children}
			</div>
			{footer ? (
				<footer className={cn('border-t border-border/60', footerClassName)}>
					{footer}
				</footer>
			) : null}
		</section>
	);
}
