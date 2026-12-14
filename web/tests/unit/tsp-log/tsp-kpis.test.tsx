// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TspKpiStrip } from '@/app/(dashboard)/tsp-log/_components/tsp-kpis';
import type { TspLogKpis } from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';

afterEach(cleanup);

const KPIS: TspLogKpis = {
	filtered: false,
	shown: 33,
	total: 33,
	windows: 2,
	openAtDayEnd: 1,
	totalPipsCentis: 3320,
	days: 1,
	transactionCount: 455,
	outsideWindows: 422,
	unparsedClockRows: 0,
	last: { time: '04:48', chart: 'pbtc', ref: 'pbtc · ref' },
};

describe('TspKpiStrip', () => {
	it('keeps the outside-windows count readable: the sub-line wraps instead of being cut', () => {
		const { container } = render(<TspKpiStrip kpis={KPIS} />);
		const sub = screen.getByText(/422 of 455 transactions outside tSP windows/);
		expect(sub.className).not.toContain('truncate');
		expect(sub.className).toContain('whitespace-normal');
		// D22: the tiles stay left aligned.
		for (const tile of container.querySelectorAll('[data-slot="kpi-tile"]')) {
			expect(tile.className).toContain('items-start');
			expect(tile.className).toContain('text-left');
		}
	});

	it('names the transactions with an unparseable clock when there are some', () => {
		render(<TspKpiStrip kpis={{ ...KPIS, unparsedClockRows: 3 }} />);
		expect(screen.getByText(/3 with an unparseable clock/)).toBeTruthy();
	});

	it('does not mention them when there are none', () => {
		render(<TspKpiStrip kpis={KPIS} />);
		expect(screen.queryByText(/unparseable/)).toBeNull();
	});
});
