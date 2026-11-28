// Raw requests for the edge checks: the Host header, SNI and every header are under our control (no browser, no redirects).
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

/** One request, no redirect following. `tls` skips verification on purpose: the CA is a throwaway local one. */
export function raw({ scheme = 'https', port, method = 'GET', path = '/', headers = {}, body, servername = 'localhost' }) {
	return new Promise((resolve, reject) => {
		const options = { host: '127.0.0.1', port, method, path, headers: { Host: 'localhost', ...headers }, timeout: 8000 };
		const req =
			scheme === 'https'
				? httpsRequest({ ...options, rejectUnauthorized: false, servername })
				: httpRequest(options);
		req.on('response', (res) => {
			let text = '';
			res.setEncoding('utf8');
			res.on('data', (chunk) => { text += chunk; });
			res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, text }));
		});
		req.on('timeout', () => req.destroy(new Error('timeout')));
		req.on('error', reject);
		if (body !== undefined) req.write(body);
		req.end();
	});
}

export const loginBody = (password) => JSON.stringify({ password });
export const JSON_HEADERS = { 'Content-Type': 'application/json' };
