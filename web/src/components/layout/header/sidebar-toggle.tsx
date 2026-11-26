'use client';

import { PanelLeftIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';

export function SidebarToggle() {
	const { toggleSidebar, state, isMobile } = useSidebar();

	return (
		<Button
			variant="ghost"
			size="icon"
			aria-label="Toggle sidebar"
			aria-pressed={isMobile ? undefined : state === 'collapsed'}
			title="Toggle sidebar (Ctrl+B)"
			onClick={toggleSidebar}
			className="-ml-1 text-muted-foreground"
		>
			<PanelLeftIcon />
		</Button>
	);
}
