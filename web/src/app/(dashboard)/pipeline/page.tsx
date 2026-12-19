import { redirect } from 'next/navigation';
import { loadZoneSearchParams } from '@/lib/nuqs/zone-params';
import { nonDefaultZone } from '@/lib/trading-day';
import { routes } from '@/routes';

/**
 * Legacy path: the Pipeline page is now TSP Log. The query string is dropped on purpose, except the global zone: a
 * non-default `?zone=` (verbatim) is carried to the TSP Log; Zone 1 stays the plain `/tsp-log`.
 */
export default async function PipelineRedirect({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const { zone } = loadZoneSearchParams(await searchParams);
	const carried = nonDefaultZone(zone);
	redirect(
		carried === undefined
			? routes.web.tspLog
			: `${routes.web.tspLog}?${new URLSearchParams({ zone: carried }).toString()}`,
	);
}
