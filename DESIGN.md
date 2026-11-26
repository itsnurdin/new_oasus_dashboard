# Design system

Token-driven design derived from measurements of the shipped CSS of ciora.id (decision D1, 2026-11-26). Only token
values and layout patterns are used: no logo, no copy, no brand name, no assets. The mechanism comes from the reference
frontend: `web/src/app/_css/tokens.css` (`:root` light, `.dark`) + `@theme inline` map in `globals.css` + semantic
utility classes + `next-themes`. Changing the look later means changing `tokens.css` only.

## 1. Principles

- Neutral grey shell (chroma 0) with one hot orange accent. The accent marks selection, focus and the primary series
  only. It never encodes profit, loss, pass or fail.
- Flat surfaces with hairline borders (`border-border/80`, `/20`, `/15`). Shadows are soft and small.
- Soft-black dark mode (background about #111, card about #1c1c1c). The theme follows the OS (`defaultTheme="system"`,
  `attribute="class"`, `.dark` on `<html>`), with a manual light / dark / system cycle in the header.
- Dense UI: `text-xs` (12 px) is the workhorse, nav text 13 px, table headers 10 px.
- Pills and rounded corners: radius 14 px base; buttons, tabs, badges and inputs are pills or `rounded-xl`.
- Glass only on sticky bars (`bg-card/95 backdrop-blur-md`). Orange glow only on hover of featured cards.
- Numbers in JetBrains Mono with `tabular-nums`.

## 2. Tokens (`web/src/app/_css/tokens.css`)

Colours are oklch. `/* inferred */` values are not measured on the source site and are tunable.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--background` | `oklch(0.968 0.003 247)` | `oklch(0.1776 0 0)` | page |
| `--foreground` | `oklch(0.12 0 0)` | `oklch(0.9846 0.0017 247.839)` | ink |
| `--card` / `--popover` | `oklch(1 0 0)` | `oklch(0.2264 0 0)` | surfaces |
| `--primary` / `--ring` | `oklch(0.7163 0.1706 53.4464)` | `oklch(0.7128 0.1739 53.575)` | orange accent, focus ring |
| `--primary-foreground` | `oklch(1 0 0)` | `oklch(1 0 0)` | text on primary |
| `--secondary` | `oklch(0.94 0.005 261)` | `oklch(0.3052 0 0)` | secondary buttons |
| `--muted` | `oklch(0.95 0 0)` | `oklch(0.2686 0 0)` | inputs, tab lists |
| `--muted-foreground` | `oklch(0.48 0 0)` | `oklch(0.7118 0.0129 286.067)` | second ink tier |
| `--accent` | `oklch(0.95 0 0)` | `oklch(0.2686 0 0)` | hover rows (adapted: neutral, not orange) |
| `--border` / `--input` | `oklch(0.91 0 0)` | `oklch(0.23 0 0)` / `oklch(0.25 0 0)` | hairlines |
| `--destructive` | `oklch(0.5653 0.2133 27.5428)` | `oklch(0.6368 0.2078 25.3313)` | fail, errors, negative AQ |
| `--success` | `oklch(0.596 0.145 163.225)` inferred | `oklch(0.765 0.177 163.223)` inferred | pass, positive AQ, `#tSP-N` |
| `--warning` | `oklch(0.666 0.179 58.318)` inferred | `oklch(0.828 0.189 84.429)` inferred | `#dePrio` |
| `--info` | `oklch(0.546 0.245 262.881)` inferred | `oklch(0.707 0.165 254.624)` inferred | `#iSP`, `xPip` |
| `--violet` | `oklch(0.541 0.281 293.009)` inferred | `oklch(0.702 0.183 293.541)` inferred | `#isoeGVA` |
| `--chart-1..5` | measured | measured | chart series (chart-1 = primary) |
| `--sidebar*` | white / transparent border | card / transparent border | sidebar |
| `--shadow-2xs..lg` | measured | measured | elevation |
| `--glow-primary` | `0 0 24px rgb(249 115 22 / 0.35)` | `0 0 28px rgb(249 115 22 / 0.40)` | featured hover only |
| `--radius` | `0.875rem` | | sm 10, md 12, lg 14, xl 18 px |

The full measured file is the source for `tokens.css`; the web scaffold copies it verbatim. A unit test
(`web/tests/unit/app/_css/tokens.test.ts`, pattern from the reference) asserts WCAG AA 4.5:1 for every
foreground / background pair used for text, in both themes.

## 3. Type

- Sans and display: **Geom** (variable 300-900, OFL), display weight 800, body letter-spacing `.02em`.
- Mono: **JetBrains Mono** (OFL) for numbers, timestamps, tokens and ids.
- Fonts are vendored woff2 loaded with `next/font/local` (no runtime Google egress; reference pattern).
- Scale: 10 px (table head, section labels, uppercase allowed only for these chrome labels), 12 px body, 13 px nav,
  14 px controls, 20 px h3, display 800 weight for page titles.

## 4. Layout

- Sidebar 248 px, `bg-sidebar`, no right border. Section labels 10 px uppercase `tracking-wider`
  `text-muted-foreground/70`. Nav item `rounded-lg px-2.5 py-1.5 text-[13px] font-medium` with a 28 px tinted icon
  tile; active item `bg-sidebar-accent font-semibold`.
- Top bar `sticky top-0 min-h-16 border-b border-border/20 bg-card/95 backdrop-blur-md px-4 sm:px-5`: sidebar toggle,
  breadcrumb (`text-xs` muted), pill segmented links (`rounded-full h-8 px-3.5 text-xs`, active = primary), UTC clock,
  theme cycle.
- Page shell `flex flex-1 flex-col gap-6 p-6`, `p-4` under 640 px (16 px phone gutter). No horizontal page scroll; wide
  tables scroll inside their card.
- Touch targets 44 px under `pointer: coarse`.

## 5. Components

| Component | Spec |
|---|---|
| Card | `rounded-2xl border border-border/80 bg-card p-4 shadow-2xs`, `hover:border-primary/50` only when clickable |
| Button | pill `h-8`/`h-9 rounded-full px-3.5 text-xs font-semibold shadow-xs`; focus `ring-2 ring-ring ring-offset-2`; press `active:scale-[0.98]` |
| Input | `h-9 rounded-xl border-0 bg-muted px-3 text-xs`, `focus-visible:ring-1 ring-primary/40` |
| Tabs | list `rounded-xl border border-border/20 bg-muted/40 p-1`; active trigger `bg-background shadow-sm` |
| Status pill | `rounded-full px-2 py-0.5 text-[10px] font-semibold`, fill `color-mix(currentColor 15%)` of its role token |
| Table | body `text-xs`, rows `border-b border-border/15`, header bar muted tint, header text 10 px uppercase `tracking-wider`, numbers right-aligned mono `tabular-nums` |
| Chart | Recharts area 280 px, gradient fill .2 -> 0, 2 px stroke, dashed grid `3 4`, no axis lines |

Trading components (detail in the blueprint section 6.3 and `.claude/rules/design-tokens.md`):

| Component | Rule |
|---|---|
| `ChartBadge` | mono initials tile + chart id; order from `config/charts.ts`; optional muted venue caption |
| `TradingDayPicker` | combobox; label `7-8 Sep · 2026-09-08 · 58 rows`; only days with data enabled; latest default; URL `?day=` |
| `ZoneTabs` | counts from the zones payload; hides zone `''` |
| `SetStoryChartGroup` | card per chart: badge, row count, pair status, collapse; empty chart = hatch strip + "No data for 7-8 Sep" |
| `SstRow` / `SstSubRow` | one row per UTC minute (date + PreZone/PostZone chip), one sub-row per record with all fields; header `fxeth · 7-8 Sep · 2026-09-08 02:55 UTC`; sort `timestamp ASC, id ASC` |
| `TokenPill` | story_action verbatim, mono `text-[11px]`; roles: `#Set=N` primary text, `xPip` info, else muted |
| `GlossaryLine` | parses `<pass\|fail> <ACTION> - {tag}` for styling only: verdict success/destructive, ACTION in foreground, `{tag}` muted outline pill; unparseable text raw with a "raw" marker |
| `StatusBadge` | one badge per token: `#tSP-N` success, `eGVA #tSP-N` primary, `#isoeGVA` violet, `#dePrio` warning, `#iSP` info, `None` muted; anything else "legacy" outline with full text in a tooltip |
| `AqNum` | mono `tabular-nums`; `+x` success, `-x` destructive; null `—` |

## 6. Motion

- Default 150 ms `cubic-bezier(.4,0,.2,1)`; hover lift `-translate-y-0.5` on clickable cards only; press scale .98.
- Transform and opacity only, under 300 ms; honour `prefers-reduced-motion` (no lift, no scale).

## 7. Rules (machine-checked where possible)

1. Semantic tokens only: no raw Tailwind palette colours (`bg-emerald-500`), no hex in components, no `dark:` variant.
2. Never apply `uppercase`, `lowercase` or `capitalize` to `story_action`, `status`, `glossary`, chart ids or pair names.
   A standards test greps the token components.
3. Orange is never a P&L or pass/fail colour.
4. Two ink tiers only: `foreground` and `muted-foreground`.
5. `gap-*` not `space-*`; `size-*` for squares; `cn()` for class merging.
6. Every icon button has an `aria-label`; focus is always visible.
