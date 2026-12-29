/**
 * Parts of the example manifests in a page, read from their JSON when the docs build, so a page
 * never holds a copy that could go stale (one source, as README regions are).
 *
 * `<!--@manifest: beerReviewV1#beer,tasting_at-->` becomes a JSON block of those elements of
 * `tools/manifest-creator/lib/manifests/beerReviewV1.json`. Special names:
 * - `@envelope`: the manifest's own keys (id, extends, metadata …), the elements named in its body
 * - `@post.props`: the root element's props; `@post.children`: its children
 * Long lists of objects are cut to their first ones, and the block links the whole file.
 * The site (a markdown-it rule) and llms-full.txt both expand them with this function.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = 'tools/manifest-creator/lib/manifests';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const REPO = 'https://github.com/stufftr-org/kit/blob/main';
const LONGEST_LIST = 6;
const SHOWN = 2;
const PATTERN = /<!--\s*@manifest:\s*([\w-]+)#([^>]+?)\s*-->/g;

/** A long list of objects (an enum's options) cut to its first ones; lists of ids stay whole */
const shortened = (value) => {
  if (Array.isArray(value)) {
    const items = value.map(shortened);
    const long = value.length > LONGEST_LIST && value.every((item) => typeof item === 'object');
    return long ? [...items.slice(0, SHOWN), `… ${value.length - SHOWN} more`] : items;
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shortened(item)]));
  }
  return value;
};

const WIDTH = 80;

/** A value on one line: `{ "a": 1 }`, `[1, 2]` */
function oneLine(value) {
  if (Array.isArray(value)) return `[${value.map(oneLine).join(', ')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(
      ([key, item]) => `${JSON.stringify(key)}: ${oneLine(item)}`
    );
    return entries.length > 0 ? `{ ${entries.join(', ')} }` : '{}';
  }
  return JSON.stringify(value);
}

/** JSON as people write it: an object or list on one line when it fits, else one entry a line */
function formatted(value, indent = '') {
  const flat = oneLine(value);
  if (typeof value !== 'object' || value === null || indent.length + flat.length <= WIDTH)
    return flat;
  const inner = `${indent}  `;
  const entries = Array.isArray(value)
    ? value.map((item) => `${inner}${formatted(item, inner)}`)
    : Object.entries(value).map(
        ([key, item]) => `${inner}${JSON.stringify(key)}: ${formatted(item, inner)}`
      );
  const [open, close] = Array.isArray(value) ? ['[', ']'] : ['{', '}'];
  return `${open}\n${entries.join(',\n')}\n${indent}${close}`;
}

/** The spec's elements a directive names (`@post.props`, `@post.children` or ids) */
function elementsNamed(spec, names, file) {
  // An extending manifest's spec may leave out `root`: its post is still `post`
  const rootId = spec.root ?? 'post';
  const root = spec.elements?.[rootId] ?? {};
  const parts = {};
  for (const name of names) {
    if (name === '@post.props' || name === '@post.children') {
      const key = name === '@post.props' ? 'props' : 'children';
      const empty = key === 'props' ? {} : [];
      parts[rootId] = { ...parts[rootId], type: root.type, [key]: root[key] ?? empty };
      continue;
    }
    const element = spec.elements?.[name];
    if (!element) throw new Error(`@manifest: ${file} has no element "${name}"`);
    parts[name] = element;
  }
  return parts;
}

/** The parts a directive names, as one object */
function excerpt(file, names) {
  const envelope = JSON.parse(readFileSync(`${ROOT}${DIR}/${file}.json`, 'utf8'));
  const { body, ...own } = envelope;
  const spec = body?.[0]?.spec ?? { elements: {} };
  const parts = elementsNamed(
    spec,
    names.filter((name) => name !== '@envelope'),
    file
  );
  if (!names.includes('@envelope')) return shortened(parts);
  // The manifest's own keys, with the elements named in its body
  const shown = Object.keys(parts).length > 0;
  return shortened({
    ...own,
    ...(shown ? { body: [{ format: body?.[0]?.format, spec: { elements: parts } }] } : {}),
  });
}

/** Markdown with its `@manifest` directives expanded into JSON blocks */
export function expandManifestExcerpts(markdown) {
  return markdown.replace(PATTERN, (_all, file, list) => {
    const names = list.split(',').map((name) => name.trim());
    const json = formatted(excerpt(file, names));
    const link = `${REPO}/${DIR}/${file}.json`;
    return `\`\`\`json\n${json}\n\`\`\`\n\n<small>From [${file}.json](${link}).</small>\n`;
  });
}

/** The markdown-it rule: directives expanded before the page is parsed */
export function manifestExcerptsPlugin(md) {
  md.core.ruler.before('normalize', 'manifest-excerpts', (state) => {
    state.src = expandManifestExcerpts(state.src);
  });
}
