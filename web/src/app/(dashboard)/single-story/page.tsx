import { redirect } from 'next/navigation';
import { CHARTS } from '@/config/charts';
import { routes } from '@/routes';

/** `/single-story` opens the first chart in the fixed order. */
export default function SingleStoryIndexPage() {
	redirect(routes.web.singleStory.chart(CHARTS[0].id));
}
