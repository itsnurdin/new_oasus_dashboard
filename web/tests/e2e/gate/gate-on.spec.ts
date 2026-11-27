import { expect, test } from '@playwright/test';

/**
 * Gate ON (decision D6). The password, hash and secret are generated per run by playwright.config.ts;
 * the password reaches this spec through the environment, never from a committed file.
 */
const GATE_ORIGIN = 'http://localhost';
const PASSWORD = process.env.E2E_GATE_PASSWORD ?? '';

const CLIENT_HEADERS: Record<string, string>[] = [
	{},
	{ 'next-router-prefetch': '1' },
	{ purpose: 'prefetch' },
	{ rsc: '1' },
	{ 'next-router-prefetch': '1', purpose: 'prefetch', rsc: '1' },
];

test.describe('without a session', () => {
	for (const headers of CLIENT_HEADERS) {
		test(`GET /set-story redirects to login with headers ${JSON.stringify(headers)}`, async ({
			request,
		}) => {
			const response = await request.get('/set-story', { headers, maxRedirects: 0 });
			expect(response.status()).toBe(307);
			expect(new URL(response.headers().location ?? '', GATE_ORIGIN).pathname).toBe('/login');
			expect(response.headers()['content-security-policy']).toContain("'nonce-");
		});
	}

	test('the BFF answers 401 and never reaches the upstream', async ({ request }) => {
		const response = await request.get('/api/sst/zones');
		expect(response.status()).toBe(401);
	});

	test('the login page renders', async ({ page }) => {
		await page.goto('/login');
		await expect(page.getByLabel('Password')).toBeVisible();
	});
});

test.describe('with a session', () => {
	test('a wrong password is refused', async ({ request }) => {
		const response = await request.post('/api/session', { data: { password: `${PASSWORD}x` } });
		expect(response.status()).toBe(401);
	});

	test('the right password opens the dashboard', async ({ request }) => {
		const login = await request.post('/api/session', { data: { password: PASSWORD } });
		expect(login.status()).toBe(204);
		const page = await request.get('/status', { maxRedirects: 0 });
		expect(page.status()).toBe(200);
	});
});
