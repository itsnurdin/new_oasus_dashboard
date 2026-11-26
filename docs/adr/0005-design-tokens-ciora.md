# ADR 0005: Design tokens derived from ciora.id

- Status: Accepted (user, decision D1, 2026-11-26)
- Date: 2026-11-26

## Context

The user asked for a ciora-style UI. The first lookup (`ciora.ai`) does not resolve; the user's reference is ciora.id.
Its shipped CSS (Tailwind v4 + shadcn, oklch) was measured: neutral grey shell, one hot orange accent, Geom + JetBrains
Mono, radius 14 px, pill controls, OS-following theme. The reference frontend supplies the mechanism (tokens file,
`@theme inline` map, semantic classes, `next-themes`, contrast test) but its brand values are DCI-specific.

## Decision

- `web/src/app/_css/tokens.css` holds the measured ciora.id token values (`:root` light, `.dark`), with success, warning,
  info and violet marked `/* inferred */` (not on the source site).
- `accent` is neutral (the site sets accent = primary); this keeps shadcn hover states readable.
- Theme follows the OS (`defaultTheme="system"`) with a manual cycle; the reference defaults to dark.
- Fonts Geom and JetBrains Mono are vendored woff2 via `next/font/local`.
- No logo, copy, brand name or asset of the source site is used. Only token values and layout patterns.
- Trading semantics: success = pass / positive, destructive = fail / negative; orange never encodes P&L.

## Consequences

- Swapping the look later is a `tokens.css` change.
- The contrast test must pass for every text pair in both themes; an inferred value that fails is adjusted, and the
  change is recorded in DESIGN.md.
- The 0005 values replace section 6.2 of the migration blueprint (StrictScore-derived candidate).
