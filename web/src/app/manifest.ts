import type { MetadataRoute } from 'next';
import { env } from '@/config/env';

export default function manifest(): MetadataRoute.Manifest {
	return {
		name: env.NEXT_PUBLIC_APP_NAME,
		short_name: env.NEXT_PUBLIC_APP_NAME,
		description: 'Crypto trading-analytics dashboard',
		start_url: '/',
		display: 'standalone',
		theme_color: '#111111',
		background_color: '#111111',
		icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
	};
}
