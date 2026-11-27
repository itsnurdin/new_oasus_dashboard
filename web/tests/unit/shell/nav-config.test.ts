import { describe, expect, it } from 'vitest';
import { activeNavItem, moreNav, primaryNav } from '@/components/layout/nav-config';

describe('nav config', () => {
	it('has exactly the five primary pages in order', () => {
		expect(primaryNav.map((item) => item.title)).toEqual([
			'Set Story',
			'Single Story',
			'TSP Log',
			'Chart',
			'Setting',
		]);
	});

	it('marks one active item, with prefix matching for single-story charts', () => {
		expect(activeNavItem('/set-story')?.title).toBe('Set Story');
		expect(activeNavItem('/single-story/fxeth')?.title).toBe('Single Story');
		expect(activeNavItem('/tsp-log')?.title).toBe('TSP Log');
		expect(activeNavItem('/setting')?.title).toBe('Setting');
		expect(activeNavItem('/status')).toBeUndefined();
	});

	it('keeps winners, crypto test and status reachable outside the primary nav', () => {
		expect(moreNav.map((item) => item.title)).toEqual(['Winners', 'Crypto Test', 'Status']);
		const primaryUrls = new Set(primaryNav.map((item) => item.url));
		expect(moreNav.some((item) => primaryUrls.has(item.url))).toBe(false);
	});
});
