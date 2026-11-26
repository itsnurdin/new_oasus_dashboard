'use client';

import { motion, useReducedMotion } from 'motion/react';
import type * as React from 'react';

import { cn } from '@/lib/utils';

const SHINE_SECONDS = 1.6;

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
	const reduceMotion = useReducedMotion();
	return (
		<div
			data-slot="skeleton"
			aria-hidden
			className={cn(
				'relative isolate overflow-hidden rounded-md bg-foreground/8 ring-1 ring-foreground/6 ring-inset',
				className,
			)}
			{...props}
		>
			{reduceMotion ? null : (
				<motion.span
					className="absolute inset-y-0 left-0 w-full bg-linear-to-r from-transparent via-(--skeleton-shine) to-transparent"
					initial={{ x: '-100%' }}
					animate={{ x: '100%' }}
					transition={{ duration: SHINE_SECONDS, ease: 'linear', repeat: Infinity }}
				/>
			)}
		</div>
	);
}

export { Skeleton };
