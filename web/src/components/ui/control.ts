/** ciora filled input: `h-9 rounded-xl border-0 bg-muted px-3 text-xs`, focus `ring-1 ring-primary/40`. */
export const CONTROL_SURFACE =
	'rounded-xl border border-transparent bg-muted text-xs text-foreground transition-[color,border-color,box-shadow] outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20';

export const CONTROL_FOCUS = 'focus-visible:ring-1 focus-visible:ring-primary/40';

export const CONTROL_FOCUS_WITHIN =
	'focus-within:ring-1 focus-within:ring-primary/40 has-aria-invalid:border-destructive has-aria-invalid:ring-2 has-aria-invalid:ring-destructive/20';

export const POPUP_PANEL =
	'rounded-panel bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-border';

export const POPUP_ITEM =
	'relative flex min-h-8 py-1 w-full cursor-default items-center gap-2 rounded-control px-2 text-xs outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-raised data-highlighted:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4';
