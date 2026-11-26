import { isAxiosError } from 'axios';
import { isProblemSlug, PROBLEM_TYPE_BASE, PROBLEMS, type ProblemSlug } from '@/config/problems';

/**
 * Client-side RFC 9457 error model (adapted from the reference `lib/api/problem.ts`).
 * Every failure that reaches a component is a ProblemError: an axios error, a problem+json body,
 * a FastAPI `{ success: false, error }` envelope (interim upstream, which answers HTTP 200 on
 * failure), a FastAPI `{ detail }` 4xx body, or a plain Error.
 */
export interface ProblemViolation {
	detail: string;
	pointer?: string;
	parameter?: string;
}

export interface ProblemInit {
	status: number;
	slug?: ProblemSlug | 'unknown';
	title?: string;
	detail?: string;
	instance?: string;
	violations?: ProblemViolation[];
}

const FALLBACK_TITLE = 'Something went wrong';
const UNREACHABLE_TITLE = 'Cannot reach the server';
const UNREACHABLE_DETAIL = 'Check your connection and try again.';
const UNEXPECTED_DETAIL = 'The server sent an answer this page cannot read.';
const INSTANCE_PREFIX = 'urn:uuid:';
/** HTTP status reported for an upstream `success:false` envelope that arrived as HTTP 200. */
export const LEGACY_FAILURE_STATUS = 502;

export class ProblemError extends Error {
	readonly status: number;
	readonly type: string;
	readonly slug: ProblemSlug | 'unknown';
	readonly title: string;
	readonly detail: string;
	readonly instance?: string;
	readonly violations: ProblemViolation[];

	constructor(init: ProblemInit) {
		const slug = init.slug ?? 'unknown';
		const title = init.title ?? (slug === 'unknown' ? FALLBACK_TITLE : PROBLEMS[slug].title);
		const detail = init.detail ?? '';
		super(detail || title);
		this.name = 'ProblemError';
		this.status = init.status;
		this.slug = slug;
		this.type = slug === 'unknown' ? 'about:blank' : `${PROBLEM_TYPE_BASE}${slug}`;
		this.title = title;
		this.detail = detail;
		this.instance = init.instance;
		this.violations = init.violations ?? [];
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function slugFromType(type: unknown): ProblemSlug | 'unknown' {
	if (typeof type !== 'string' || !type.startsWith(PROBLEM_TYPE_BASE)) return 'unknown';
	const slug = type.slice(PROBLEM_TYPE_BASE.length);
	return isProblemSlug(slug) ? slug : 'unknown';
}

function parseViolations(value: unknown): ProblemViolation[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((item) => {
		if (!isRecord(item) || typeof item.detail !== 'string') return [];
		const violation: ProblemViolation = { detail: item.detail };
		if (typeof item.pointer === 'string') violation.pointer = item.pointer;
		if (typeof item.parameter === 'string') violation.parameter = item.parameter;
		return [violation];
	});
}

function isProblemBody(body: unknown): body is Record<string, unknown> {
	return isRecord(body) && typeof body.type === 'string' && typeof body.title === 'string';
}

/** FastAPI v1 failure envelope: `{ success: false, error?: string, message?: string }`. */
export function isLegacyFailure(body: unknown): body is Record<string, unknown> {
	return isRecord(body) && body.success === false;
}

function fromProblemBody(body: Record<string, unknown>, fallbackStatus: number): ProblemError {
	return new ProblemError({
		status: typeof body.status === 'number' ? body.status : fallbackStatus,
		slug: slugFromType(body.type),
		title: body.title as string,
		detail: typeof body.detail === 'string' ? body.detail : undefined,
		instance: typeof body.instance === 'string' ? body.instance : undefined,
		violations: parseViolations(body.errors),
	});
}

function fromLegacyFailure(_body: Record<string, unknown>, status: number): ProblemError {
	// The upstream text may contain a raw driver message; show a fixed detail, keep the text out of the UI.
	return new ProblemError({
		status: status >= 400 ? status : LEGACY_FAILURE_STATUS,
		slug: 'upstream-error',
		detail: 'The data service could not answer this request. Try again later.',
	});
}

function fromFastApiDetail(body: Record<string, unknown>, status: number): ProblemError | null {
	if (typeof body.detail === 'string') return new ProblemError({ status, detail: body.detail });
	if (Array.isArray(body.detail)) {
		const violations = parseViolations(
			body.detail.map((item) =>
				isRecord(item) ? { detail: String(item.msg ?? 'Invalid value') } : item,
			),
		);
		return new ProblemError({ status, slug: 'malformed-request', violations });
	}
	return null;
}

export function problemFromResponse(status: number, body: unknown): ProblemError {
	if (isProblemBody(body)) return fromProblemBody(body, status);
	if (isLegacyFailure(body)) return fromLegacyFailure(body, status);
	if (isRecord(body)) {
		const fromDetail = fromFastApiDetail(body, status);
		if (fromDetail) return fromDetail;
	}
	return new ProblemError({ status, detail: UNEXPECTED_DETAIL });
}

export function toProblemError(error: unknown): ProblemError {
	if (error instanceof ProblemError) return error;
	if (isAxiosError(error)) {
		const response = error.response;
		if (!response) {
			return new ProblemError({
				status: 0,
				title: UNREACHABLE_TITLE,
				detail: UNREACHABLE_DETAIL,
			});
		}
		return problemFromResponse(response.status, response.data);
	}
	if (isProblemBody(error)) return fromProblemBody(error, 0);
	if (isLegacyFailure(error)) return fromLegacyFailure(error, 0);
	if (error instanceof Error) return new ProblemError({ status: 0, detail: error.message });
	return new ProblemError({ status: 0 });
}

/**
 * Throws a ProblemError when a 200 body is a FastAPI failure envelope; returns the body otherwise.
 * Every service mapper calls this before parsing (interim upstream only).
 */
export function assertLegacySuccess<T>(body: T): T {
	if (isLegacyFailure(body)) throw fromLegacyFailure(body, 200);
	return body;
}

export function isNotFound(error: unknown): boolean {
	return toProblemError(error).status === 404;
}

export function problemReference(error: ProblemError): string | undefined {
	const instance = error.instance;
	if (!instance) return undefined;
	return instance.startsWith(INSTANCE_PREFIX) ? instance.slice(INSTANCE_PREFIX.length) : instance;
}
