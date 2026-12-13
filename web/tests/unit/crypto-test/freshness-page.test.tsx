// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CryptoTestClient } from '@/app/(dashboard)/crypto-test/client';
import { toCryptoTest } from '@/services/crypto-test/mappers';

/**
 * D52 wiring: the live page shows the freshness strip from the loaded rows and the clock of `useNow`,
 * and the strip never changes how many rows the table gets (nothing hide).
 */
const NOW = Date.parse('2026-12-13T12:00:00Z');

vi.mock('@/hooks/use-now', () => ({ useNow: () => NOW }));
vi.mock('@/components/data-table', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/components/data-table')>()),
	DataTable: ({ data }: { data: readonly unknown[] }) => (
		<div data-testid="table" data-rows={data.length} />
	),
}));

const wire = {
	timezone: 'newyork',
	count: 3,
	timestamp: '2026-12-13 07:00:00',
	data: {
		amarkets_ethusd: [
			{ time: '2026-12-12 16:55:00', aqnum: '1' },
			{ time: '2026-12-12 16:40:00', aqnum: '-1' },
		],
		poly_ethusd: [{ time: '2026-12-13 06:50:00', aqnum: '0' }],
	},
};

vi.mock('@/services/crypto-test/get-crypto-test', () => ({
	useGetCryptoTest: () => ({
		data: toCryptoTest(wire as never, 'newyork'),
		isError: false,
		isPending: false,
		isFetching: false,
		error: null,
		refetch: () => undefined,
	}),
}));

afterEach(cleanup);

describe('Crypto Test freshness (D52)', () => {
	it('marks the stale charts with the neutral text (engine running, workspace D-39 / D53) and keeps every row', () => {
		render(
			<NuqsTestingAdapter searchParams="?chart=aeth">
				<CryptoTestClient />
			</NuqsTestingAdapter>,
		);
		expect(
			screen.getByRole('listitem', {
				name: 'chart · aeth · 2026-12-12 16:55 ET · stale · 14 h 5 min old',
			}),
		).toBeTruthy();
		expect(
			screen.getByRole('listitem', {
				name: 'chart · peth · 2026-12-13 06:50 ET · fresh · 10 min old',
			}),
		).toBeTruthy();
		expect(screen.getByRole('status').textContent).toContain('No new row for over 60 min');
		expect(screen.getByRole('status').textContent).not.toContain('Live engine paused');
		expect(screen.getByTestId('table').getAttribute('data-rows')).toBe('2');
	});
});
