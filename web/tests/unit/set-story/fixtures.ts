import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Golden fixtures captured read-only from the live FastAPI (`contracts/fixtures/v1`, relative to
 * web/). Tests that need them are skipped when the folder is absent (e.g. a web-only checkout).
 */
export const FIXTURE_ROOT = join(process.cwd(), '..', 'contracts', 'fixtures', 'v1');
export const hasFixtures = existsSync(join(FIXTURE_ROOT, 'sst-grouped'));

export function readFixture(relativePath: string): unknown {
	return JSON.parse(readFileSync(join(FIXTURE_ROOT, relativePath), 'utf8'));
}

const GROUPED_FILE = /^date_filter_(\d{4}-\d{2}-\d{2})__zone_Zone-1\.json$/;

/** Every per-day grouped fixture of Zone 1 as [day, file path]. */
export function groupedDayFixtures(): [string, string][] {
	if (!hasFixtures) return [];
	return readdirSync(join(FIXTURE_ROOT, 'sst-grouped')).flatMap((name) => {
		const match = GROUPED_FILE.exec(name);
		return match ? [[match[1], `sst-grouped/${name}`] as [string, string]] : [];
	});
}
