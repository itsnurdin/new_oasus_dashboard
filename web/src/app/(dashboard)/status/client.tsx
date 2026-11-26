'use client';

import { ActivityIcon, DatabaseIcon, RefreshCwIcon } from 'lucide-react';
import { BaseCard } from '@/components/card/base-card';
import { StatCard } from '@/components/card/stat-card';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useUpstreamStatus } from '@/services/system/get-upstream-status';

/** Shows the upstream probe result; the zone list is rendered verbatim (an empty zone included). */
export function StatusClient() {
	const query = useUpstreamStatus();

	return (
		<div className="flex flex-col gap-4">
			<div className="grid gap-4 sm:grid-cols-2">
				<StatCard
					label="Web"
					value="ok"
					icon={ActivityIcon}
					tone="success"
					hint="This page rendered"
				/>
				<StatCard
					label="Data service"
					value={
						query.isSuccess
							? `${query.data.latencyMs} ms`
							: query.isError
								? 'down'
								: null
					}
					icon={DatabaseIcon}
					tone={query.isError ? 'destructive' : query.isSuccess ? 'success' : 'neutral'}
					loading={query.isPending}
					hint={
						query.isSuccess ? 'Reachable' : query.isError ? 'Not reachable' : 'Probing'
					}
				/>
			</div>
			<BaseCard
				title="sst zones"
				description="Rows per zone, as stored"
				headerRight={
					<Button
						variant="outline"
						size="sm"
						onClick={() => query.refetch()}
						disabled={query.isFetching}
					>
						<RefreshCwIcon data-icon="inline-start" />
						Refresh
					</Button>
				}
			>
				{query.isError ? (
					<ProblemErrorState
						error={query.error}
						onRetry={() => query.refetch()}
						size="compact"
					/>
				) : query.isSuccess && query.data.zones.length === 0 ? (
					<EmptyState
						kind="no-data"
						size="compact"
						title="No zones"
						description="The sst table has no rows."
					/>
				) : (
					<ul className="flex flex-wrap gap-2 p-4">
						{(query.data?.zones ?? []).map((zone) => (
							<li key={zone.zone}>
								<Badge variant="secondary" className="font-mono">
									{zone.zone === '' ? '(empty zone)' : zone.zone} · {zone.count}
								</Badge>
							</li>
						))}
					</ul>
				)}
			</BaseCard>
		</div>
	);
}
