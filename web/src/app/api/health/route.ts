import { NextResponse } from 'next/server';

/**
 * Liveness of the web container only (Docker HEALTHCHECK). It does not call the upstream: a down
 * data service must not restart the web container. Upstream readiness is shown in the UI instead.
 */
export const dynamic = 'force-dynamic';

export function GET() {
	return NextResponse.json(
		{ status: 'ok', service: 'web' },
		{ headers: { 'Cache-Control': 'no-store' } },
	);
}
