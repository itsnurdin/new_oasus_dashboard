// Minimal YAML reader for the subset contracts/openapi.yaml is written in (no dependencies).
//
// Supported: block mappings, block sequences ("- x" and "- key: value"), flow sequences of scalars ("[a, "b"]"),
// double- or single-quoted scalars, plain scalars, true/false/null, integers and decimals, full-line comments.
// Not supported (throws): anchors, aliases, tags, block scalars (| and >), flow mappings, multi-document streams.
// A parse error names the 1-based line number so the contract can be fixed instead of the parser.

function fail(lineNo, message) {
	throw new Error(`yaml-subset: line ${lineNo}: ${message}`);
}

function splitFlow(inner, lineNo) {
	const parts = [];
	let current = '';
	let quote = null;
	for (const ch of inner) {
		if (quote) {
			current += ch;
			if (ch === quote) quote = null;
		} else if (ch === '"' || ch === "'") {
			quote = ch;
			current += ch;
		} else if (ch === ',') {
			parts.push(current.trim());
			current = '';
		} else if (ch === '[' || ch === '{') {
			fail(lineNo, 'nested flow collections are not supported');
		} else {
			current += ch;
		}
	}
	if (quote) fail(lineNo, 'unterminated quote in flow sequence');
	if (current.trim() !== '') parts.push(current.trim());
	return parts;
}

export function parseScalar(text, lineNo) {
	const t = text.trim();
	if (t.startsWith('"')) {
		if (!t.endsWith('"') || t.length < 2) fail(lineNo, 'unterminated double-quoted scalar');
		return JSON.parse(t);
	}
	if (t.startsWith("'")) {
		if (!t.endsWith("'") || t.length < 2) fail(lineNo, 'unterminated single-quoted scalar');
		return t.slice(1, -1).replace(/''/g, "'");
	}
	if (t.startsWith('[')) {
		if (!t.endsWith(']')) fail(lineNo, 'unterminated flow sequence');
		return splitFlow(t.slice(1, -1), lineNo).map((p) => parseScalar(p, lineNo));
	}
	if (/^[&*!|>{]/.test(t)) fail(lineNo, `unsupported YAML construct: ${t.slice(0, 20)}`);
	if (t === 'true') return true;
	if (t === 'false') return false;
	if (t === 'null' || t === '~' || t === '') return null;
	if (/^-?\d+$/.test(t)) return Number.parseInt(t, 10);
	if (/^-?\d+\.\d+$/.test(t)) return Number.parseFloat(t);
	return t;
}

// Finds the "key: value" split outside quotes. Returns null when the text is not a mapping entry.
function splitKey(text) {
	let quote = null;
	for (let i = 0; i < text.length; i += 1) {
		const ch = text[i];
		if (quote) {
			if (ch === quote) quote = null;
		} else if (ch === '"' || ch === "'") {
			quote = ch;
		} else if (ch === ':' && (i === text.length - 1 || text[i + 1] === ' ')) {
			return { key: text.slice(0, i).trim(), rest: text.slice(i + 1).trim() };
		}
	}
	return null;
}

function tokenize(source) {
	const lines = [];
	source.split(/\r?\n/).forEach((raw, idx) => {
		const lineNo = idx + 1;
		if (raw.includes('\t')) fail(lineNo, 'tabs are not allowed');
		const content = raw.trimEnd();
		const trimmed = content.trim();
		if (trimmed === '' || trimmed.startsWith('#')) return;
		if (trimmed === '---' || trimmed === '...') fail(lineNo, 'document markers are not supported');
		const indent = content.length - content.trimStart().length;
		// "- key: value" opens a mapping inside a sequence item: emit the dash and the entry as two tokens.
		const m = /^-( +)(.*)$/.exec(trimmed);
		if (m && splitKey(m[2]) && !m[2].startsWith('"') && !m[2].startsWith('[')) {
			lines.push({ indent, text: '-', lineNo });
			lines.push({ indent: indent + 1 + m[1].length, text: m[2], lineNo });
		} else {
			lines.push({ indent, text: trimmed, lineNo });
		}
	});
	return lines;
}

function parseKey(raw, lineNo) {
	const key = parseScalar(raw, lineNo);
	return String(key);
}

function parseBlock(lines, start, indent) {
	const first = lines[start];
	if (first.text === '-' || first.text.startsWith('- ')) return parseSeq(lines, start, indent);
	return parseMap(lines, start, indent);
}

function parseValue(lines, i, parentIndent, rest, lineNo) {
	if (rest !== '') return { value: parseScalar(rest, lineNo), next: i + 1 };
	const child = lines[i + 1];
	if (!child || child.indent <= parentIndent) return { value: null, next: i + 1 };
	return parseBlock(lines, i + 1, child.indent);
}

function parseMap(lines, start, indent) {
	const out = {};
	let i = start;
	while (i < lines.length && lines[i].indent === indent) {
		const { text, lineNo } = lines[i];
		if (text === '-' || text.startsWith('- ')) fail(lineNo, 'sequence item where a mapping key was expected');
		const kv = splitKey(text);
		if (!kv) fail(lineNo, `expected "key: value", got: ${text.slice(0, 40)}`);
		const key = parseKey(kv.key, lineNo);
		if (Object.hasOwn(out, key)) fail(lineNo, `duplicate key "${key}"`);
		const r = parseValue(lines, i, indent, kv.rest, lineNo);
		out[key] = r.value;
		i = r.next;
	}
	if (i < lines.length && lines[i].indent > indent) fail(lines[i].lineNo, 'unexpected indentation');
	return { value: out, next: i };
}

function parseSeq(lines, start, indent) {
	const out = [];
	let i = start;
	while (i < lines.length && lines[i].indent === indent) {
		const { text, lineNo } = lines[i];
		if (text === '-') {
			const child = lines[i + 1];
			if (!child || child.indent <= indent) {
				out.push(null);
				i += 1;
			} else {
				const r = parseBlock(lines, i + 1, child.indent);
				out.push(r.value);
				i = r.next;
			}
		} else if (text.startsWith('- ')) {
			out.push(parseScalar(text.slice(2), lineNo));
			i += 1;
		} else {
			fail(lineNo, 'mapping key inside a sequence at the same indentation');
		}
	}
	return { value: out, next: i };
}

export function parseYamlSubset(source) {
	const lines = tokenize(source);
	if (lines.length === 0) return null;
	const r = parseBlock(lines, 0, lines[0].indent);
	if (r.next !== lines.length) fail(lines[r.next].lineNo, 'trailing content at a lower indentation');
	return r.value;
}
