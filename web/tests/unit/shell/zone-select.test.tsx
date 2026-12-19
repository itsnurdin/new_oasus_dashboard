// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ZoneSelect } from '@/components/layout/zone-select';

afterEach(cleanup);

const EIGHT = Array.from({ length: 8 }, (_, index) => ({
	zone: `Zone ${index + 1}`,
	count: (index + 1) * 1000,
}));

const open = async () => {
	const user = userEvent.setup();
	await user.click(screen.getByRole('combobox', { name: 'Dataset zone' }));
	return user;
};

describe('ZoneSelect', () => {
	it('shows the label of the value in the closed trigger, named "Dataset zone", pill-shaped like the top-bar controls', () => {
		render(<ZoneSelect value="Zone 2" options={EIGHT} loaded onChange={() => undefined} />);
		const trigger = screen.getByRole('combobox', { name: 'Dataset zone' });
		expect(trigger.textContent).toContain('Zone 2');
		expect(trigger.className).toContain('rounded-full');
		expect(trigger.className).toContain('h-8');
		expect(trigger.className).not.toMatch(/\bdark:|text-(red|zinc|emerald)|#[0-9a-f]{3,6}/);
	});

	it('has 44 px touch targets on coarse pointers (trigger and items)', async () => {
		render(<ZoneSelect value="Zone 1" options={EIGHT} loaded onChange={() => undefined} />);
		expect(screen.getByRole('combobox', { name: 'Dataset zone' }).className).toContain(
			'pointer-coarse:h-11',
		);
		await open();
		for (const option of screen.getAllByRole('option'))
			expect(option.className).toContain('pointer-coarse:min-h-11');
	});

	it('lists every zone of the data (8 zones, nothing hardcoded) with its muted row count', async () => {
		render(<ZoneSelect value="Zone 1" options={EIGHT} loaded onChange={() => undefined} />);
		await open();
		const options = screen.getAllByRole('option');
		expect(options).toHaveLength(8);
		expect(options.map((option) => option.textContent)).toEqual(
			EIGHT.map((entry) => `${entry.zone}${entry.count.toLocaleString('en-US')} rows`),
		);
		const count = within(options[1]).getByText('2,000');
		expect(count.className).toContain('text-muted-foreground');
		expect(count.className).toContain('tabular-nums');
	});

	it('lists a zone name that is not in the data as its own entry, marked "no data" (never silently Zone 1)', async () => {
		render(
			<ZoneSelect
				value="Zone 9"
				options={EIGHT.slice(0, 2)}
				loaded
				onChange={() => undefined}
			/>,
		);
		expect(screen.getByRole('combobox', { name: 'Dataset zone' }).textContent).toContain(
			'Zone 9',
		);
		await open();
		const options = screen.getAllByRole('option');
		expect(options.map((option) => option.textContent?.startsWith('Zone'))).toEqual([
			true,
			true,
			true,
		]);
		expect(options[2].textContent).toContain('Zone 9');
		expect(options[2].textContent).toContain('no data');
	});

	it('before the list is loaded it shows the current zone only, with no count and no "no data" claim', async () => {
		render(
			<ZoneSelect value="Zone 2" options={[]} loaded={false} onChange={() => undefined} />,
		);
		expect(screen.getByRole('combobox', { name: 'Dataset zone' }).textContent).toContain(
			'Zone 2',
		);
		await open();
		const options = screen.getAllByRole('option');
		expect(options).toHaveLength(1);
		expect(options[0].textContent).toBe('Zone 2');
	});

	it('does not repeat the current zone when it is in the data', async () => {
		render(<ZoneSelect value="Zone 3" options={EIGHT} loaded onChange={() => undefined} />);
		await open();
		expect(screen.getAllByRole('option')).toHaveLength(8);
	});

	it('calls onChange with the chosen zone name verbatim', async () => {
		const onChange = vi.fn();
		render(<ZoneSelect value="Zone 1" options={EIGHT} loaded onChange={onChange} />);
		const user = await open();
		await user.click(screen.getByRole('option', { name: /^Zone 5/ }));
		expect(onChange).toHaveBeenCalledWith('Zone 5');
	});

	it('keeps the zone name verbatim, no uppercase transform', () => {
		render(<ZoneSelect value="Zone 1" options={EIGHT} loaded onChange={() => undefined} />);
		const trigger = screen.getByRole('combobox', { name: 'Dataset zone' });
		expect(trigger.className).not.toMatch(/uppercase|capitalize|lowercase/);
		fireEvent.click(trigger);
	});
});
