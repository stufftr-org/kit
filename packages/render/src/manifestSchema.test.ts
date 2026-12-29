import { ENVELOPE_SCHEMA_ID } from '@stufftr/manifest/envelope';
import { validateValue } from '@stufftr/manifest/schemaValidation';
import { strictInput } from '@stufftr/plugins/components';
import { describe, expect, it } from 'vitest';
import { buildCatalog } from './catalog';
import { manifestJsonSchema } from './manifestSchema';

const text = { type: 'string' };
const schema = manifestJsonSchema(
  buildCatalog({
    components: [
      {
        id: 'str-list',
        tagName: 'str-list',
        slots: ['default', 'end'],
        events: { selected: 'str-select' },
        input: strictInput({
          label: text,
          tags: {
            type: 'object',
            additionalProperties: { anyOf: [text, { type: 'array', items: text }] },
          },
        }),
      },
      {
        id: 'str-page',
        tagName: 'str-page',
        input: strictInput({ src: text }, { required: ['src'] }),
      },
    ],
    fields: [],
    actions: [
      {
        id: 'compose',
        input: { type: 'object', required: ['manifest'], properties: { manifest: text } },
      } as never,
    ],
  })
);

const manifest = (list: object, more: object = {}) => ({
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'page',
  version: '1.0.0',
  body: [
    {
      format: 'json-render@0.24',
      spec: { root: 'list', elements: { list: { type: 'StrList', ...list } } },
    },
  ],
  ...more,
});
const fits = (value: unknown) => validateValue(value, schema).success;

describe('manifestJsonSchema', () => {
  it('takes written props, and expressions at any depth', () => {
    expect(fits(manifest({ props: { label: 'Gigs', tags: { t: 'punk' } } }))).toBe(true);
    expect(
      fits(manifest({ props: { label: { $state: '/a' }, tags: { t: { $state: '/b' } } } }))
    ).toBe(true);
    expect(fits(manifest({ props: { tags: { t: ['a', { $state: '/b' }] } } }))).toBe(true);
  });

  it('refuses unknown props, wrong values, types, slots and events', () => {
    expect(fits(manifest({ props: { lable: 'Gigs' } }))).toBe(false);
    expect(fits(manifest({ props: { label: 3 } }))).toBe(false);
    expect(fits(manifest({ type: 'StrNothing' }))).toBe(false);
    expect(fits(manifest({ slots: { start: ['a'] } }))).toBe(false);
    expect(fits(manifest({ on: { press: { action: 'compose' } } }))).toBe(false);
    expect(fits({ id: 'page', version: '1' })).toBe(false);
  });

  it('asks for the props a component needs', () => {
    expect(fits(manifest({ type: 'StrPage' }))).toBe(false);
    expect(fits(manifest({ type: 'StrPage', props: { src: 'naddr1x' } }))).toBe(true);
  });

  it('checks the params of the actions it knows; others are the app’s own', () => {
    const on = (selected: unknown) => manifest({ slots: { end: ['a'] }, on: { selected } });
    expect(fits(on({ action: 'compose', params: { manifest: 'gig' } }))).toBe(true);
    expect(fits(on([{ action: 'compose', params: {} }]))).toBe(false);
    expect(fits(on({ action: 'my-own', params: { any: 1 } }))).toBe(true);
  });

  it('lets a manifest with a parent name only what it changes', () => {
    const child = { id: 'page-cs', extends: 'page' };
    const spec = { elements: { list: { props: { label: 'Koncerty' } }, gone: null } };
    expect(fits({ ...child, body: [{ format: 'json-render@0.24', spec }] })).toBe(true);
    expect(
      fits({ ...child, persist: { filter: null }, body: [{ format: 'json-render@0.24' }] })
    ).toBe(true);
    expect(fits({ ...child, titel: 'x' })).toBe(false);
  });
});
