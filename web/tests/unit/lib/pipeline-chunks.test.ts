import { describe, expect, it } from 'vitest';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { PIPELINE_CHUNK_DAYS, pipelineChunksOf } from '@/lib/pipeline-chunks';

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

describe('pipelineChunksOf: fixed calendar chunks so a long range never hits the per-chart row limit (D44)', () => {
	it('covers the span with contiguous, disjoint, aligned chunks of PIPELINE_CHUNK_DAYS dates', () => {
		const chunks = pipelineChunksOf({ from: '2026-10-11', to: '2026-10-19' });
		expect(chunks.length).toBeGreaterThanOrEqual(2);
		expect(chunks[0].from <= '2026-10-11').toBe(true);
		expect(chunks[chunks.length - 1].to >= '2026-10-19').toBe(true);
		for (const [index, chunk] of chunks.entries()) {
			expect(dayNumber(chunk.to) - dayNumber(chunk.from) + 1).toBe(PIPELINE_CHUNK_DAYS);
			expect(dayNumber(chunk.from) % PIPELINE_CHUNK_DAYS).toBe(0);
			if (index > 0) expect(dayNumber(chunk.from)).toBe(dayNumber(chunks[index - 1].to) + 1);
		}
	});

	it('gives the same chunk to the same date whatever span asks for it (shared query keys, one request)', () => {
		const wide = pipelineChunksOf({ from: '2026-10-01', to: '2026-10-31' });
		const narrow = pipelineChunksOf({ from: '2026-10-16', to: '2026-10-17' });
		for (const chunk of narrow) expect(wide).toContainEqual(chunk);
	});

	it('keeps one chunk under the pipeline limit at 166 rows per chart per trading day', () => {
		expect(PIPELINE_CHUNK_DAYS * 166).toBeLessThan(PIPELINE_MAX_LIMIT);
	});

	it('returns one chunk for a span inside one aligned block, and none for an inverted span', () => {
		const [first] = pipelineChunksOf({ from: '2026-10-11', to: '2026-10-11' });
		expect(pipelineChunksOf({ from: first.from, to: first.to })).toEqual([first]);
		expect(pipelineChunksOf({ from: '2026-10-19', to: '2026-10-11' })).toEqual([]);
	});
});
