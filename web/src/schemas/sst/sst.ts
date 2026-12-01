import { z } from 'zod';

/**
 * Wire schemas for the sst v1 endpoints (FastAPI-compatible). Parsed at the service boundary;
 * components only see the inferred types. Keys stay snake_case as on the wire.
 *
 * An sst row is the 13 domain columns (timestamp, date, pair, story_action, type, zone,
 * detection_zone, status, pips, aq_num, aq_type, action, glossary) plus `id` (and `created_at` on
 * the flat list), plus the optional Max CAP pair `max_cap` / `max_cap_cum` (D25, D26). Text
 * columns are nullable on the wire and are kept verbatim; `glossary` is always an array (null is
 * normalised to []).
 */
const text = z
	.string()
	.nullable()
	.optional()
	.transform((value) => value ?? null);
const number = z
	.number()
	.nullable()
	.optional()
	.transform((value) => value ?? null);

/**
 * Nothing hide: a glossary item that is not a string is kept as its JSON text instead of failing
 * the whole payload (which would hide every record of the day behind an error state).
 */
function glossaryItemText(item: unknown): string {
	return typeof item === 'string' ? item : (JSON.stringify(item) ?? String(item));
}

export const sstRecordSchema = z.object({
	id: z.number().int(),
	// An unparseable or empty timestamp still renders: group-by-minute gives it its own raw row.
	timestamp: z.string(),
	date: z.string().min(1),
	story_action: text,
	type: text,
	detection_zone: text,
	// Only list / v2 rows carry the stored zone; '' marks the legacy id 55 (D10). Absent on v1 grouped records.
	zone: z.string().nullable().optional(),
	status: text,
	pips: number,
	aq_num: number,
	aq_type: text,
	action: text,
	// Max CAP (D25, D26): set only on the rows that print {MaxCap +V} / {InV MaxCap +Vp}; absent
	// (servers before migration 081) and null both mean "no Max CAP on this row". 0 is a real 0.
	max_cap: z.number().nullable().optional(),
	max_cap_cum: z.number().nullable().optional(),
	glossary: z
		.array(z.unknown())
		.nullable()
		.optional()
		.transform((value) => (value ?? []).map(glossaryItemText)),
});

export const sstRowSchema = sstRecordSchema.extend({
	pair: z.string().min(1),
	zone: z.string(),
	created_at: text,
});

export const sstListSchema = z.object({
	success: z.literal(true),
	count: z.number().int().nonnegative(),
	data: z.array(sstRowSchema),
});

export const sstPairGroupSchema = z.object({
	pair: z.string().min(1),
	zone: z.string().nullable().optional(),
	records: z.array(sstRecordSchema),
	status: z.string().nullable(),
	count: z.number().int().nonnegative(),
});

export const sstGroupedSchema = z.object({
	success: z.literal(true),
	pairs_count: z.number().int().nonnegative(),
	data: z.array(sstPairGroupSchema),
});

export const sstZonesSchema = z.object({
	success: z.literal(true),
	zones: z.array(z.object({ zone: z.string(), count: z.number().int().nonnegative() })),
});

export const sstDatesSchema = z.object({
	success: z.literal(true),
	dates: z.array(z.string()),
});

export type SstRecord = z.infer<typeof sstRecordSchema>;
export type SstRow = z.infer<typeof sstRowSchema>;
export type SstList = z.infer<typeof sstListSchema>;
export type SstPairGroup = z.infer<typeof sstPairGroupSchema>;
export type SstGrouped = z.infer<typeof sstGroupedSchema>;
export type SstZones = z.infer<typeof sstZonesSchema>;
export type SstDates = z.infer<typeof sstDatesSchema>;
