# ADR 0007: Hybrid design system (v13 layout, repo colour tokens)

- Status: Accepted (user, decisions D21 and D22, 2026-11-28)
- Date: 2026-11-28
- Amends: [ADR 0005](0005-design-tokens-ciora.md)

## Context

The user supplied a v13 mockup with a different layout and interaction model than the ADR 0005 shell (left sidebar,
bottom controls). The mockup colours are not wanted: the repo keeps the neutral grey + orange accent tokens. Set Story
needs a stable identity colour per pair, and pipeline rows of a chart that has not entered Prezone yet need a neutral
mark.

## Decision

- **Layout and interaction: v13.** Single top bar navigation (Set Story, Single Story, TSP Log, Chart, Setting), no left
  sidebar, no bottom dock. KPI strip of 4 left-aligned stat tiles with no decorative corner icon badges and no centered
  tiles (D22).
- **Colour: ADR 0005 kept.** All existing tokens and their adaptations stay as they are.
- **New tokens only**, in `tokens.css` (`:root` and `.dark`), mapped in `@theme inline`:
  - six fixed pair identity colours `--pair-peth`, `--pair-pbtc`, `--pair-fxeth`, `--pair-fxbtc`, `--pair-aeth`,
    `--pair-abtc`. Each is distinct from the orange primary and from success / destructive (hue gap and delta-E are
    asserted in the contrast test). The Setting page lets the user edit them. Pair colour is identity only, never
    pass / fail;
  - one neutral grey `--not-in-prezone`, used as a 10-15 % row tint for pipeline rows inside the Prezone clock window
    when the chart has not entered Prezone yet or the row belongs to a running MC. Postzone rows and Set Story `sst`
    rows are never grey.
- The contrast test is extended: ink on the pair tint and on the grey tint (AA 4.5:1, 10 % and 15 %, light and dark),
  pair colour as text on its own tint, pairwise distinctness.

## Consequences

- The sidebar parts of DESIGN.md sections 4 and 5 are replaced by the top-bar layout as the layout work lands.
- `design-tokens.md` rule 3 applies unchanged to the seven new tokens.
- A user-edited pair colour (Setting) is a runtime override of the token and is outside the contrast test; the Setting
  page must show a contrast warning (not part of this change).
- Time basis for the new views is ET (D19, [report](../reports/2026-11-28-time-basis-conflict.md)).
