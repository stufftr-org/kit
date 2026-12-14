#!/usr/bin/env node
/**
 * One-off conversion (#652, decisions in #651 of 2026-12-14): list plugins hold a list.
 *
 * A field of a list plugin gets the list type `<type>[]`; `input.multiple` goes, its length limit
 * is the value schema's `maxItems`:
 * - media, hashtag, list, profile: `<type>[]`, keeping an existing `maxItems`
 * - qr, payment, venue, wiki-entity-picker: `<type>[]`; without `multiple: true` the field held
 *   one value, so it gets `maxItems: 1`
 * - reference: `string[]` (a URL or NIP-21 URI per item; old JSON values are read by the plugin)
 * - links: `string[]` or `object[]` after its type; without `multiple: true`, `maxItems: 1`
 *
 * Converts manifests written in code (object literals with `uiPlugin`, in .ts/.tsx) and in JSON.
 * Usage: node scripts/convertListFields.mjs <file or folder>... [--dry]
 * Prints each change and the fields it couldn't convert (no `type`, a computed `uiPlugin`).
 */

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Plugin → [old type, list type (or one per old type), held one value unless `multiple`] */
const PLUGINS = {
  media: ['string', 'string[]', false],
  hashtag: ['string', 'string[]', false],
  list: ['string', 'string[]', false],
  profile: ['profile', 'profile[]', false],
  qr: ['string', 'string[]', true],
  payment: ['string', 'string[]', true],
  venue: ['geo', 'geo[]', true],
  'wiki-entity-picker': ['ref', 'ref[]', true],
  reference: ['string', 'string[]', false],
  links: ['string', { string: 'string[]', object: 'object[]' }, true],
};

/** The list type a field of this type gets; undefined when it has one already or none fits */
const listTypeOf = (rule, type) => {
  if (typeof type === 'string' && type.endsWith('[]')) return undefined;
  const listType = rule[1];
  return typeof listType === 'string' ? listType : listType[type ?? 'string'];
};

const SKIP = new Set(['node_modules', 'dist', '.next', '.git', 'coverage']);
const dry = process.argv.includes('--dry');
const report = [];

// ── JSON ─────────────────────────────────────────────────────────────

/** A field converted, or undefined when it isn't a field of a list plugin */
export function convertField(field) {
  const rule = PLUGINS[field?.uiPlugin];
  if (!rule) return undefined;
  const [, , single] = rule;
  const listType = listTypeOf(rule, field.type);
  if (!listType) return undefined;
  const { multiple, ...input } = field.input ?? {};
  const schema = input.value?.schema ?? {};
  const maxItems =
    single && multiple !== true && schema.maxItems === undefined ? { maxItems: 1 } : {};
  const value = Object.keys(maxItems).length
    ? { value: { ...input.value, schema: { ...schema, ...maxItems } } }
    : {};
  const nextInput = { ...input, ...value };
  return {
    ...field,
    type: listType,
    ...(Object.keys(nextInput).length || field.input ? { input: nextInput } : {}),
  };
}

/** Every field of a parsed JSON document converted, wherever it is */
function convertJson(node) {
  if (Array.isArray(node)) return node.map(convertJson);
  if (!node || typeof node !== 'object') return node;
  const converted = convertField(node);
  const own = converted ?? node;
  return Object.fromEntries(Object.entries(own).map(([k, v]) => [k, convertJson(v)]));
}

// ── TypeScript ───────────────────────────────────────────────────────

// @babel/parser from the store: TypeScript 7 has no JavaScript API
const require = createRequire(import.meta.url);
const pnpm = join(dirname(fileURLToPath(import.meta.url)), '../node_modules/.pnpm');
const babelDir = readdirSync(pnpm).find((d) => d.startsWith('@babel+parser@'));
const { parse } = require(join(pnpm, babelDir, 'node_modules/@babel/parser'));

const keyName = (p) =>
  p.type === 'ObjectProperty' && !p.computed
    ? p.key.type === 'Identifier'
      ? p.key.name
      : p.key.type === 'StringLiteral'
        ? p.key.value
        : undefined
    : undefined;

const prop = (object, name) => object.properties.find((p) => keyName(p) === name);

/** A property's string literal, also `'ref' as const` */
const literalOf = (p) => {
  const value = p?.value?.type === 'TSAsExpression' ? p.value.expression : p?.value;
  return value?.type === 'StringLiteral' ? value : undefined;
};

const stringValue = (p) => literalOf(p)?.value;

/** Removing a property with its comma (and its line, when it has one of its own) */
function removal(property, text) {
  let end = property.end;
  while (/[ \t]/.test(text[end] ?? '')) end++;
  if (text[end] === ',') end++;
  const lineStart = text.lastIndexOf('\n', property.start - 1) + 1;
  const ownLine = /^[ \t]*$/.test(text.slice(lineStart, property.start)) && text[end] === '\n';
  return ownLine
    ? { start: lineStart, end: end + 1, text: '' }
    : { start: property.start, end, text: '' };
}

/** Removes `multiple`, or the whole `input` when it held only that */
function dropMultiple(inputProp, multipleProp, rest, needsMax, text) {
  if (rest.length === 0 && !needsMax) return removal(inputProp, text);
  return rest.length > 0 ? removal(multipleProp, text) : undefined;
}

/** Adds `value: { schema: { maxItems: 1 } }` to the field's input, or reports where it can't */
function maxItemsEdit(inputProp, input, typeProp, rest, where) {
  if (input && prop(input, 'value')) {
    report.push(`  has input.value (add maxItems: 1 by hand): ${where}`);
    return undefined;
  }
  if (input) {
    const at = input.start + 1;
    return rest.length
      ? { start: at, end: at, text: ' value: { schema: { maxItems: 1 } },' }
      : { start: input.start, end: input.end, text: '{ value: { schema: { maxItems: 1 } } }' };
  }
  if (inputProp) {
    report.push(`  computed input (add maxItems: 1 by hand): ${where}`);
    return undefined;
  }
  return {
    start: typeProp.end,
    end: typeProp.end,
    text: ', input: { value: { schema: { maxItems: 1 } } }',
  };
}

/** The list type to write, or undefined (reported) when the field has one or it can't be told */
function targetType(rule, typeProp, type, where) {
  if (type?.endsWith('[]')) return undefined;
  if (!typeProp || type === undefined) {
    report.push(`  ${typeProp ? 'computed type' : 'no type'} (left as is): ${where}`);
    return undefined;
  }
  const listType = listTypeOf(rule, type);
  if (!listType) report.push(`  type ${type} (left as is): ${where}`);
  return listType;
}

/** The text edits converting one field literal */
function fieldEdits(object, text, file) {
  const plugin = stringValue(prop(object, 'uiPlugin'));
  const rule = PLUGINS[plugin];
  if (!rule) return [];
  const [, , single] = rule;
  const where = `${file}:${object.loc.start.line}`;
  const typeProp = prop(object, 'type');
  const type = stringValue(typeProp);
  const listType = targetType(rule, typeProp, type, `${where} ${plugin}`);
  if (!listType) return [];
  const edits = [];
  const literal = literalOf(typeProp);
  const quote = text[literal.start];
  edits.push({ start: literal.start, end: literal.end, text: `${quote}${listType}${quote}` });
  const inputProp = prop(object, 'input');
  const input = inputProp?.value?.type === 'ObjectExpression' ? inputProp.value : undefined;
  const multipleProp = input && prop(input, 'multiple');
  const multiple = multipleProp?.value?.type === 'BooleanLiteral' && multipleProp.value.value;
  const rest = input ? input.properties.filter((p) => p !== multipleProp) : [];
  const needsMax = single && !multiple;
  const multipleEdit = multipleProp && dropMultiple(inputProp, multipleProp, rest, needsMax, text);
  if (multipleEdit) edits.push(multipleEdit);
  const maxEdit = needsMax && maxItemsEdit(inputProp, input, typeProp, rest, `${where} ${plugin}`);
  if (maxEdit) edits.push(maxEdit);
  report.push(
    `  ${where} ${plugin}: ${type} → ${listType}${needsMax ? ', maxItems: 1' : ''}${multipleProp ? ', multiple dropped' : ''}`
  );
  return edits;
}

const SKIPPED_KEYS = new Set(['loc', 'leadingComments', 'trailingComments']);

/** A node's child nodes (in arrays too) */
const childNodes = (node) =>
  Object.entries(node)
    .filter(([key, child]) => !SKIPPED_KEYS.has(key) && child && typeof child === 'object')
    .flatMap(([, child]) => (Array.isArray(child) ? child : [child]));

function convertTs(file, text) {
  const ast = parse(text, {
    sourceType: 'module',
    plugins: ['typescript', 'decorators-legacy', ...(file.endsWith('.tsx') ? ['jsx'] : [])],
  });
  const edits = [];
  const visit = (node) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'ObjectExpression' && prop(node, 'uiPlugin')) {
      edits.push(...fieldEdits(node, text, file));
    }
    for (const child of childNodes(node)) visit(child);
  };
  visit(ast.program);
  return edits
    .sort((a, b) => b.start - a.start)
    .reduce((out, edit) => out.slice(0, edit.start) + edit.text + out.slice(edit.end), text);
}

// ── Files ────────────────────────────────────────────────────────────

function convertFile(file) {
  const text = readFileSync(file, 'utf8');
  if (!text.includes('uiPlugin')) return;
  const before = report.length;
  let next = text;
  if (file.endsWith('.json')) {
    const json = JSON.parse(text);
    const converted = convertJson(json);
    if (JSON.stringify(converted) !== JSON.stringify(json)) {
      next = `${JSON.stringify(converted, null, 2)}\n`;
      report.push(`  ${file}: converted`);
    }
  } else {
    next = convertTs(file, text);
  }
  if (next !== text && !dry) writeFileSync(file, next);
  if (report.length > before) console.log(report.splice(before).join('\n'));
}

function walk(path) {
  if (statSync(path).isDirectory()) {
    for (const entry of readdirSync(path)) if (!SKIP.has(entry)) walk(join(path, entry));
  } else if (/\.(tsx?|json)$/.test(path) && !path.endsWith('.d.ts')) {
    convertFile(path);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const path of process.argv.slice(2).filter((a) => a !== '--dry')) walk(path);
}
