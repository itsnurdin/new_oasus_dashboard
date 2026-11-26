'use client';

import { SearchIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { useDebouncedCallback } from 'use-debounce';

import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from '@/components/ui/input-group';
import { Separator } from '@/components/ui/separator';

export interface DataTableSearchConfig {
	value: string;
	onChange: (value: string) => void;
	label: string;
	placeholder?: string;
	debounceMs?: number;
}

export function DataTableSearchInput({
	value,
	onChange,
	label,
	placeholder = 'Search...',
	debounceMs = 300,
}: DataTableSearchConfig) {
	const [inputValue, setInputValue] = useState(value);
	const [prevProp, setPrevProp] = useState(value);

	if (value !== prevProp) {
		setPrevProp(value);
		setInputValue(value);
	}

	const debouncedOnChange = useDebouncedCallback(onChange, debounceMs);

	function handleChange(newValue: string) {
		setInputValue(newValue);
		if (debounceMs === 0) {
			onChange(newValue);
			return;
		}
		debouncedOnChange(newValue);
	}

	function handleClear() {
		setInputValue('');
		debouncedOnChange.cancel();
		onChange('');
	}

	return (
		<InputGroup className="h-9 w-64 max-w-full shrink-0 max-sm:w-full">
			<InputGroupAddon align="inline-start" className="gap-2">
				<SearchIcon />
				<Separator orientation="vertical" />
			</InputGroupAddon>
			<InputGroupInput
				placeholder={placeholder}
				aria-label={label}
				value={inputValue}
				onChange={(e) => handleChange(e.target.value)}
			/>
			{inputValue && (
				<InputGroupAddon align="inline-end">
					<InputGroupButton
						size="icon-xs"
						onClick={handleClear}
						aria-label="Clear search"
					>
						<XIcon />
					</InputGroupButton>
				</InputGroupAddon>
			)}
		</InputGroup>
	);
}
