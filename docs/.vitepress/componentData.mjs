/**
 * The component pages' data, from the manifest JSON Schema the CDN build makes from the
 * components' contracts (packages/cdn/dist/manifest.schema.json) and the examples in
 * components/examples (one spec per component, written by hand).
 */

import { existsSync, readFileSync } from 'node:fs';
import { CODE_ONLY, GROUPS, groupOf } from './componentGroups.mjs';

const SCHEMA = new URL('../../packages/cdn/dist/manifest.schema.json', import.meta.url);
const EXAMPLES = new URL('../components/examples/', import.meta.url);
/** Where the CDN bundle is served; the HTML examples load it from there */
export const CDN = 'https://stufftr.org/kit';

export const loadSchema = () => JSON.parse(readFileSync(SCHEMA, 'utf8'));

/** The component types of the schema: its elements */
export const componentTypes = (schema) => schema.$defs.element.properties.type.enum;

/** A component's example spec ({ root, elements, state? }), or undefined */
export const exampleSpec = (type) => {
  const file = new URL(`${type}.json`, EXAMPLES);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
};

const kebab = (type) => type.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/** The example as a whole manifest: a post type when its root is a `StrPost`, else a page */
export const exampleManifest = (type, spec) => ({
  $schema: 'stufftr:manifest@0.1.0',
  id: `docs-${kebab(type)}`,
  version: '0.1.0',
  metadata: { name: `${type} example` },
  body: [{ format: 'json-render@0.24', spec }],
});

export const isPostType = (spec) => spec.elements[spec.root]?.type === 'StrPost';

/** The prop's own schema, without the expression the manifest schema allows for every value */
const own = (prop) =>
  prop.anyOf?.length === 2 && prop.anyOf[1].$ref === '#/$defs/expression' ? prop.anyOf[0] : prop;

/** A short type of a schema: `string`, `"a" | "b"`, `string[]`, `{ lat: number }`, `object` */
const typeOf = (schema) => {
  if (!schema || typeof schema !== 'object') return 'any';
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.enum) return schema.enum.map((value) => JSON.stringify(value)).join(' | ');
  if (schema.anyOf) return schema.anyOf.map(typeOf).join(' | ');
  if (schema.type === 'array') {
    const items = typeOf(own(schema.items ?? {}));
    return items.includes(' | ') && !items.startsWith('{') ? `(${items})[]` : `${items}[]`;
  }
  if (schema.type === 'object' && schema.properties) {
    const keys = Object.entries(schema.properties).map(([key, value]) => {
      const optional = schema.required?.includes(key) ? '' : '?';
      return `${key}${optional}: ${typeOf(own(value))}`;
    });
    return `{ ${keys.join(', ')} }`;
  }
  if (Array.isArray(schema.type)) return schema.type.join(' | ');
  return schema.type ?? 'any';
};

/** A component's props, slots and events from its element in the schema */
export const contractOf = (schema, type) => {
  const element = schema.$defs[type];
  const props = element.properties.props;
  const required = new Set(props.required ?? []);
  return {
    description: element.description,
    props: Object.entries(props.properties ?? {}).map(([name, prop]) => {
      const inner = own(prop);
      return {
        name,
        type: typeOf(inner),
        description: inner.description ?? prop.description ?? '',
        required: required.has(name),
        default: inner.default,
        bindable: inner['x-bindable'] === true,
      };
    }),
    slots: Object.keys(element.properties.slots?.properties ?? {}),
    events: Object.keys(element.properties.on?.properties ?? {}),
  };
};

/** Every component by group, for the overview and the sidebar */
export const componentGroups = (schema) => {
  const types = componentTypes(schema);
  const named = GROUPS.map(([group, members]) => [
    group,
    members.filter((type) => types.includes(type)),
  ]);
  const other = types.filter((type) => groupOf(type) === 'Other');
  return [...named, ...(other.length > 0 ? [['Other', other]] : [])].filter(
    ([, members]) => members.length > 0
  );
};

export { CODE_ONLY, groupOf };
