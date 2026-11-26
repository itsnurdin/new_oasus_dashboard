// Minimal JSON Schema (2020-12 subset used by contracts/openapi.yaml) checker, no dependencies.
//
// Keywords: $ref (local "#/..."), type (string or list), const, enum, oneOf, anyOf, required, properties,
// additionalProperties (false or schema), items, minItems, maxItems, minimum, maximum, pattern,
// format (date, date-time). Annotation keywords (description, examples, default, x-*) are ignored.
// An unknown validation keyword throws, so the checker never silently passes a rule it does not know.

const ANNOTATIONS = new Set(['description', 'examples', 'default', 'title', 'deprecated', 'readOnly', 'writeOnly']);
const KNOWN = new Set([
	'$ref', 'type', 'const', 'enum', 'oneOf', 'anyOf', 'required', 'properties', 'additionalProperties', 'items',
	'minItems', 'maxItems', 'minimum', 'maximum', 'pattern', 'format',
]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

function typeOf(value) {
	if (value === null) return 'null';
	if (Array.isArray(value)) return 'array';
	if (Number.isInteger(value)) return 'integer';
	return typeof value;
}

function typeMatches(value, type) {
	const actual = typeOf(value);
	if (type === 'number') return actual === 'number' || actual === 'integer';
	return actual === type;
}

export function resolveRef(root, ref) {
	if (!ref.startsWith('#/')) throw new Error(`only local $ref is supported: ${ref}`);
	let node = root;
	for (const part of ref.slice(2).split('/')) {
		const key = part.replace(/~1/g, '/').replace(/~0/g, '~');
		if (node == null || !Object.hasOwn(node, key)) throw new Error(`unresolved $ref ${ref}`);
		node = node[key];
	}
	return node;
}

function check(root, schema, value, path, errors) {
	if (errors.length >= 25) return;
	for (const key of Object.keys(schema)) {
		if (!KNOWN.has(key) && !ANNOTATIONS.has(key) && !key.startsWith('x-')) throw new Error(`unsupported schema keyword "${key}" at ${path}`);
	}
	if (schema.$ref) {
		check(root, resolveRef(root, schema.$ref), value, path, errors);
	}
	if (schema.type !== undefined) {
		const types = Array.isArray(schema.type) ? schema.type : [schema.type];
		if (!types.some((t) => typeMatches(value, t))) {
			errors.push(`${path}: expected ${types.join('|')}, got ${typeOf(value)}`);
			return;
		}
	}
	if (Object.hasOwn(schema, 'const') && value !== schema.const) errors.push(`${path}: expected const ${JSON.stringify(schema.const)}`);
	if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: ${JSON.stringify(value)} not in enum`);
	if (schema.oneOf) checkOneOf(root, schema.oneOf, value, path, errors);
	if (schema.anyOf) {
		const ok = schema.anyOf.some((s) => {
			const sub = [];
			check(root, s, value, path, sub);
			return sub.length === 0;
		});
		if (!ok) errors.push(`${path}: matches no anyOf branch`);
	}
	if (typeOf(value) === 'string') checkString(schema, value, path, errors);
	if (typeOf(value) === 'number' || typeOf(value) === 'integer') checkNumber(schema, value, path, errors);
	if (Array.isArray(value)) checkArray(root, schema, value, path, errors);
	if (typeOf(value) === 'object') checkObject(root, schema, value, path, errors);
}

function checkOneOf(root, branches, value, path, errors) {
	const results = branches.map((s) => {
		const sub = [];
		check(root, s, value, path, sub);
		return sub;
	});
	const passing = results.filter((r) => r.length === 0).length;
	if (passing !== 1) {
		const best = results.reduce((a, b) => (b.length < a.length ? b : a));
		errors.push(`${path}: matches ${passing} oneOf branches (expected 1)${passing === 0 ? `; closest: ${best[0]}` : ''}`);
	}
}

function checkString(schema, value, path, errors) {
	if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) errors.push(`${path}: does not match ${schema.pattern}`);
	if (schema.format === 'date' && !DATE.test(value)) errors.push(`${path}: not a date: ${value}`);
	if (schema.format === 'date-time' && !DATE_TIME.test(value)) errors.push(`${path}: not a date-time: ${value}`);
}

function checkNumber(schema, value, path, errors) {
	if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: ${value} < minimum ${schema.minimum}`);
	if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: ${value} > maximum ${schema.maximum}`);
}

function checkArray(root, schema, value, path, errors) {
	if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: ${value.length} items < minItems ${schema.minItems}`);
	if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path}: ${value.length} items > maxItems ${schema.maxItems}`);
	if (schema.items) value.forEach((item, i) => check(root, schema.items, item, `${path}/${i}`, errors));
}

function checkObject(root, schema, value, path, errors) {
	for (const key of schema.required ?? []) {
		if (!Object.hasOwn(value, key)) errors.push(`${path}: missing required "${key}"`);
	}
	const props = schema.properties ?? {};
	for (const [key, item] of Object.entries(value)) {
		if (Object.hasOwn(props, key)) {
			check(root, props[key], item, `${path}/${key}`, errors);
		} else if (schema.additionalProperties === false) {
			errors.push(`${path}: unexpected property "${key}"`);
		} else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
			check(root, schema.additionalProperties, item, `${path}/${key}`, errors);
		}
	}
}

// Returns a list of error strings (empty = valid). Stops collecting after 25 errors.
export function validate(root, schema, value) {
	const errors = [];
	check(root, schema, value, '#', errors);
	return errors;
}
