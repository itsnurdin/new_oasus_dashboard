# ADR 0005: Design tokens derived from ciora.id

- Status: Accepted (user, decision D1, 2026-11-26)
- Date: 2026-11-26

## Context

The user asked for a ciora-style UI. The first lookup (`ciora.ai`) does not resolve; the user's reference is ciora.id.
Its shipped CSS (Tailwind v4 + shadcn, oklch) was measured: neutral grey shell, one hot orange accent, Geom + JetBrains
Mono, radius 14 px, pill controls, OS-following theme. The reference frontend supplies the mechanism (tokens file,
`@theme inline` map, semantic classes, `next-themes`, contrast test) but its brand values are DCI-specific.

## Decision

- `web/src/app/_css/tokens.css` holds the ciora.id token set (`:root` light, `.dark`). Every token and value is listed
  in [DESIGN.md](../../DESIGN.md) section 2, which must match the file exactly. The file is NOT a verbatim copy of the
  measured CSS.
- Marks: success, warning, info and violet are **inferred** (not on the source site). The light values of these four
  use the -700 step so tinted status pills clear AA.
- **Adaptations** from the measurement, each forced by the WCAG AA contrast test
  (`web/tests/unit/app/_css/tokens.test.ts`, 4.5:1):
  - `--primary-foreground` and `--sidebar-primary-foreground`: white to `oklch(0.145 0 0)` (white on orange is about
    2.8:1);
  - `--destructive`: light 0.5653 to `oklch(0.49 0.2 27.518)`, dark 0.6368 to `oklch(0.72 0.17 22.216)` (below AA on the
    /15 pill tint);
  - dark `--border` and `--input`: 0.23 to 0.3 (invisible on the card);
  - `--accent` is neutral (the site sets accent = primary), and `--sidebar-accent-foreground` is neutral ink for the
    same reason, so hover and active states stay readable and orange keeps its meaning.
- **New tokens** (not on the source site): `--raised`, `--frame`, `--skeleton-shine`, and the `-foreground` partners
  `--destructive-foreground`, `--success-foreground`, `--warning-foreground`, `--info-foreground`,
  `--violet-foreground`.
- Theme follows the OS (`defaultTheme="system"`) with a manual cycle; the reference defaults to dark.
- Fonts: **Geom** loads through `next/font/google` (`web/src/fonts/index.ts`): Next downloads it at build time and
  self-hosts it, so the browser never calls Google, but the build (also on the VM, D11) needs outbound HTTPS to Google
  Fonts; vendoring Geom as a local woff2 is the fallback if that is not allowed. **JetBrains Mono** is vendored
  (`web/src/fonts/JetBrainsMono-Variable.woff2`, loaded with `next/font/local`).
- No logo, copy, brand name or asset of the source site is used. Only token values and layout patterns.
- Trading semantics: success = pass / positive, destructive = fail / negative; orange never encodes P&L.

## Consequences

- Swapping the look later is a `tokens.css` change.
- The contrast test must pass for every text pair and status tone in both themes; an inferred or measured value that
  fails is adapted, and the change is recorded in DESIGN.md section 2 in the same change.
- The 0005 values replace the candidate token set of the first draft of the migration blueprint; the persisted
  blueprint ([../MIGRATION-BLUEPRINT.md](../deployment/MIGRATION-BLUEPRINT.md)) points here.
- Offline or restricted-network builds fail on the Geom download until Geom is vendored.