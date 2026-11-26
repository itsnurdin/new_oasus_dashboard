import type React from 'react';
import { cn } from '@/lib/utils';

/** Page title block: display-weight title, one-line description, right-aligned actions. */
interface PageHeaderProps {
	title: string;
	description?: React.ReactNode;
	actions?: React.ReactNode;
	className?: string;
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
	return (
		<div className={cn('flex flex-wrap items-end justify-between gap-3', className)}>
			<div className="flex min-w-0 flex-col gap-1">
				<h1 className="text-title text-foreground">{title}</h1>
				{description ? (
					<p className="text-xs text-muted-foreground">{description}</p>
				) : null}
			</div>
			{actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
		</div>
	);
}

/** Standard page shell: 16px gutter on phones, wider from sm up. */
export function PageShell({
	children,
	className,
}: {
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn(
				'mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 p-4 sm:p-6',
				className,
			)}
		>
			{children}
		</div>
	);
}
