import { ChartSplineIcon } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { routes } from '@/routes';

/** Generic mark + app name (no brand artwork). */
export function SidebarLogo({
	appName,
	showWordmark = true,
}: {
	appName: string;
	showWordmark?: boolean;
}) {
	return (
		<Link
			href={routes.web.home}
			aria-label={`${appName} home`}
			className={cn(
				'flex h-9 min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring',
				showWordmark ? 'px-2' : 'justify-center',
			)}
		>
			<span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
				<ChartSplineIcon aria-hidden className="size-4" />
			</span>
			{showWordmark ? (
				<span className="truncate text-sm font-extrabold tracking-tight text-foreground">
					{appName}
				</span>
			) : null}
		</Link>
	);
}
