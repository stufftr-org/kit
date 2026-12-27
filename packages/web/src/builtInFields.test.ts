import type { NostrPostManifest } from '@stufftr/manifest/types';
import { formJsonSchema } from '@stufftr/plugins/formJson';
import { expect, it } from 'vitest';
import { BUILT_IN_FIELDS } from './builtInFields';

it('built-in fields are in the JSON Schema an AI fills the form by', () => {
  const typeOf = { number: 'number', select: 'enum', checkbox: 'boolean' } as Record<
    string,
    string
  >;
  const manifest = {
    id: 'all',
    version: '1',
    fields: BUILT_IN_FIELDS.map(({ id }) => ({
      id,
      type: typeOf[id] ?? 'string',
      uiPlugin: id,
      required: true,
      mapTo: [],
      ...(id === 'select' ? { input: { options: ['a', 'b'] } } : {}),
    })),
  } as unknown as NostrPostManifest;
  expect(formJsonSchema(manifest).properties).toMatchObject({
    text: { type: 'string' },
    textarea: { type: 'string' },
    number: { type: 'number' },
    select: { enum: ['a', 'b'] },
    checkbox: { type: 'boolean' },
  });
});
