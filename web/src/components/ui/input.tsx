import { Input as InputPrimitive } from '@base-ui/react/input';
import type * as React from 'react';

import { cn } from '@/lib/utils';
import { CONTROL_FOCUS, CONTROL_SURFACE } from './control';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
	return (
		<InputPrimitive
			type={type}
			data-slot="input"
			className={cn(
				'h-9 w-full min-w-0 px-3 file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground disabled:pointer-events-none',
				CONTROL_SURFACE,
				CONTROL_FOCUS,
				className,
			)}
			{...props}
		/>
	);
}

export { Input };
