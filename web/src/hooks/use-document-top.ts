import type React from 'react';
import { useLayoutEffect, useState } from 'react';

/** Top of the element in the document; re-measured when the layout above it changes. */
export function useDocumentTop(ref: React.RefObject<HTMLElement | null>): number {
	const [top, setTop] = useState(0);
	useLayoutEffect(() => {
		const measure = () => {
			const element = ref.current;
			if (!element) return;
			const next = Math.round(element.getBoundingClientRect().top + window.scrollY);
			setTop((current) => (current === next ? current : next));
		};
		measure();
		window.addEventListener('resize', measure);
		const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
		observer?.observe(document.body);
		return () => {
			window.removeEventListener('resize', measure);
			observer?.disconnect();
		};
	}, [ref]);
	return top;
}
