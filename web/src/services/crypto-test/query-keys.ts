import type { QuoteTimezone } from '@/routes';

/** Query keys of the crypto-test service (no 'use client', so server pages can import them). */
export const cryptoTestQueryKeys = {
	all: ['crypto-test'] as const,
	byTimezone: (tz: QuoteTimezone) => [...cryptoTestQueryKeys.all, tz] as const,
};
