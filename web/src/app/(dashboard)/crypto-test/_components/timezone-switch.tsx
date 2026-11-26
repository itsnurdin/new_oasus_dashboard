'use client';

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { QuoteTimezone } from '@/routes';
import { QUOTE_TIMEZONES } from '@/services/crypto-test/types';

function isQuoteTimezone(value: unknown): value is QuoteTimezone {
	return QUOTE_TIMEZONES.some((tz) => tz === value);
}

/** newyork / mexico / rio switch; the values render as the upstream names them. */
export function TimezoneSwitch({
	value,
	onChange,
}: {
	value: QuoteTimezone;
	onChange: (tz: QuoteTimezone) => void;
}) {
	return (
		<ToggleGroup
			aria-label="Timezone"
			value={[value]}
			onValueChange={(values) => {
				const next = values[0];
				if (isQuoteTimezone(next)) onChange(next);
			}}
		>
			{QUOTE_TIMEZONES.map((tz) => (
				<ToggleGroupItem key={tz} value={tz} className="font-mono">
					{tz}
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	);
}
