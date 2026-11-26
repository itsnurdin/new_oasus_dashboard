import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { ThemeCycle } from '@/components/layout/theme-cycle';
import { Button } from '@/components/ui/button';
import { routes } from '@/routes';

export default function NotFound() {
	return (
		<main className="relative flex min-h-svh items-center justify-center p-4 sm:p-6">
			<ThemeCycle className="absolute top-4 right-4" />
			<EmptyState
				kind="not-found"
				title="Page not found"
				description="The address does not match any page of this dashboard."
				action={
					<Button render={<Link href={routes.web.setStory.index} />} nativeButton={false}>
						Open Set Story
					</Button>
				}
			/>
		</main>
	);
}
