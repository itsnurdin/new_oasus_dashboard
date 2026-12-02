// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChartLegend } from '@/app/(dashboard)/chart/_components/chart-legend';

afterEach(cleanup);

describe('ChartLegend', () => {
	it('explains the lanes, every shape, colour, grey, the number, the pin and the origin line', () => {
		render(<ChartLegend chart="fxeth" />);
		const legend = screen.getByRole('list', { name: 'Marker legend' });
		const text = legend.textContent ?? '';
		expect(text).toContain('SST = Set Story record (System C)');
		expect(text).toContain('PIPE = Single Story pipeline row (System B)');
		expect(text).toContain('Candles stay clean; every record sits in the lanes below them');
		expect(text).toContain(
			'Cycle lane = TpPdL / MRnE / MRn+0 / MCEND / cMCE (dashed = TpPdL anchor, bold = MC end)',
		);
		expect(text).toContain('colour = chart identity (fxeth)');
		expect(text).toContain('grey = not in Prezone yet');
		expect(text).toContain('number = records on that bar');
		expect(text).toContain('pinned bar');
		expect(text).toContain('TpPdL origin of the active bar');
		expect(text).not.toContain('UTC');
	});
});
