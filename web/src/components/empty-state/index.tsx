import { CalendarXIcon, FileQuestionIcon, InboxIcon, SearchXIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * The one empty state of the app (reference rule: never use bare Empty primitives).
 * `kind` picks the icon; the text always says what is empty and for which context
 * (e.g. "No data for peth · 7-8 Sep").
 */
export type EmptyStateKind = 'empty' | 'no-data' | 'search' | 'not-found';

const ICONS = {
	empty: InboxIcon,
	'no-data': CalendarXIcon,
	search: SearchXIcon,
	'not-found': FileQuestionIcon,
} as const;

const SIZE = {
	default: 'min-h-72 py-10',
	compact: 'min-h-40 py-6',
} as const;

interface EmptyStateProps {
	kind?: EmptyStateKind;
	title: string;
	description?: ReactNode;
	action?: ReactNode;
	size?: keyof typeof SIZE;
	framed?: boolean;
	className?: string;
}

export function EmptyState({
	kind = 'empty',
	title,
	description,
	action,
	size = 'default',
	framed = false,
	className,
}: EmptyStateProps) {
	const Icon = ICONS[kind];
	return (
		<div
			data-slot="empty-state"
			className={cn(
				'flex size-full flex-1 flex-col items-center justify-center gap-4 self-stretch px-6 text-center',
				SIZE[size],
				framed && 'rounded-2xl border border-border/80 bg-card',
				className,
			)}
		>
			<span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
				<Icon aria-hidden className="size-5" />
			</span>
			<div className="flex max-w-sm flex-col gap-1">
				<p className="text-sm font-semibold text-foreground">{title}</p>
				{description ? (
					<div className="text-xs text-muted-foreground">{description}</div>
				) : null}
			</div>
			{action ? <div className="flex items-center gap-2">{action}</div> : null}
		</div>
	);
}
