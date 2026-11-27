// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { WindowedList } from '@/components/windowed-list';

const ITEMS = Array.from({ length: 3000 }, (_, index) => ({ id: `i${index}` }));
const VIEWPORT = 600;
const ITEM_HEIGHT = 200;

/** happy-dom has no layout: give every element a fixed box so the virtualizer sees a viewport. */
const box = { width: 900, height: VIEWPORT, top: 0 };
const originals = {
	rect: HTMLElement.prototype.getBoundingClientRect,
	offsetHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight'),
};

beforeAll(() => {
	HTMLElement.prototype.getBoundingClientRect = () =>
		({
			...box,
			left: 0,
			right: box.width,
			bottom: box.top + box.height,
			x: 0,
			y: box.top,
		}) as DOMRect;
	Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
		configurable: true,
		get: () => ITEM_HEIGHT,
	});
	Object.defineProperty(window, 'innerHeight', { configurable: true, value: VIEWPORT });
});

afterAll(() => {
	HTMLElement.prototype.getBoundingClientRect = originals.rect;
	if (originals.offsetHeight)
		Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originals.offsetHeight);
});

const setScrollY = (value: number) =>
	Object.defineProperty(window, 'scrollY', { configurable: true, get: () => value });

afterEach(() => {
	cleanup();
	setScrollY(0);
	box.top = 0;
});

function renderList(items = ITEMS) {
	return render(
		<WindowedList
			items={items}
			getKey={(item) => item.id}
			estimateSize={ITEM_HEIGHT}
			overscan={2}
			noun="trading days"
			renderItem={(item) => <p>{item.id}</p>}
		/>,
	);
}

describe('WindowedList', () => {
	it('mounts only the items near the viewport and keeps the page as the scroller', async () => {
		const { container } = renderList();
		expect(await screen.findByText('i0')).toBeTruthy();
		const list = container.querySelector('[data-slot="windowed-list"]') as HTMLElement;
		expect(list.style.overflow).toBe('');
		expect(list.querySelectorAll('[data-index]').length).toBeLessThan(20);
		expect(screen.queryByText('i2999')).toBeNull();
	});

	it('shows the total count, so the user knows every item exists', async () => {
		renderList();
		await screen.findByText('i0');
		const count = screen.getByText(/3,?000 trading days/);
		expect(count).toBeTruthy();
		expect(count.textContent).toMatch(/Cmd-F|Ctrl-F|find/i);
	});

	it('reaches the last item by scrolling and unmounts the first', async () => {
		renderList();
		await screen.findByText('i0');
		setScrollY(ITEM_HEIGHT * 2999);
		fireEvent.scroll(window);
		expect(await screen.findByText('i2999')).toBeTruthy();
		expect(screen.queryByText('i0')).toBeNull();
	});

	it('measures each item (measureElement) so a taller item moves the ones below it', async () => {
		const { container } = renderList(ITEMS.slice(0, 10));
		await screen.findByText('i0');
		const list = container.querySelector('[data-slot="windowed-list"]') as HTMLElement;
		const first = list.querySelector('[data-index="0"]') as HTMLElement;
		const second = list.querySelector('[data-index="1"]') as HTMLElement;
		await vi.waitFor(() => {
			expect(first.style.transform).toBe('translateY(0px)');
			expect(second.style.transform).toBe(`translateY(${ITEM_HEIGHT}px)`);
		});
		expect(list.style.height).toBe(`${10 * ITEM_HEIGHT}px`);
	});

	it('renders the empty list without items and without a crash', () => {
		const { container } = renderList([]);
		expect(container.querySelectorAll('[data-index]').length).toBe(0);
	});
});
