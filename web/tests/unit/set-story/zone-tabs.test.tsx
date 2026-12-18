// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ZoneTabs } from '@/app/(dashboard)/set-story/_components/zone-tabs';

afterEach(cleanup);

describe('ZoneTabs: data driven, no hard-coded second button', () => {
	it('renders nothing for an empty list', () => {
		const { container } = render(<ZoneTabs zones={[]} value={undefined} onChange={vi.fn()} />);
		expect(container.querySelector('[role="tablist"]')).toBeNull();
	});

	it('shows only the zones that the data lists (Zone 1 alone: one tab)', () => {
		render(
			<ZoneTabs zones={[{ zone: 'Zone 1', count: 5 }]} value="Zone 1" onChange={vi.fn()} />,
		);
		expect(screen.getAllByRole('tab')).toHaveLength(1);
		expect(screen.queryByText('Zone 2')).toBeNull();
	});

	it('shows Zone 1 and Zone 2 with their counts and marks the active one', () => {
		render(
			<ZoneTabs
				zones={[
					{ zone: 'Zone 1', count: 1160 },
					{ zone: 'Zone 2', count: 42 },
				]}
				value="Zone 2"
				onChange={vi.fn()}
			/>,
		);
		const tabs = screen.getAllByRole('tab');
		expect(tabs.map((tab) => tab.textContent)).toEqual([
			expect.stringContaining('Zone 1'),
			expect.stringContaining('Zone 2'),
		]);
		expect(tabs[0].textContent).toContain('1,160');
		expect(tabs[1].textContent).toContain('42');
		expect(tabs[1].getAttribute('aria-selected')).toBe('true');
		expect(tabs[0].getAttribute('aria-selected')).toBe('false');
		expect(screen.getByRole('tablist').getAttribute('aria-label')).toBe('Dataset zone');
	});

	it('clicking Zone 2 reports the exact stored name', () => {
		const onChange = vi.fn();
		render(
			<ZoneTabs
				zones={[
					{ zone: 'Zone 1', count: 3 },
					{ zone: 'Zone 2', count: 2 },
				]}
				value="Zone 1"
				onChange={onChange}
			/>,
		);
		fireEvent.mouseDown(screen.getAllByRole('tab')[1]);
		fireEvent.click(screen.getAllByRole('tab')[1]);
		expect(onChange).toHaveBeenCalledWith('Zone 2');
	});

	it('applies no case transform to the zone name (tokens verbatim)', () => {
		const { container } = render(
			<ZoneTabs zones={[{ zone: 'Zone 2', count: 2 }]} value="Zone 2" onChange={vi.fn()} />,
		);
		for (const element of container.querySelectorAll('*')) {
			expect(element.getAttribute('class') ?? '').not.toMatch(
				/(^|\s)(uppercase|lowercase|capitalize)(\s|$)/,
			);
		}
	});
});
