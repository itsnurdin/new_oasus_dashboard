// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TimeCell } from '@/components/market-cells';
import { createMarketColumns } from '@/components/market-columns';
import { toZonedView } from '@/lib/timezone';
import { toMarketRow } from '@/services/pairs/mappers';

afterEach(cleanup);

describe('TimeCell (D16: wire time is local wall clock of the variant)', () => {
	it('without a view prints the wire text and the trading day', () => {
		const { container } = render(<TimeCell time="2026-11-26 09:55:00" dayLabel="25-26 Nov" />);
		expect(container.textContent).toBe('2026-11-26 09:55:0025-26 Nov');
	});

	it('with a view prints the wire time verbatim, its zone, then the derived UTC and day', () => {
		const view = toZonedView('2026-11-26 20:18:00', 'newyork');
		const { container } = render(
			<TimeCell time="2026-11-26 20:18:00" dayLabel="26-27 Nov" view={view} />,
		);
		expect(container.querySelector('[data-slot="local-time"]')?.textContent).toBe(
			'2026-11-26 20:18:00 EST, UTC-5',
		);
		expect(container.querySelector('[data-slot="utc-time"]')?.textContent).toBe(
			'2026-11-27 01:18:00 UTC · 26-27 Nov',
		);
		expect(container.firstElementChild?.getAttribute('title')).toBe('2026-11-27 01:18:00 UTC');
	});

	it('renders an em dash for a missing time, never a zone conversion of nothing', () => {
		const { container } = render(<TimeCell time={null} dayLabel={null} />);
		expect(container.textContent).toBe('—');
	});
});

describe('D16: the UTC label never disappears when ?tz= changes', () => {
	const WIRE = '2026-09-08 09:55:00';
	const UTC = '2026-09-08 13:55:00 UTC';

	it.each(['newyork', 'mexico', 'rio'] as const)(
		'the derived UTC line is identical for display zone %s',
		(display) => {
			const view = toZonedView(WIRE, 'newyork', display);
			const { container } = render(<TimeCell time={WIRE} dayLabel="7-8 Sep" view={view} />);
			expect(container.querySelector('[data-slot="utc-time"]')?.textContent).toBe(
				`${UTC} · 7-8 Sep`,
			);
			expect(container.firstElementChild?.getAttribute('title')).toBe(UTC);
		},
	);
});

describe('createMarketColumns', () => {
	const labelOfTime = (...args: Parameters<typeof createMarketColumns>) =>
		(
			createMarketColumns(...args).find((column) => column.id === 'time')?.meta as
				| { label: string }
				| undefined
		)?.label;

	it('labels the time column with the display zone name and offset', () => {
		expect(labelOfTime('newyork')).toMatch(/^Time \(New York \(E[SD]T, UTC-[45]\)\)$/);
		expect(labelOfTime('mexico')).toBe('Time (Mexico (UTC-6))');
		expect(labelOfTime('rio')).toBe('Time (Rio (UTC-3))');
		expect(labelOfTime('newyork', 'rio')).toBe('Time (Rio (UTC-3))');
	});

	it('keeps the same twelve columns for every zone', () => {
		expect(createMarketColumns('rio')).toHaveLength(12);
		expect(createMarketColumns('newyork').map((c) => c.id)).toEqual(
			createMarketColumns('mexico').map((c) => c.id),
		);
	});

	it('renders a crypto-test fixture row (fx_btcusd, New York) in the time cell', () => {
		const row = toMarketRow(
			{ time: '2026-11-26 20:18:00', aqnum: 1.5, action: 'Void_F01' },
			0,
			'newyork',
		);
		const column = createMarketColumns('newyork').find((c) => c.id === 'time');
		const view = toZonedView(row.time, 'newyork');
		const { container } = render(<TimeCell time={row.time} dayLabel="26-27 Nov" view={view} />);
		expect(column).toBeDefined();
		expect(row.tradingDay).toBe('2026-11-27');
		expect(row.zone).toBe('PostZone');
		expect(container.querySelector('[data-slot="local-time"]')?.textContent).toContain(
			'2026-11-26 20:18:00',
		);
		expect(container.querySelector('[data-slot="utc-time"]')?.textContent).toContain(
			'2026-11-27 01:18:00 UTC',
		);
	});
});
