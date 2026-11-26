'use client';

import { LogInIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { ProblemError } from '@/lib/api/problem';
import { safeReturnTo } from '@/lib/auth/return-to';
import { signIn } from '@/services/auth/session';

export function LoginForm({ next }: { next?: string }) {
	const router = useRouter();
	const [password, setPassword] = useState('');
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setPending(true);
		setError(null);
		try {
			await signIn(password);
			setPassword('');
			router.replace(safeReturnTo(next));
			router.refresh();
		} catch (error: unknown) {
			setError(
				error instanceof ProblemError
					? error.detail || 'Sign in failed.'
					: 'The server could not be reached. Try again.',
			);
		} finally {
			setPending(false);
		}
	}

	return (
		<form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
			<div className="flex flex-col gap-2">
				<Label htmlFor="password" className="text-xs">
					Password
				</Label>
				<Input
					id="password"
					name="password"
					type="password"
					autoComplete="current-password"
					required
					value={password}
					onChange={(event) => setPassword(event.target.value)}
					aria-invalid={error ? true : undefined}
					aria-describedby={error ? 'login-error' : undefined}
				/>
				{error ? (
					<p id="login-error" role="alert" className="text-xs text-destructive">
						{error}
					</p>
				) : null}
			</div>
			<Button type="submit" size="lg" disabled={pending || password.length === 0}>
				{pending ? (
					<Spinner data-icon="inline-start" />
				) : (
					<LogInIcon data-icon="inline-start" />
				)}
				Sign in
			</Button>
		</form>
	);
}
