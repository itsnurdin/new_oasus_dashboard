import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/require-session';
import { SettingClient } from './client';

export const metadata: Metadata = { title: 'Setting' };

export default async function SettingPage() {
	await requireSession();
	return <SettingClient />;
}
