import type { NextRequest } from 'next/server';
import { proxyRequest } from '@/lib/api/proxy';

type RouteContext = { params: Promise<{ path: string[] }> };

async function handle(req: NextRequest, context: RouteContext) {
	const { path } = await context.params;
	return proxyRequest(req, path);
}

// Every method lands in the proxy, which forwards only GET/HEAD (read-only dashboard).
export const GET = handle;
export const HEAD = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
