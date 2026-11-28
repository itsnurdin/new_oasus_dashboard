import { redirect } from 'next/navigation';
import { CHARTS } from '@/config/charts';
import { routes } from '@/routes';

/** `/tsp-log` opens the first chart in the fixed order. */
export default function TspLogIndexPage() {
	redirect(routes.web.tspLog.chart(CHARTS[0].id));
}
