/** Motion presets (ciora: 150 ms, cubic-bezier(.4,0,.2,1)). Components honour prefers-reduced-motion. */
export const EASE_OUT = [0.4, 0, 0.2, 1] as const;

export const DURATION = {
	press: 0.12,
	ui: 0.15,
	overlay: 0.18,
} as const;

export const SPRING_CRISP = { type: 'spring', duration: 0.3, bounce: 0 } as const;
