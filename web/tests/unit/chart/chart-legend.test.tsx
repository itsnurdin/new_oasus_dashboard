// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChartLegend } from '@/app/(dashboard)/chart/_components/chart-legend';

afterEach(cleanup);

describe('ChartLegend', () => {
	it('explains every marker shape, colour, grey, the number and the hover', () => {
		render(<ChartLegend chart="fxeth" />);
		const legend = screen.getByRole('list', { name: 'Marker legend' });
		const text = legend.textContent ?? '';
		expect(text).toContain('SST = Set Story record (System C)');
		expect(text).toContain('PIPE = Single Story pipeline row (System B)');
		expect(text).toContain('Cycle = TpPdL / MRnE / MRn+0 / MCEND / cMCE');
		expect(text).toContain('colour = chart identity (fxeth)');
		expect(text).toContain('grey = not in Prezone yet');
		expect(text).toContain('number = records on that bar (SST, PIPE); Cycle shows event names');
		expect(text).toContain('Hover a bar for details');
		expect(text).not.toContain('UTC');
	});
});
