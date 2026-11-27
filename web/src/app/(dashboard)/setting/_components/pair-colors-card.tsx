'use client';

import { Button } from '@/components/ui/button';
import { CHARTS } from '@/config/charts';
import { DEFAULT_PAIR_HEX } from '@/lib/view-settings-schema';
import { useViewSettings } from '@/stores/view-settings';
import { SettingCard, SettingRow } from './setting-card';

/**
 * Six pair identity colours. A colour marks a pair, never pass or fail. The pick is validated as
 * #rrggbb in the store and applied through the `--pair-<chart>` CSS variables.
 */
export function PairColorsCard() {
	const pairColors = useViewSettings((state) => state.pairColors);
	const setPairColor = useViewSettings((state) => state.setPairColor);
	const resetPairColors = useViewSettings((state) => state.resetPairColors);
	return (
		<SettingCard
			title="Chart pair colors"
			description="One color per chart pair, used for row tints, chips, TelemetryDesk and the chart. Identity only, never pass or fail."
		>
			{CHARTS.map((chart) => {
				const custom = pairColors[chart.id];
				const value = custom ?? DEFAULT_PAIR_HEX[chart.id];
				return (
					<SettingRow
						key={chart.id}
						label={chart.label}
						hint={`${chart.venue} ${chart.asset}`}
						htmlFor={`pair-color-${chart.id}`}
					>
						<span className="font-mono text-xs text-muted-foreground tabular-nums">
							{custom ?? 'default'}
						</span>
						<input
							id={`pair-color-${chart.id}`}
							type="color"
							value={value}
							onChange={(event) => setPairColor(chart.id, event.target.value)}
							aria-label={`Color of ${chart.label}`}
							className="h-8 w-10 cursor-pointer rounded-md border border-border bg-card p-0.5"
						/>
					</SettingRow>
				);
			})}
			<div className="flex justify-end pt-3">
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={resetPairColors}
					disabled={CHARTS.every((chart) => pairColors[chart.id] === null)}
				>
					Reset colors to defaults
				</Button>
			</div>
		</SettingCard>
	);
}
