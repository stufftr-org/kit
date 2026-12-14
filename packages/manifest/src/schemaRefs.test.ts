import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { describe, expect, it } from 'vitest';
import { FORMAT_DEFS_ID } from './formatDefs';
import { loadManifest } from './loader';
import { refsAreSafe } from './schemaRefs';
import { schemaIsUsable, validateValue } from './schemaValidation';

const cyclic = [
  { $ref: '#' },
  { $defs: { a: { $ref: '#/$defs/b' }, b: { $ref: '#/$defs/a' } }, $ref: '#/$defs/a' },
  { $defs: { b: { $ref: '#/$defs/b/$ref' } }, $ref: '#/$defs/b' },
  { allOf: [{ $ref: '#' }] },
  { anyOf: [{ type: 'string' }, { not: { $ref: '#' } }] },
  // biome-ignore lint/suspicious/noThenProperty: JSON Schema's `then`
  { if: { $ref: '#/$defs/x' }, $defs: { x: { then: { $ref: '#/$defs/x' } } } },
];

describe('$ref cycles (#651)', () => {
  it.each(cyclic.map((schema) => [JSON.stringify(schema), schema]))(
    'refuses %s',
    (_name, schema) => {
      expect(refsAreSafe(schema)).toBe(false);
      // Rather than overflowing the stack: every value fails with a `$ref` issue
      expect(validateValue(1, schema as JsonSchema)).toEqual({
        success: false,
        error: [{ keyword: '$ref', location: '' }],
      });
    }
  );

  it('allows recursion that goes into the value', () => {
    const tree = {
      type: 'object',
      properties: { name: { type: 'string' }, children: { type: 'array', items: { $ref: '#' } } },
    };
    expect(refsAreSafe(tree)).toBe(true);
    expect(
      validateValue({ name: 'a', children: [{ name: 'b', children: [] }] }, tree).success
    ).toBe(true);
    expect(validateValue({ children: [{ name: 1 }] }, tree).success).toBe(false);
  });

  it('allows refs to the shared definitions', () => {
    expect(schemaIsUsable({ $ref: `${FORMAT_DEFS_ID}#/$defs/date` })).toBe(true);
    expect(
      validateValue({ start: '2026-12-14' }, { $ref: `${FORMAT_DEFS_ID}#/$defs/date` }).success
    ).toBe(true);
  });

  it('fails a ref to nothing or a schema nested too deep, without throwing', () => {
    expect(validateValue(1, { $ref: '#/$defs/missing' }).success).toBe(false);
    let deep: JsonSchema = { type: 'number' };
    for (let i = 0; i < 20000; i++) deep = { allOf: [deep] };
    expect(validateValue(1, deep).success).toBe(false);
  });

  it("can't replace a registered document by its $id", () => {
    const hijack = {
      $id: FORMAT_DEFS_ID,
      $defs: { date: true },
      $ref: '#/$defs/date',
    };
    validateValue('x', hijack);
    // The shared definition still checks dates
    expect(validateValue('x', { $ref: `${FORMAT_DEFS_ID}#/$defs/date` }).success).toBe(false);
  });

  it('is a load issue at the field', () => {
    const manifest = {
      format: 2,
      id: 'm',
      version: '1',
      fields: [
        {
          id: 'x',
          uiPlugin: 'text',
          input: { value: { schema: { $ref: '#' } } },
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    };
    expect(loadManifest(manifest).issues.map((i) => [i.code, i.path])).toContainEqual([
      'schema-ref',
      '/fields/0/input/value/schema',
    ]);
  });
});
