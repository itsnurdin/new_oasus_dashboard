'use client';

import { useQueryClient } from '@tanstack/react-query';
import { CircleUserIcon, LogOutIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { routes } from '@/routes';
import { signOut } from '@/services/auth/session';

/**
 * Operator menu. Shown only when the password gate is on (single operator, no profile data).
 * Sign out clears the query cache, deletes the session cookie and returns to /login.
 */
export function AccountMenu() {
	const queryClient = useQueryClient();
	const router = useRouter();

	async function handleSignOut() {
		queryClient.clear();
		const ok = await signOut().then(
			() => true,
			() => false,
		);
		if (!ok) {
			toast.error('Sign out failed', { description: 'Try again.' });
			return;
		}
		router.replace(routes.web.login);
		router.refresh();
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				aria-label="Account"
				render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
			>
				<CircleUserIcon />
			</DropdownMenuTrigger>
			<DropdownMenuContent className="w-56" side="bottom" align="end" sideOffset={8}>
				<DropdownMenuGroup>
					<DropdownMenuLabel>Signed in as operator</DropdownMenuLabel>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive" onClick={handleSignOut}>
					<LogOutIcon />
					Sign out
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
