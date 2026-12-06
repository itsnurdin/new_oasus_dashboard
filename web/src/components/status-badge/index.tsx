import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { type StatusClass, statusBadges } from '@/lib/status-class';
import { cn } from '@/lib/utils';

/**
 * sst status as badges: one badge per token (`#isoeGVA #dePrio` = two), text verbatim.
 * None is muted with a hatch; an unknown token (e.g. `iWinner-1`) gets the "legacy" outline and
 * keeps its full text in the tooltip (`title`).
 */
/** Badge variant per class; mirrors lib/status-class STATUS_TONE (`primary` tone = `default` badge, `neutral` = `neutral`). */
export const STATUS_BADGE_VARIANT: Record<StatusClass, BadgeVariant> = {
	tsp: 'success',
	egva: 'default',
	isp: 'info',
	deprio: 'warning',
	isoegva: 'violet',
	shadowvoid: 'neutral',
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
	const badges = statusBadges(status);
	return (
		<span data-slot="status-badge" className={cn('inline-flex flex-wrap gap-1', className)}>
			{badges.map((badge, index) => (
				<Badge
					// biome-ignore lint/suspicious/noArrayIndexKey: a token may repeat in one status
					key={`${index}-${badge.text}`}
					variant={STATUS_BADGE_VARIANT[badge.statusClass]}
					data-status-class={badge.statusClass}
					title={badge.title}
					className={cn('font-mono', EXTRA_CLASS[badge.statusClass])}
				>
					{badge.text}
				</Badge>
			))}
		</span>
	);
}
