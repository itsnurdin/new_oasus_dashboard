import { AxiosError, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { parseWire } from '@/lib/api/parse';
import {
	assertLegacySuccess,
	ProblemError,
	problemFromResponse,
	toProblemError,
} from '@/lib/api/problem';

function axiosErrorWith(status: number, data: unknown): AxiosError {
	const response = { status, data, headers: {}, config: {}, statusText: '' } as AxiosResponse;
	return new AxiosError('failed', 'ERR_BAD_RESPONSE', undefined, undefined, response);
}

describe('toProblemError', () => {
	it('reads an RFC 9457 body', () => {
		const problem = toProblemError(
			axiosErrorWith(422, {
				type: 'urn:oasus:problem:malformed-request',
				title: 'The request is not valid',
				status: 422,
				detail: 'date_filter must be YYYY-MM-DD',
				errors: [{ detail: 'bad date', parameter: 'date_filter' }],
			}),
		);
		expect(problem.status).toBe(422);
		expect(problem.slug).toBe('malformed-request');
		expect(problem.violations).toEqual([{ detail: 'bad date', parameter: 'date_filter' }]);
	});

	it('turns a FastAPI success:false body into an upstream error without leaking its text', () => {
		const problem = problemFromResponse(200, {
			success: false,
			error: 'psycopg2 secret detail',
		});
		expect(problem.slug).toBe('upstream-error');
		expect(problem.status).toBe(502);
		expect(problem.detail).not.toContain('psycopg2');
	});

	it('reads a FastAPI 404 detail string', () => {
		const problem = problemFromResponse(404, { detail: 'Unknown pair: x' });
		expect(problem.status).toBe(404);
		expect(problem.detail).toBe('Unknown pair: x');
	});

	it('maps a network failure to status 0', () => {
		const problem = toProblemError(new AxiosError('Network Error', 'ERR_NETWORK'));
		expect(problem.status).toBe(0);
		expect(problem.title).toBe('Cannot reach the server');
	});

	it('passes a ProblemError through and wraps plain errors', () => {
		const original = new ProblemError({ status: 503 });
		expect(toProblemError(original)).toBe(original);
		expect(toProblemError(new Error('boom')).detail).toBe('boom');
		expect(toProblemError('weird').status).toBe(0);
	});
});

describe('boundary parsing', () => {
	it('throws on a legacy failure envelope and passes success bodies', () => {
		expect(() => assertLegacySuccess({ success: false })).toThrow(ProblemError);
		expect(assertLegacySuccess({ success: true, count: 0 })).toEqual({
			success: true,
			count: 0,
		});
	});

	it('rejects a payload that does not match the schema', () => {
		const schema = z.object({ success: z.literal(true), count: z.number() });
		expect(parseWire(schema, { success: true, count: 3 }, 'test')).toEqual({
			success: true,
			count: 3,
		});
		const original = console.error;
		console.error = () => {};
		try {
			expect(() => parseWire(schema, { success: true, count: 'x' }, 'test')).toThrow(
				ProblemError,
			);
		} finally {
			console.error = original;
		}
	});
});
