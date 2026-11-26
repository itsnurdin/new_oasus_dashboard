'use client';

import { Toaster } from '@/components/ui/sonner';

/** Single global toaster (query refetch errors, login feedback). */
export function ToasterProvider() {
	return <Toaster />;
}
