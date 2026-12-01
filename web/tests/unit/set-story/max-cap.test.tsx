// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RecordCards } from '@/app/(dashboard)/set-story/_components/record-cards';
import {
	MAX_CAP_HINT,
	MaxCapValue,
	SstTailCells,
} from '@/app/(dashboard)/set-story/_components/sst-subrow';
import { buildSetStoryCsv, CSV_COLUMNS } from '@/app/(dashboard)/set-story/_lib/csv';
import { buildDayView } from '@/app/(dashboard)/set-story/_lib/view-model';
import { Table, TableBody, TableRow } from '@/components/ui/table';
import { chartById } from '@/config/charts';
import { maxCapOf } from '@/lib/max-cap';
import { type SstRecord, sstGroupedSchema, sstListSchema, sstRecordSchema } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';

/**
 * Max CAP (D25, D26): `max_cap` = the V of the row's {MaxCap +V} / {InV MaxCap +Vp} token,
 * `max_cap_cum` = the running sum toward 25p (17.5p on an InV row). Both null on every other row,
 * which renders a dash, never 0. V = 0 is a real 0.
 */
afterEach(cleanup);

const SYNTHETIC = join(process.cwd(), '..', 'contracts', 'fixtures', 'synthetic');
const hasSynthetic = existsSync(join(SYNTHETIC, 'INDEX.json'));
const synthetic = (path: string): unknown =>
	JSON.parse(readFileSync(join(SYNTHETIC, path), 'utf8'));

const wire = {
	id: 900001,
	timestamp: '2026-09-08T09:10:00+00:00',
	date: '2026-09-08',
	story_action: 'FrA1-nMR AC',
	type: 'FrA',
	detection_zone: 'Postzone',
	status: 'None',
	pips: 4.5,
	aq_num: 4.5,
	aq_type: 'FrA1',
	action: 'Action Close',
	glossary: ['{MaxCap +4.5}'],
};

function record(extra: Record<string, unknown> = {}): SstRecord {
	return sstRecordSchema.parse({ ...wire, ...extra });
}

describe('sst schema: max_cap and max_cap_cum', () => {
	it('keeps both numbers, 0 included', () => {
		expect(record({ max_cap: 4.5, max_cap_cum: 12 })).toMatchObject({
			max_cap: 4.5,
			max_cap_cum: 12,
		});
		expect(record({ max_cap: 0, max_cap_cum: 7.5 })).toMatchObject({
			max_cap: 0,
			max_cap_cum: 7.5,
		});
	});

	it('accepts the fields absent (v1 rows before migration 081) and explicit null', () => {
		expect(record().max_cap).toBeUndefined();
		expect(record().max_cap_cum).toBeUndefined();
		expect(maxCapOf(record())).toBeNull();
		expect(record({ max_cap: null, max_cap_cum: null })).toMatchObject({
			max_cap: null,
			max_cap_cum: null,
		});
	});

	it.skipIf(!hasSynthetic)('parses the synthetic v1 list and grouped Max CAP fixtures', () => {
		const list = sstListSchema.parse(synthetic('sst-v1/list__max-cap.json'));
		expect(list.data.length).toBe(list.count);
		expect(list.data.some((row) => row.max_cap === 0)).toBe(true);
		expect(list.data.some((row) => row.max_cap === null)).toBe(true);
		const grouped = sstGroupedSchema.parse(synthetic('sst-v1/grouped__max-cap.json'));
		expect(grouped.data.flatMap((group) => group.records).length).toBeGreaterThan(0);
	});
});

describe('maxCapOf', () => {
	it('is null when the row prints no Max CAP token', () => {
		expect(maxCapOf(record())).toBeNull();
	});

	it('gives V, the running sum and the CAP-01 goal 25p on a normal row', () => {
		expect(maxCapOf(record({ max_cap: 4.5, max_cap_cum: 12 }))).toEqual({
			value: 4.5,
			cumulative: 12,
			goal: 25,
		});
	});

	it('uses the CAP-02 goal 17.5p when story_action starts with InV', () => {
		expect(
			maxCapOf(
				record({
					story_action: 'InV FrA1-nMR AC',
					glossary: ['{InV MaxCap +2p}'],
					max_cap: 2,
					max_cap_cum: 9,
				}),
			),
		).toEqual({ value: 2, cumulative: 9, goal: 17.5 });
	});

	it('keeps V = 0 as a real 0', () => {
		expect(maxCapOf(record({ max_cap: 0, max_cap_cum: 7.5 }))?.value).toBe(0);
	});

	it('takes the goal from the glossary token first ({InV MaxCap ..} = 17.5p)', () => {
		expect(
			maxCapOf(
				record({
					story_action: 'FrA1-nMR AC',
					glossary: ['{InV MaxCap +2p}'],
					max_cap: 2,
					max_cap_cum: 2,
				}),
			)?.goal,
		).toBe(17.5);
		expect(
			maxCapOf(
				record({
					story_action: 'InV FrA1-nMR AC',
					glossary: ['{MaxCap +2}'],
					max_cap: 2,
					max_cap_cum: 2,
				}),
			)?.goal,
		).toBe(25);
	});

	it('keeps a running sum below V (fxbtc 25-26 Sep, 26 Sep 09:22 ET: V 22.8, Σ 0)', () => {
		expect(maxCapOf(record({ max_cap: 22.8, max_cap_cum: 0 }))).toEqual({
			value: 22.8,
			cumulative: 0,
			goal: 25,
		});
	});
});

describe('MaxCapValue', () => {
	it('renders V in mono tabular figures and Σ x / 25p next to it', () => {
		const { container } = render(
			<MaxCapValue record={record({ max_cap: 4.5, max_cap_cum: 12 })} />,
		);
		const v = container.querySelector('[data-slot="max-cap-value"]');
		expect(v?.textContent).toBe('4.5');
		expect(v?.className).toContain('font-mono');
		expect(v?.className).toContain('tabular-nums');
		expect(container.querySelector('[data-slot="max-cap-cum"]')?.textContent).toBe(
			'Σ 12 / 25p',
		);
	});

	it('shows Σ x / 17.5p on an InV row and 0 for V = 0', () => {
		const { container } = render(
			<MaxCapValue
				record={record({
					story_action: 'InV FrA2-nMR AC',
					glossary: ['{InV MaxCap +0}'],
					max_cap: 0,
					max_cap_cum: 17.5,
				})}
			/>,
		);
		expect(container.querySelector('[data-slot="max-cap-value"]')?.textContent).toBe('0');
		expect(container.querySelector('[data-slot="max-cap-cum"]')?.textContent).toBe(
			'Σ 17.5 / 17.5p',
		);
	});

	it('renders a dash (never 0) when both fields are null', () => {
		const { container } = render(<MaxCapValue record={record()} />);
		expect(container.textContent).toContain('—');
		expect(container.querySelector('[data-slot="max-cap-value"]')).toBeNull();
	});

	it('is the last cell of the sub-row', () => {
		const { container } = render(
			<Table>
				<TableBody>
					<TableRow>
						<SstTailCells record={record({ max_cap: 3, max_cap_cum: 7.5 })} />
					</TableRow>
				</TableBody>
			</Table>,
		);
		const cells = container.querySelectorAll('td');
		expect(cells[cells.length - 1].textContent).toBe('3Σ 7.5 / 25p');
	});

	it('explains V and Σ in the column hint', () => {
		expect(MAX_CAP_HINT).toContain('25p');
		expect(MAX_CAP_HINT).toContain('17.5p');
		expect(MAX_CAP_HINT).not.toContain('Not served yet');
	});
});

describe('Max CAP on cards and in the CSV export', () => {
	const charts = toSetStoryCharts(
		sstGroupedSchema.parse({
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: chartById('peth').sstPair,
					zone: 'Zone 1',
					status: 'None',
					count: 2,
					records: [
						{ ...wire, max_cap: 4.5, max_cap_cum: 4.5 },
						{ ...wire, id: 900002, story_action: 'ShadowVoid', glossary: [] },
					],
				},
			],
		}),
	);

	it('shows the Max CAP fact on the card (value + Σ, or a dash)', () => {
		const view = buildDayView({
			charts,
			day: '2026-09-08',
			filters: { q: '', statuses: [], chart: 'all' },
			hiddenCharts: [],
			dir: 'asc',
		});
		const { container } = render(
			<RecordCards rows={view.merged} showChart tint={false} compact={false} />,
		);
		const facts = Array.from(container.querySelectorAll('[data-slot="sst-card"]')).map((card) =>
			Array.from(card.querySelectorAll('dt'))
				.find((dt) => dt.textContent === 'Max CAP')
				?.nextElementSibling?.textContent?.trim(),
		);
		expect(facts).toContain('4.5Σ 4.5 / 25p');
		expect(facts.some((text) => text?.startsWith('—'))).toBe(true);
	});

	it('appends max_cap and max_cap_cum as the last two columns', () => {
		expect(CSV_COLUMNS.slice(-2)).toEqual(['max_cap', 'max_cap_cum']);
		const csv = buildSetStoryCsv(
			charts.map((entry) => ({ entry, records: entry.records })),
			'2026-09-08',
		);
		const [header, ...lines] = csv.trimEnd().split('\r\n');
		expect(header.endsWith(',max_cap,max_cap_cum')).toBe(true);
		const byId = (id: number) => lines.find((line) => line.includes(`,${id},`)) ?? '';
		expect(byId(900001).endsWith(',4.5,4.5')).toBe(true);
		expect(byId(900002).endsWith(',,')).toBe(true);
	});
});
