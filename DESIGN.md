# Design system

Token-driven design derived from measurements of the shipped CSS of ciora.id (decision D1, 2026-11-26). Only token
values and layout patterns are used: no logo, no copy, no brand name, no assets. The mechanism comes from the reference
frontend: `web/src/app/_css/tokens.css` (`:root` light, `.dark`) + `@theme inline` map in `globals.css` + semantic
utility classes + `next-themes`. Changing the look later means changing `tokens.css` only.

## 1. Principles

Hybrid design system (D21, [ADR 0007](docs/adr/0007-hybrid-design-system.md), amends ADR 0005): the layout and
interaction model come from the user's v13 mockup (single top bar, no sidebar, no bottom dock; left-aligned KPI tiles
without corner icon badges, D22); the colours stay the neutral grey + orange tokens below. Section 4 describes the
top-bar layout; the `--sidebar-*` tokens remain only as token names (ADR 0005) and no left sidebar is rendered.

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

`tokens.css` is the single source of values; this section mirrors it exactly. Colours are `oklch(l c h)` triples (the
contrast test parses only plain triples). Marks: **measured** = taken from the ciora.id CSS; **inferred** = not on the
source site, tunable; **adapted** = deliberately different from the measurement (reason in the last column). The file is
NOT a verbatim copy of the measured CSS: do not "restore" an adapted value without running the contrast test.

### 2.1 Colour tokens

| Token | Light | Dark | Mark / reason |
|---|---|---|---|
| `--background` | `oklch(0.968 0.003 247)` | `oklch(0.1776 0 0)` | measured |
| `--foreground` | `oklch(0.12 0 0)` | `oklch(0.9846 0.0017 247.839)` | measured |
| `--card`, `--popover` | `oklch(1 0 0)` | `oklch(0.2264 0 0)` | measured |
| `--card-foreground`, `--popover-foreground` | `oklch(0.12 0 0)` | `oklch(0.9846 0.0017 247.839)` | measured |
| `--primary` | `oklch(0.7163 0.1706 53.4464)` | `oklch(0.7128 0.1739 53.575)` | measured (orange) |
| `--primary-foreground` | `oklch(0.145 0 0)` | `oklch(0.145 0 0)` | **adapted**: measured white on orange is about 2.8:1 and fails WCAG AA (4.5:1) and the 3:1 large-text rule; near-black clears it |
| `--secondary` | `oklch(0.94 0.005 261)` | `oklch(0.3052 0 0)` | measured |
| `--secondary-foreground` | `oklch(0.15 0 0)` | `oklch(1 0 0)` | measured |
| `--muted` | `oklch(0.95 0 0)` | `oklch(0.2686 0 0)` | measured |
| `--muted-foreground` | `oklch(0.48 0 0)` | `oklch(0.7118 0.0129 286.067)` | measured |
| `--accent` | `oklch(0.95 0 0)` | `oklch(0.2686 0 0)` | **adapted**: the site sets accent = primary; a neutral accent keeps shadcn hover states readable and keeps orange for selection and focus only |
| `--accent-foreground` | `oklch(0.12 0 0)` | `oklch(0.9846 0.0017 247.839)` | follows the neutral accent |
| `--destructive` | `oklch(0.49 0.2 27.518)` | `oklch(0.72 0.17 22.216)` | **adapted**: measured 0.5653 (light) and 0.6368 (dark) fall below AA on their /15 pill tint |
| `--destructive-foreground` | `oklch(1 0 0)` | `oklch(1 0 0)` | added |
| `--border`, `--input` | `oklch(0.91 0 0)` | `oklch(0.3 0 0)` | dark **adapted**: measured 0.23 is invisible on the 0.2264 card, lifted to a visible hairline |
| `--ring` | `oklch(0.7163 0.1706 53.4464)` | `oklch(0.7128 0.1739 53.575)` | measured (= primary) |
| `--raised` | `oklch(0.975 0 0)` | `oklch(0.2686 0 0)` | **new**: raised surface for hover and table header bars (between muted and card) |
| `--frame` | `oklch(0.91 0 0)` | `oklch(0.3 0 0)` | **new**: frame / outline hairline for layered panels |
| `--success` | `oklch(0.46 0.105 165.612)` | `oklch(0.765 0.177 163.223)` | inferred; light uses the -700 step so tinted pills clear AA |
| `--success-foreground` | `oklch(1 0 0)` | `oklch(0.129 0.042 264.695)` | **new** |
| `--warning` | `oklch(0.505 0.14 48.998)` | `oklch(0.828 0.189 84.429)` | inferred; light -700 step |
| `--warning-foreground` | `oklch(1 0 0)` | `oklch(0.129 0.042 264.695)` | **new** |
| `--info` | `oklch(0.488 0.217 264.376)` | `oklch(0.707 0.165 254.624)` | inferred; light -700 step |
| `--info-foreground` | `oklch(1 0 0)` | `oklch(0.129 0.042 264.695)` | **new** |
| `--violet` | `oklch(0.491 0.24 292.581)` | `oklch(0.702 0.183 293.541)` | inferred; light -700 step |
| `--violet-foreground` | `oklch(1 0 0)` | `oklch(0.129 0.042 264.695)` | **new** |
| `--pair-peth` | `oklch(0.46 0.125 218)` | `oklch(0.79 0.125 218)` | **new** (D21, ADR 0007): pair identity, cyan-blue; never pass / fail |
| `--pair-pbtc` | `oklch(0.44 0.16 351)` | `oklch(0.8 0.16 351)` | **new**: pair identity, rose-magenta |
| `--pair-fxeth` | `oklch(0.43 0.155 265)` | `oklch(0.82 0.155 265)` | **new**: pair identity, indigo |
| `--pair-fxbtc` | `oklch(0.45 0.16 316)` | `oklch(0.8 0.16 316)` | **new**: pair identity, purple |
| `--pair-aeth` | `oklch(0.45 0.15 120)` | `oklch(0.8 0.155 120)` | **new**: pair identity, lime-green |
| `--pair-abtc` | `oklch(0.45 0.1 88)` | `oklch(0.8 0.1 88)` | **new**: pair identity, olive-gold |
| `--not-in-prezone` | `oklch(0.55 0 0)` | `oklch(0.62 0 0)` | **new** (D21): neutral grey, used as a 10-15 % row tint for pipeline rows of a chart that is not in Prezone yet |
| `--chart-1` | `oklch(0.7163 0.1706 53.4464)` | `oklch(0.7128 0.1739 53.575)` | measured (= primary) |
| `--chart-2` | `oklch(0.4702 0.1909 259.911)` | `oklch(0.6474 0.1842 258.648)` | measured |
| `--chart-3` | `oklch(0.6474 0.1842 258.648)` | `oklch(0.4882 0.2172 264.376)` | measured |
| `--chart-4` | `oklch(0.4084 0.1165 38.1715)` | `oklch(0.7576 0.159 55.9344)` | measured |
| `--chart-5` | `oklch(0.6658 0.1574 58.3183)` | `oklch(0.879 0.1534 91.6054)` | measured |
| `--sidebar` | `oklch(1 0 0)` | `oklch(0.2264 0 0)` | measured |
| `--sidebar-foreground` | `oklch(0.2101 0.0318 264.665)` | `oklch(0.9846 0.0017 247.839)` | measured |
| `--sidebar-primary`, `--sidebar-ring` | `oklch(0.7163 0.1706 53.4464)` | `oklch(0.7128 0.1739 53.575)` | measured |
| `--sidebar-primary-foreground` | `oklch(0.145 0 0)` | `oklch(0.145 0 0)` | **adapted**, same reason as `--primary-foreground` |
| `--sidebar-accent` | `oklch(0.92 0.003 264)` | `oklch(0.2686 0 0)` | neutral (active nav item) |
| `--sidebar-accent-foreground` | `oklch(0.12 0 0)` | `oklch(0.9846 0.0017 247.839)` | **adapted**: neutral ink, not orange; the sidebar accent is a neutral grey (same reason as `--accent`), so its foreground is the neutral foreground. Orange text on that grey is not guaranteed to clear AA |
| `--sidebar-border` | `transparent` | `transparent` | measured (no right border) |
| `--skeleton-shine` | `oklch(1 0 0 / 0.65)` | `oklch(1 0 0 / 0.06)` | **new**: skeleton shimmer highlight |

### 2.2 Non-colour tokens

| Token | Light | Dark |
|---|---|---|
| `--radius` | `0.875rem` (14 px) | same (set once in `:root`) |
| `--shadow-2xs` | `0px 1px 2px 0px #0000000a` | `0px 4px 10px 0px #00000026` |
| `--shadow-xs` | `0px 1px 2px 0px #0000000d` | `0px 4px 10px 0px #00000026` |
| `--shadow-sm` | `0px 1px 3px 0px #00000012, 0px 1px 2px -1px #0000000d` | `0px 4px 10px 0px #0000004d, 0px 1px 2px -1px #0000004d` |
| `--shadow-md` | `0px 4px 8px -2px #00000017, 0px 2px 4px -2px #0000000d` | `0px 4px 10px 0px #0000004d, 0px 2px 4px -1px #0000004d` |
| `--shadow-lg` | `0px 8px 16px -6px #0000001c, 0px 3px 6px -3px #0000000f` | `0px 4px 10px 0px #0000004d, 0px 4px 6px -1px #0000004d` |
| `--glow-primary` | `0 0 24px rgb(249 115 22 / 0.35)` | `0 0 28px rgb(249 115 22 / 0.4)` |

`globals.css` maps the radius scale from `--radius`: sm 10, md 12, lg 14, xl 18 px, plus the layered names
`radius-control` (10), `radius-panel` (14), `radius-frame` (18). It also adds the `hatch` and `glow-primary` utilities,
a `text-title` size (1.5rem, weight 800), a 150 ms default transition and a reduced-motion override.

### 2.3 Adaptation record and the contrast test

Every adaptation above exists because of `web/tests/unit/app/_css/tokens.test.ts`. It asserts WCAG AA 4.5:1 for:

- the text pairs `foreground/background`, `card-foreground/card`, `popover-foreground/popover`, `muted-foreground` on
  `background`, `card` and `muted`, `secondary-foreground/secondary`, `primary-foreground/primary`,
  `sidebar-foreground/sidebar` and `sidebar-primary-foreground/sidebar-primary`, in both themes;
- each status tone (`success`, `warning`, `info`, `violet`, `destructive`) as text on its own `/15` tint over `card` and
  over `background`, in both themes;
- the same set of token names in `:root` and `.dark`.
- the pair identity tokens (D21): `foreground` and `muted-foreground` on each `--pair-<pair>` row tint at 10 % and
  15 % over `card` and `background`; each pair colour as text on its own `/15` tint; pairwise OKLab distance (x100)
  of at least 8 between the six pair colours; at least 8 distance and 30 degrees of hue gap from `primary`, `success`
  and `destructive`; all in both themes;
- `--not-in-prezone`: chroma 0, and `foreground` / `muted-foreground` on its 10 % and 15 % tint over `card` and
  `background`, in both themes;
- every pair token and `--not-in-prezone` is mapped in the `@theme inline` block (`--color-pair-<pair>`,
  `--color-not-in-prezone`);

A new or changed token must pass this test in the same change (`.claude/rules/design-tokens.md` rule 3). The test does
not cover `--sidebar-accent-foreground` on `--sidebar-accent`; that pair is adapted by design (neutral ink on neutral
grey) and is reviewed by eye.

## 3. Type

- Sans and display: **Geom** (variable 300-900, OFL), display weight 800, body letter-spacing `.02em`. It loads through
  `next/font/google` (`web/src/fonts/index.ts`): Next downloads the font **at build time** and self-hosts it, so the
  browser never calls Google at runtime (CSP `font-src 'self'` holds). **Consequence:** the build, including a build on
  the VM (D11), needs outbound HTTPS to Google Fonts. If that is not allowed, vendor Geom as a local woff2 later
  (`next/font/local`, like JetBrains Mono). Geom has no size-adjust metrics in Next's font database, so
  `adjustFontFallback` is off and a system stack is the fallback (a fallback-metrics decision is still open in
  [docs/PROGRESS.md](docs/PROGRESS.md)).
- Mono: **JetBrains Mono** (OFL) for numbers, timestamps, tokens and ids. It is vendored: `next/font/local` loads
  `web/src/fonts/JetBrainsMono-Variable.woff2` (weights 100-800); the licence file sits beside it.
- Scale: 10 px (table head, section labels, uppercase allowed only for these chrome labels), 12 px body, 13 px nav,
  14 px controls, 20 px h3, display 800 weight for page titles.
## 4. Layout

- One sticky top bar (ADR 0007; no left sidebar, no bottom dock, no fake live badge): brand, a semantic `<nav
  aria-label="Primary">` of five links (Set Story, Single Story, TSP Log, Chart, Setting; `aria-current="page"`, not
  `role=tablist`), a More menu, theme cycle, the TelemetryDesk toggle (`aria-pressed`) and, with the gate on, the account
  menu. Winners (flag), Crypto Test and Status stay routable and sit in the More menu, not in the primary nav.
- Page head: h1, info text, and at the top right the trading-day range filter (Prev / Next by range length, edge-disabled
  at the data bounds, two labelled date inputs, Full Month, label "7-8 Sep" or "7-8 Sep -> 14-15 Sep"). The range lives in
  the URL as `start` and `end`; times are labelled ET.
- TelemetryDesk aside (right on wide screens, below the content on narrow ones, hideable; the state persists in the
  browser): pair cards (toggle button and Chart link are siblings), text filter, latest activity as one row per pair.
  Legend chips and desk cards share one pair-filter store ("N of 6 charts", Show all). Focus rings are visible on every
  control and on `summary`.
- Page shell `flex flex-1 flex-col gap-6 p-6`, `p-4` under 640 px (16 px phone gutter). No horizontal page scroll; wide
  tables scroll inside their card.
- Frozen column headers (Single Story, TSP Log, Chart marker table): an `overflow-x` box breaks `position: sticky`, so the
  header is one `components/column-strip` strip above the rows, `sticky top-[var(--app-header-h)]` (the top bar publishes
  its height; it wraps on phones), with the same fixed column widths (`table-layout: fixed` + `colgroup`) as every table
  under it. A body that scrolls sideways drives the strip and its sibling cards (`useSyncedScrollX`). The strip is
  `aria-hidden`; each table keeps a visually hidden `<thead>`. Pipeline column order, labels and widths:
  `src/lib/pipeline-columns.ts`.
- Single Story adopted row (D35, placement moved by D43): the MC_id cell shows the muted marker `~ <MC id>` (`abbr`, `text-muted-foreground`, `title` and `sr-only` text "MC_id empty in the data, listed with MC <id> · <chart> · <trading day> · HH:MM ET"; 10 characters of 12 px mono fit the 104 px column, no wrap, no clip); the Tag cell holds the tag text only; the card summary has a legend `~ (N rows) = MC_id empty in the data, listed with this MC`, the same pattern as `noPZ` (D31): text, never colour alone; `muted foreground on `card` and on the `--not-in-prezone` tint is covered by the contrast test. The fallback card is titled `No MC id` with its row count and the note `MC_id empty, no same-minute MC close row to list it with` (tooltip: in the Sept + Oct 2026 data these are the last candle snapshot rows).
- MC end label (D36): the Single Story card span (`mc-span`) and the TSP Log group header read `<start> ET -> closed without MCEND, last row YYYY-MM-DD HH:MM ET[, replaced by <MC id>]` for an MC with no MCEND row and a later MC (otherwise the MCEND clock or `still running`, as before). Same mono `text-foreground` style, plain text (no new colour, no re-casing); the `title` names the chart, trading day, last row and the next MC with its gap. The Chart page keeps its markers. The same end label is used in the Trading day result list. The TSP Log group range counts transaction rows only, so its successor header time can differ from the pipeline-row start in the tooltip.
- Carry pointer line (D41 amendment): under the Single Story encounter list heading and above the cards (also above `No data for <chart>`), one `font-mono text-xs text-muted-foreground` line per MC of the previous day whose rows fall in the clock window: `N rows of MC <id> (started <day>) fall in this clock window, listed under <day>`; the last label is a link (`text-foreground underline`) to the same chart for that trading day; `title` = chart, trading day, clock window, MC start, first and last row. Same family as the `No MC id` note and the card legends; no new token.
- Split pair status (D42): the stored status of a split pair is shown on the `nP-0SP AQH xPip` row only, as the `StatusBadge` + `display` pill in place of its stored `None` (the pill `title` and `sr-only` text keep the stored text); the normal row shows one `moved` pill (`data-slot` `status-moved-pill`, same `DisplayPill` classes) instead of its status badge. Rows outside a pair keep their stored badge.
- Split pair display (D37): the `nP-0SP AQH xPip` row of a split pair shows the chain entries of the normal row after the RT Scan (btSP / atSP / interrupt / IQ / InV) right after its RTQ, and the pair status as a second `StatusBadge` group under its stored badge in one `inline-flex flex-col gap-1` container (a stored `None` stays). Each copied entry and the status group carry the `DisplayPill` (`components/display-pill`: 10 px `text-muted-foreground` on a `border-border` pill, text `display`, the rule and the stored text in `title`, a short `sr-only` text `display copy of the <story_action> row`; same look as the D34 pill, no new token). D38 (2026-12-09, amends the copy to a move): the normal row no longer lists those chain entries; the shared `DisplayPill` with the label `moved` (`data-slot="glossary-moved"`, same classes, no new token, one list item where the first moved entry stood) replaces them, its `title` and `sr-only` text read `display rule D38: <n> entry|entries stored on this row is|are displayed on the nP-0SP AQH row of this minute. Stored text: <entry>; <entry>`. [D42 (2026-12-10): the normal row no longer keeps its status badge, it shows one `moved` pill; the AQH row shows the status badge in place of its stored `None`.] Table rows (`SstTailCells`) and cards (`RecordCards`) use the same `ShownStatus` / `GlossaryLine`. The CSV export never shows the pill or the copies: it is built from the stored records (`storedVisibleCharts`).
- Data gap pill (D39): one `DataGapPill` (`components/display-pill/data-gap-pill.tsx`, the `DisplayPill` style with the visible word `data gap`, `data-slot` `data-gap-pill`) after the MC span of a Single Story card, after the MC in the Trading day result list, in the TSP Log group header, and after the story action of a Set Story row (table, cards, merged table, recap) that touches a documented candle hole. The visible text stays lower case; the `title` and the `sr-only` text hold the rule `display rule D39: candle data of <chart> is missing from ... ET (<n> minutes, <cause>); this MC spans the gap ...` plus chart, trading day and times. No new token, no colour, no re-casing.
- MC span start and date rows (D45, D46): the Single Story card span (`mc-span`) and the Trading day result list item read `<TpPdL> ET -> <cMCE> ET` (same mono style); the first detection row is in the span `title` and an sr-only note (`data-slot` `mc-start-note`, on the MC card and on the Trading day result item); an MC with rows after its MCEND reads `<TpPdL> ET -> <cMCE> ET, last row <time> ET`. Each MC table opens with a date row and repeats it at every change of ET calendar date: `tr[data-slot=pipeline-date-sep] > th[scope=colgroup][colspan=all]`, classes `bg-raised px-4 py-1.5 text-left font-mono text-[11px] font-semibold text-muted-foreground`, text `Wed 28 Oct 2026 ET` (the Set Story separator, `dateSeparatorLabel`). The Time column stays `HH:MM`. No new token.
- Owner-day pill and pointer line (D44): a record listed on its MC's start day instead of its clock day shows one `OwnerDayPill` (`components/display-pill/owner-day-pill.tsx`, `data-slot` `owner-day-pill`, same pill style as the other display pills, text `clock day 16-17 Oct`; the `title` and the sr-only text name the chart, the stored clock day and ET minute, the owner day, the MC and the note that #Set / 0SP / 1SP / #tSP stay as stored). The clock window it left shows `OwnerPointerLines` (`data-slot` `owner-pointer`, `font-mono text-xs text-muted-foreground`; the owner-day label is a link with `text-foreground underline`; every line names the chart, the clock day, the stored ET date + minute, the owner day and the MC as visible text, with the `title` and an sr-only note; a chart hidden by a filter keeps its line on its collapsed header; a day with only pointers shows one `No records are listed on this trading day` line in the pointer block instead of a second empty state). Tokens only, no raw colour, no `dark:`, no re-casing of tokens.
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
| Chart | lightweight-charts 5.3.0 candles (ADR 0008), 420 px, `rounded-2xl border` card; colours read from the tokens at runtime (`--success` up, `--destructive` down, `--card`, `--border`, `--muted-foreground`, pair colour for markers, `--not-in-prezone` grey), re-applied on theme change; no in-canvas logo, the TradingView credit is a text link under the chart (D29); the legend is a card panel hidden by default with a toolbar toggle, like the TelemetryDesk (D30) |

Trading components (detail in the blueprint section 6.3 and `.claude/rules/design-tokens.md`):

| Component | Rule |
|---|---|
| `ChartBadge` | mono initials tile + chart id; order from `config/charts.ts`; optional muted venue caption |
| `TradingDayPicker` | combobox; label `7-8 Sep · 2026-09-08 · 58 rows`; only days with data enabled; latest default; URL `?day=` |
| `ZoneTabs` | counts from the zones payload; hides zone `''` |
| `SetStoryChartGroup` | card per chart: badge, row count, pair status, collapse; empty chart = hatch strip + "No data for 7-8 Sep" |
| `SstRow` / `SstSubRow` | one row per UTC minute (date + PreZone/PostZone chip), one sub-row per record with all fields; header `fxeth · 7-8 Sep · 2026-09-08 02:55 UTC`; sort `timestamp ASC, id ASC` |
| `TokenPill` | story_action verbatim, mono `text-[11px]`; roles: `#Set=N` and `#setjoin=N` (N >= 1, D47) primary text, `xPip` info, `EZreg` / `FSP` / `{FSP range = N minutes}` / `{EZreg range = N minutes}` marker (outlined, bold), else muted; a `{..}` brace stays one token and the `\|` segment separator is not a pill |
| `GlossaryLine` | parses `<pass\|fail> <ACTION> - {tag}` for styling only: verdict success/destructive, ACTION in foreground, `{tag}` muted outline pill; unparseable text raw with a "raw" marker |
| `StatusBadge` | one badge per token: `#tSP-N` success, `eGVA #tSP-N` primary, `#isoeGVA` violet, `#dePrio` warning, `#iSP` info, `#shadowVoid` neutral (secondary surface), `None` muted; anything else "legacy" outline with full text in a tooltip |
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
