'use client';

import { useTheme } from 'next-themes';
import { useState } from 'react';
import { PageHead } from '@/components/layout/page-head';
import { type ThemeChoice, toThemeChoice } from '@/components/layout/theme-choice';
import { PageShell } from '@/components/page-header';
import { Segmented } from '@/components/segmented/segmented';
import { Button } from '@/components/ui/button';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { usePairFilter } from '@/stores/pair-filter';
import { useViewSettings } from '@/stores/view-settings';
import { BasisCard } from './_components/basis-card';
import { PairColorsCard } from './_components/pair-colors-card';
import { SettingCard, SettingRow } from './_components/setting-card';
import { Switch } from './_components/switch';

const THEME_OPTIONS = [
	{ value: 'light', label: 'Light' },
	{ value: 'dark', label: 'Dark' },
	{ value: 'system', label: 'Auto' },
] as const satisfies readonly { value: ThemeChoice; label: string }[];

/** Setting: theme, density, Set Story behaviour, pair colors, filter reset and the time basis. */
export function SettingClient() {
	const settings = useViewSettings();
	const { theme, setTheme } = useTheme();
	const isHydrated = useIsHydrated();
	const [resetDone, setResetDone] = useState(false);

	function resetFilters() {
		usePairFilter.getState().showAll();
		setResetDone(true);
	}

	return (
		<PageShell>
			<PageHead
				title="Setting"
				info="Theme, table density, pair colors and default behavior. Saved in this browser."
				range={false}
			/>
			<div className="grid gap-4 md:grid-cols-2">
				<PairColorsCard />
				<div className="flex flex-col gap-4">
					<SettingCard title="Appearance and workspace">
						<SettingRow label="Color theme" hint="Light, dark, or follow the system">
							<Segmented
								label="Color theme"
								value={isHydrated ? toThemeChoice(theme) : 'system'}
								options={THEME_OPTIONS}
								onChange={setTheme}
							/>
						</SettingRow>
						<SettingRow
							label="Compact table density"
							hint="Reduces row height in every table"
							htmlFor="set-density"
						>
							<Switch
								id="set-density"
								label="Compact table density"
								checked={settings.density === 'compact'}
								onChange={(on) =>
									settings.set({ density: on ? 'compact' : 'comfortable' })
								}
							/>
						</SettingRow>
						<SettingRow
							label="Reset active filters"
							hint="Shows all six pairs again. Search and date filters live in each page URL."
						>
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={resetFilters}
							>
								Reset Filters
							</Button>
						</SettingRow>
						<p role="status" className="text-xs text-muted-foreground">
							{resetDone ? 'Pair filter reset: all six pairs are shown.' : ''}
						</p>
					</SettingCard>
					<SettingCard title="Set Story and tables">
						<SettingRow
							label="Auto-expand all dropdowns"
							hint="Every chart group opens again whenever the date range changes"
							htmlFor="set-autoexpand"
						>
							<Switch
								id="set-autoexpand"
								label="Auto-expand all dropdowns"
								checked={settings.autoExpand}
								onChange={(on) => settings.set({ autoExpand: on })}
							/>
						</SettingRow>
						<SettingRow
							label="Grey out rows not in Prezone yet"
							hint="Tint only. Greyed rows stay listed and tagged. Postzone rows are never grey."
							htmlFor="set-grey"
						>
							<Switch
								id="set-grey"
								label="Grey out rows not in Prezone yet"
								checked={settings.greyNotInPrezone}
								onChange={(on) => settings.set({ greyNotInPrezone: on })}
							/>
						</SettingRow>
						<SettingRow
							label="Default mode"
							hint="By chart, or all charts merged by time"
						>
							<Segmented
								label="Default mode"
								value={settings.defaultMode}
								options={[
									{ value: 'chart', label: 'By chart' },
									{ value: 'merge', label: 'Merged' },
								]}
								onChange={(defaultMode) => settings.set({ defaultMode })}
							/>
						</SettingRow>
						<SettingRow label="Default layout" hint="Audit table or story cards">
							<Segmented
								label="Default layout"
								value={settings.defaultLayout}
								options={[
									{ value: 'table', label: 'Table' },
									{ value: 'cards', label: 'Cards' },
								]}
								onChange={(defaultLayout) => settings.set({ defaultLayout })}
							/>
						</SettingRow>
						<div className="flex justify-end pt-3">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={settings.reset}
							>
								Restore all defaults
							</Button>
						</div>
					</SettingCard>
				</div>
			</div>
			<BasisCard />
		</PageShell>
	);
}
