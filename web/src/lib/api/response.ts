import { NextResponse } from 'next/server';
import { PROBLEM_TYPE_BASE, PROBLEMS, type ProblemSlug } from '@/config/problems';

/** Builds an RFC 9457 `application/problem+json` response from the BFF. */
export function problemResponse(
	slug: ProblemSlug,
	status: number,
	detail: string,
	headers?: Record<string, string>,
): NextResponse {
	const body = {
		type: `${PROBLEM_TYPE_BASE}${slug}`,
		title: PROBLEMS[slug].title,
		status,
		detail,
	};
	return new NextResponse(JSON.stringify(body), {
		status,
		headers: {
			'Content-Type': 'application/problem+json',
			'Cache-Control': 'no-store',
			...headers,
		},
	});
}
