import { createLoader, parseAsStringLiteral } from 'nuqs/server';
import { PAGE_SIZE_OPTIONS } from '@/config/paging';
import { parseAsLimit, parseAsSearch, parseAsTradingDay } from '@/lib/nuqs/parsers';
import { QUOTE_TIMEZONES } from '@/types/crypto-test';

/**
 * URL state of /single-story/[chart]: `?q&from&to&limit&tz`. `from` / `to` are inclusive trading days
 * (D = [D-1 17:00Z, D 17:00Z)); `limit` = rows per page, one of 10 / 20 / 50 / 100; `tz` = display
 * timezone of the time column (newyork | mexico | rio, default newyork; the rows are New York wall-clock time, D16).
 */
export const SINGLE_STORY_DEFAULT_LIMIT = 20;
export const SINGLE_STORY_DEFAULT_TZ = 'newyork';

export const singleStorySearchParams = {
	q: parseAsSearch,
	from: parseAsTradingDay,
	to: parseAsTradingDay,
	limit: parseAsLimit(PAGE_SIZE_OPTIONS, SINGLE_STORY_DEFAULT_LIMIT),
	tz: parseAsStringLiteral(QUOTE_TIMEZONES).withDefault(SINGLE_STORY_DEFAULT_TZ),
};

export const singleStoryUrlOptions = { history: 'replace', shallow: true } as const;

export const loadSingleStorySearchParams = createLoader(singleStorySearchParams);
