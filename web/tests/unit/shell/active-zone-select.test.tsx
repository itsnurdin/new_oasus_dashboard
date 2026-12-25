// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActiveZoneSelect } from '@/components/layout/active-zone-select';
import { ZoneContextNote } from '@/components/zone-note';

/** D-62: the dropdown lists the eight zones of the table, also before a zone has any record. */
vi.mock('@/hooks/use-active-zone', () => ({
	useActiveZone: () => ({
		scope: 'select',
		value: 'Zone 1',
		options: [
			{ zone: 'Zone 1', count: 31000 },
			{ zone: 'Zone 2', count: 1824 },
			{ zone: 'Zone 9', count: 3 },
		],
		setZone: () => undefined,
		isHydrated: true,
		isPending: false,
		isError: false,
	}),
}));

afterEach(cleanup);

describe('ActiveZoneSelect', () => {
	it('lists the eight zones in order, then other zones of the data; a zone without rows says "no data"', async () => {
		render(<ActiveZoneSelect />);
		await userEvent.setup().click(screen.getByRole('combobox', { name: 'Dataset zone' }));
		expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
			'Zone 0no data',
			'Zone 0.5no data',
			'Zone 131,000 rows',
			'Zone 1.5no data',
			'Zone 21,824 rows',
			'Zone 2.5no data',
			'Zone 3no data',
			'Zone 3.5no data',
			'Zone 93 rows',
		]);
	});
});

describe('ZoneContextNote of a zone without data', () => {
	it('says so clearly', () => {
		render(<ZoneContextNote zone="Zone 1.5" noData />);
		expect(screen.getByRole('status').textContent).toBe(
			'Zone 1.5 has no data yet: it is not in the zone list, so no records are served for it.',
		);
	});

	it('says nothing more for a zone with data', () => {
		render(<ZoneContextNote zone="Zone 1.5" />);
		expect(screen.queryByRole('status')).toBeNull();
	});
});
