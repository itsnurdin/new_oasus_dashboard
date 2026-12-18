// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SstToolbar } from '@/app/(dashboard)/set-story/_components/toolbar';

afterEach(cleanup);

function toolbar(datasetZone?: string) {
	const noop = vi.fn();
	render(
		<SstToolbar
			q=""
			datasetZone={datasetZone}
			zone={null}
			withStatus={false}
			mode="chart"
			layout="table"
			dir="asc"
			compact={false}
			allOpen
			onSearch={noop}
			onZone={noop}
			onWithStatus={noop}
			onMode={noop}
			onLayout={noop}
			onDir={noop}
			onCompact={noop}
			onToggleAll={noop}
		/>,
	);
}

describe('toolbar detection-zone pills follow the dataset zone', () => {
	it('names the pills "Detection zone" (told apart from the Dataset zone tabs)', () => {
		toolbar();
		expect(screen.getByText('Detection zone')).toBeTruthy();
	});

	it('Zone 1 (default): pill titles carry the Zone 1 ranges', () => {
		toolbar();
		expect(screen.getByRole('button', { name: 'Prezone' }).getAttribute('title')).toBe(
			'Prezone 17:00-00:59, Postzone 01:00-16:59',
		);
	});

	it('Zone 2: pill titles carry the Zone 2 ranges', () => {
		toolbar('Zone 2');
		for (const name of ['All zones', 'Prezone', 'Postzone']) {
			expect(screen.getByRole('button', { name }).getAttribute('title')).toBe(
				'Prezone 23:00-06:59, Postzone 07:00-16:59',
			);
		}
	});
});
