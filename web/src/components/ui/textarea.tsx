import type * as React from 'react';

import { cn } from '@/lib/utils';
import { CONTROL_FOCUS, CONTROL_SURFACE } from './control';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
	return (
		<textarea
			data-slot="textarea"
			className={cn(
				'flex field-sizing-content min-h-20 w-full min-w-0 px-2.5 py-1.5 leading-5',
				CONTROL_SURFACE,
				CONTROL_FOCUS,
				className,
			)}
			{...props}
		/>
	);
}

export { Textarea };
