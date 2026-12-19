import { redirect } from 'next/navigation';
import type { SearchParams } from 'nuqs/server';
import { CHARTS } from '@/config/charts';
import { loadZoneSearchParams, withZone } from '@/lib/nuqs/zone-params';
import { routes } from '@/routes';

/** `/single-story` opens the first chart in the fixed order. A non-default `?zone=` is carried (verbatim). */
export default async function SingleStoryIndexPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	const { zone } = loadZoneSearchParams(await searchParams);
	redirect(withZone(routes.web.singleStory.chart(CHARTS[0].id), { get: () => zone }));
}
