import { Skeleton } from '@/components/ui/skeleton';
import { CHARTS } from '@/config/charts';

/** Loading placeholder: header, stat strip and the six chart cards in their fixed order. */
export function SetStorySkeleton() {
	return (
		<div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 p-4 sm:p-6">
			<span className="sr-only" role="status">
				Loading Set Story
			</span>
			<Skeleton className="h-8 w-64" />
			<Skeleton className="h-16 w-full rounded-2xl" />
			<ChartCardsSkeleton />
		</div>
	);
}

export function ChartCardsSkeleton() {
	return (
		<div className="flex flex-col gap-4">
			{CHARTS.map((chart) => (
				<Skeleton key={chart.id} className="h-32 w-full rounded-2xl" />
			))}
		</div>
	);
}
