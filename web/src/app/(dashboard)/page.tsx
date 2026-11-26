import { redirect } from 'next/navigation';
import { routes } from '@/routes';

/** The default page is Crypto Set Story. */
export default function DashboardHome() {
	redirect(routes.web.setStory.index);
}
