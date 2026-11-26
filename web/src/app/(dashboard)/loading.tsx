import { PageShell } from '@/components/page-header';
import { Skeleton } from '@/components/ui/skeleton';

const CARD_KEYS = ['a', 'b', 'c', 'd', 'e', 'f'];

/** Route loading skeleton: title, stat strip, six chart cards (fixed chart order placeholder). */
export default function DashboardLoading() {
	return (
		<PageShell>
			<span className="sr-only" role="status">
				Loading
			</span>
			<div className="flex flex-col gap-2">
				<Skeleton className="h-7 w-48" />
				<Skeleton className="h-4 w-72" />
			</div>
			<Skeleton className="h-16 w-full rounded-2xl" />
			<div className="grid gap-4 lg:grid-cols-2">
				{CARD_KEYS.map((key) => (
					<Skeleton key={key} className="h-40 rounded-2xl" />
				))}
			</div>
		</PageShell>
	);
}
