import type { AxiosInstance } from 'axios';
import { parseWire } from '@/lib/api/parse';
import { routes } from '@/routes';
import { sstZonesSchema } from '@/schemas/sst';
import type { UpstreamStatus } from '@/types/system';

/**
 * Transport-agnostic upstream probe: the cheapest real read (`/sst/zones`). The browser hook passes
 * `axiosClient`, the server prefetch `axiosServer`.
 */
export async function requestUpstreamStatus(http: AxiosInstance): Promise<UpstreamStatus> {
	const started = performance.now();
	const response = await http.get<unknown>(routes.api.sst.zones);
	const body = parseWire(sstZonesSchema, response.data, 'sst zones');
	return {
		reachable: true,
		latencyMs: Math.round(performance.now() - started),
		zones: body.zones,
	};
}
