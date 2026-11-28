import { redirect } from 'next/navigation';
import { routes } from '@/routes';

/** Legacy path: the Pipeline page is now Single Story. The query string is dropped on purpose. */
export default function PipelineRedirect() {
	redirect(routes.web.singleStory);
}
