import type { SstZones } from '@/schemas/sst';

/** Result of the upstream readiness probe (/sst/zones through the BFF). */
export interface UpstreamStatus {
	readonly reachable: true;
	readonly latencyMs: number;
	readonly zones: SstZones['zones'];
}
