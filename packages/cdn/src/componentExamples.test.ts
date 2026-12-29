import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { validateValue } from '@stufftr/manifest/schemaValidation';
import { describe, expect, it } from 'vitest';
import { wholeManifestSchema } from './manifestSchema';

// The docs' component pages (#666): one example per component, written by hand
const EXAMPLES = new URL('../../../docs/components/examples/', import.meta.url);
const { schema, types } = wholeManifestSchema();
const exampleOf = (type: string): unknown => {
  const file = new URL(`${type}.json`, EXAMPLES);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
};
/** The example as the docs draw it: the spec as a manifest's body */
const asManifest = (spec: unknown) => ({
  $schema: 'stufftr:manifest@0.1.0',
  id: 'docs-example',
  version: '0.1.0',
  metadata: { name: 'Example' },
  body: [{ format: 'json-render@0.24', spec }],
});

describe("the docs' component examples", () => {
  it('has one for every component', () => {
    expect(types.filter((type) => exampleOf(type) === undefined)).toEqual([]);
  });

  it('has none for a component that is gone', () => {
    const names = readdirSync(EXAMPLES).map((name) => name.replace(/\.json$/, ''));
    expect(names.filter((name) => !types.includes(name))).toEqual([]);
  });

  it.each(types)('%s: its example is a manifest the schema takes, placing it', (type) => {
    const spec = exampleOf(type) as { elements: Record<string, { type: string }> } | undefined;
    if (!spec) return;
    expect(Object.values(spec.elements).map((element) => element.type)).toContain(type);
    const checked = validateValue(asManifest(spec), schema);
    expect(checked.success ? [] : checked.error).toEqual([]);
  });
});
