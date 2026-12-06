# Rules: design tokens and token rendering

Source: [DESIGN.md](../../DESIGN.md), ADR 0005 (ciora.id-derived tokens, D1).

1. Colours, radii, shadows and fonts come only from `web/src/app/_css/tokens.css` through the `@theme inline` map in
   `globals.css`. Components use semantic classes (`bg-card`, `text-muted-foreground`, `border-border`, `text-success`).
2. Forbidden in components: raw palette classes (`bg-emerald-500`, `text-zinc-400`), hex or oklch literals, the `dark:`
   variant, inline `style` colours. A standards test greps for them.
3. A new token is added to `tokens.css` in both `:root` and `.dark`, mapped in `@theme inline`, and covered by the
   contrast test (WCAG AA 4.5:1 for text pairs) in the same change.
4. Orange (`primary`) marks selection, focus and the primary series only. Pass / positive = `success`; fail / negative
   = `destructive`; `#dePrio` = `warning`; `#iSP` and `xPip` = `info`; `#isoeGVA` = `violet`; `eGVA #tSP-N` = `primary`;
   `#shadowVoid` = `neutral` badge (`bg-secondary text-secondary-foreground`, hairline ring); the `EZreg` / `FSP` markers
   and the `{FSP range = N minutes}` / `{EZreg range = N minutes}` char = `marker` token pill (`bg-card text-foreground`, bold, ring).
5. Token text renders verbatim. Never apply `uppercase`, `lowercase`, `capitalize` or `normal-case` tricks to
   `story_action`, `status`, `glossary`, chart ids, pair names or `{tag}` pills. Uppercase is allowed only on chrome
   labels (10 px table headers, sidebar section labels).
6. Mono (`font-mono tabular-nums`) for numbers, timestamps, ids and tokens; sans for prose and controls.
7. Status: one badge per status token (`#isoeGVA #dePrio` = two badges); unknown values get the "legacy" outline with
   the full text in a tooltip.
8. Glossary parsing is for styling only. The rendered string equals the stored string character for character.
9. Motion: 150 ms default, transform/opacity only, `prefers-reduced-motion` respected.
10. Layout: page gutter 16 px on phones, no horizontal page scroll, 44 px touch targets on coarse pointers.
