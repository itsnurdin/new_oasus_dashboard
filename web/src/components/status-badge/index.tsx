import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { type StatusClass, splitStatus } from '@/lib/status-class';
import { cn } from '@/lib/utils';

/**
 * sst status as badges: one badge per token (`#isoeGVA #dePrio` = two), text verbatim.
 * None is muted with a hatch; an unknown token (e.g. `iWinner-1`) gets the "legacy" outline and
 * keeps its full text in the tooltip (`title`).
 */
/** Badge variant per class; mirrors lib/status-class STATUS_TONE (`primary` tone = `default` badge). */
export const STATUS_BADGE_VARIANT: Record<StatusClass, BadgeVariant> = {
	tsp: 'success',
	egva: 'default',
	isp: 'info',
	deprio: 'warning',
	isoegva: 'violet',
	none: 'muted',
	legacy: 'outline',
};

const EXTRA_CLASS: Partial<Record<StatusClass, string>> = {
	none: 'hatch text-muted-foreground',
	legacy: 'border-dashed',
};

interface StatusBadgeProps {
	status: string | null | undefined;
	className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
	const parts = splitStatus(status);
	return (
		<span data-slot="status-badge" className={cn('inline-flex flex-wrap gap-1', className)}>
			{parts.map((part, index) => (
				<Badge
					// biome-ignore lint/suspicious/noArrayIndexKey: a token may repeat in one status
					key={`${index}-${part.text}`}
					variant={STATUS_BADGE_VARIANT[part.statusClass]}
					data-status-class={part.statusClass}
					title={
						part.statusClass === 'legacy'
							? `Legacy status token: ${status ?? part.text}`
							: undefined
					}
					className={cn('font-mono', EXTRA_CLASS[part.statusClass])}
				>
					{part.text}
				</Badge>
			))}
		</span>
	);
}
