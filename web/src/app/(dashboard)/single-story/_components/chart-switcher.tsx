import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button-variants';
import { CHARTS, type ChartId } from '@/config/charts';
import { cn } from '@/lib/utils';
import { routes } from '@/routes';

/**
 * The six charts in fixed order as plain links in a labelled nav (no tablist role: the pages are
 * routes, council 21). `search` carries the URL state (range, layout) to the other chart.
 */
export function ChartSwitcher({ active, search }: { active: ChartId; search: string }) {
	return (
		<nav aria-label="Chart" className="flex flex-wrap gap-1.5">
			{CHARTS.map((chart) => {
				const isActive = chart.id === active;
				return (
					<Link
						key={chart.id}
						href={`${routes.web.singleStory.chart(chart.id)}${search}`}
						aria-current={isActive ? 'page' : undefined}
						className={cn(
							buttonVariants({
								variant: isActive ? 'default' : 'outline',
								size: 'sm',
							}),
							'font-mono',
						)}
					>
						{chart.label}
					</Link>
				);
			})}
		</nav>
	);
}
