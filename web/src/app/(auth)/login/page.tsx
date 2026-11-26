import type { Metadata } from 'next';
import { ThemeCycle } from '@/components/layout/theme-cycle';
import { env } from '@/config/env';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const params = await searchParams;
	const next = typeof params.next === 'string' ? params.next : undefined;

	return (
		<main className="relative flex min-h-svh items-center justify-center bg-background p-4 sm:p-6">
			<ThemeCycle className="absolute top-4 right-4" />
			<section className="flex w-full max-w-sm flex-col gap-6 rounded-2xl border border-border/80 bg-card p-6 shadow-sm">
				<div className="flex flex-col gap-1">
					<h1 className="text-title text-foreground">{env.NEXT_PUBLIC_APP_NAME}</h1>
					<p className="text-xs text-muted-foreground">
						Enter the operator password to open the dashboard.
					</p>
				</div>
				<LoginForm next={next} />
			</section>
		</main>
	);
}
