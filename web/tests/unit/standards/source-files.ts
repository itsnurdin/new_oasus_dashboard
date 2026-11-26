import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Reads every source file under src/ (forward-slash paths relative to web/). */
const SRC = join(process.cwd(), 'src');

export interface SourceFile {
	path: string;
	text: string;
}

function walk(dir: string, extensions: readonly string[]): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) return walk(full, extensions);
		return extensions.some((extension) => entry.name.endsWith(extension)) ? [full] : [];
	});
}

export function readSourceFiles(extensions: readonly string[] = ['.ts', '.tsx']): SourceFile[] {
	return walk(SRC, extensions)
		.map((full) => relative(process.cwd(), full).replaceAll('\\', '/'))
		.filter((path) => !path.startsWith('src/types/generated/'))
		.map((path) => ({ path, text: readFileSync(join(process.cwd(), path), 'utf8') }));
}

/** `path:line: text` for every line matching the pattern. */
export function findLines(files: readonly SourceFile[], pattern: RegExp): string[] {
	return files.flatMap((file) =>
		file.text
			.split('\n')
			.flatMap((line, index) =>
				pattern.test(line) ? [`${file.path}:${index + 1}: ${line.trim()}`] : [],
			),
	);
}
