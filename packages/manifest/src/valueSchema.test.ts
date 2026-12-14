import { describe, expect, it } from 'vitest';
import type { PostField } from './types';
import {
  allowsSeveral,
  fieldDefault,
  isListField,
  listValue,
  replacesShortForm,
  schemaNumber,
  validateFieldValue,
  valueSchema,
} from './valueSchema';

const field = (type: PostField['type'], input?: PostField['input']): PostField => ({
  id: 'f',
  type,
  uiPlugin: 'test',
  ...(input ? { input } : {}),
  mapTo: [{ kind: 30078, target: 'content', path: 'f' }],
});
const valid = (f: PostField, value: unknown) => validateFieldValue(f, value).success;

describe('valueSchema: short forms', () => {
  it('expands JSON types and ours (a $ref to the shared definitions)', () => {
    expect(valueSchema(field('number'))).toEqual({ type: 'number' });
    expect(valueSchema(field('geo'))).toEqual({
      $ref: 'https://stufftr.org/format/2/defs#/$defs/geo',
    });
  });

  it('takes the enum from the options, and a list of them with enum[]', () => {
    const options = ['ipa', { value: 'stout', label: 'Stout' }];
    expect(valueSchema(field('enum', { options }))).toEqual({ enum: ['ipa', 'stout'] });
    expect(valueSchema(field('enum[]', { options }))).toEqual({
      type: 'array',
      items: { enum: ['ipa', 'stout'] },
    });
  });

  it('refines the short form with a schema without its own type; replaces it with one', () => {
    const stars = field('number', { value: { schema: { minimum: 1, maximum: 5, default: 3 } } });
    expect(valueSchema(stars)).toEqual({ type: 'number', minimum: 1, maximum: 5, default: 3 });
    expect(schemaNumber(stars, 'maximum')).toBe(5);
    expect(fieldDefault(stars)).toBe(3);
    expect(replacesShortForm(stars)).toBe(false);
    const own = field('number', { value: { schema: { type: 'integer' } } });
    expect(valueSchema(own)).toEqual({ type: 'integer' });
    expect(replacesShortForm(own)).toBe(true);
  });
});

describe('validateFieldValue: the values plugins give', () => {
  it("'object' is one object, 'object[]' a list of them (#651)", () => {
    expect(valid(field('object'), { type: 'link', value: 'https://a.b' })).toBe(true);
    expect(valid(field('object'), [{ a: 1 }, { b: 2 }])).toBe(false);
    expect(valid(field('object'), 'text')).toBe(false);
    expect(valid(field('object[]'), [{ a: 1 }, { b: 2 }])).toBe(true);
    expect(valid(field('object[]'), [{ a: 1 }, null])).toBe(false);
    expect(valid(field('object[]'), [[{ a: 1 }]])).toBe(false);
    expect(valid(field('object[]'), { a: 1 })).toBe(false);
  });

  it("'string' is one text, 'string[]' a list of them (#651)", () => {
    expect(valid(field('string'), 'a')).toBe(true);
    expect(valid(field('string'), ['a', 'b'])).toBe(false);
    expect(valid(field('string[]'), ['a', 'b'])).toBe(true);
    expect(valid(field('string[]'), 'a')).toBe(false);
    expect(valid(field('string[]'), [{ a: 1 }])).toBe(false);
  });

  it('limits a list by maxItems', () => {
    const one = field('ref[]', { value: { schema: { maxItems: 1 } } });
    expect(valueSchema(one)).toEqual({
      type: 'array',
      items: { $ref: 'https://stufftr.org/format/2/defs#/$defs/ref' },
      maxItems: 1,
    });
    expect(valid(one, ['30818:abc:a'])).toBe(true);
    expect(valid(one, ['30818:abc:a', '30818:abc:b'])).toBe(false);
    expect(isListField(one)).toBe(true);
    expect(allowsSeveral(one)).toBe(false);
    expect(allowsSeveral(field('ref[]'))).toBe(true);
    expect(allowsSeveral(field('ref'))).toBe(false);
    expect(listValue('a')).toEqual(['a']);
    expect(listValue(['a'])).toEqual(['a']);
    expect(listValue(undefined)).toEqual([]);
  });

  it("'geo', 'ref', 'date', 'profile'", () => {
    expect(valid(field('geo'), 'u2fkbc')).toBe(true);
    expect(valid(field('geo'), { geohash: 'u2fk', name: 'Bar' })).toBe(true);
    expect(valid(field('geo'), 'not a geohash')).toBe(false);
    expect(valid(field('ref'), '30818:abc:page')).toBe(true);
    expect(valid(field('ref'), { dTag: 'x', resolvedPubkey: '' })).toBe(true);
    expect(valid(field('ref[]'), [{ dTag: 'x', resolvedPubkey: '' }])).toBe(true);
    expect(valid(field('ref'), ' ')).toBe(false);
    expect(valid(field('ref'), [])).toBe(false);
    expect(valid(field('date'), { start: '2026-12-13' })).toBe(true);
    expect(valid(field('date'), { start: ' ' })).toBe(false);
    const pubkey = 'a'.repeat(64);
    expect(valid(field('profile'), { pubkey, role: 'host' })).toBe(true);
    expect(valid(field('profile[]'), [{ pubkey }, { pubkey }])).toBe(true);
    expect(valid(field('profile[]'), [{ pubkey }, { pubkey: 'npub1x' }])).toBe(false);
  });

  it('words the issue', () => {
    const stars = field('number', { value: { schema: { maximum: 5 } } });
    expect(validateFieldValue(stars, 6)).toEqual({
      success: false,
      error: { field: 'f', message: 'Must be at most 5', code: 'INVALID_VALUE' },
    });
  });
});
