import type { FieldPlugin } from '@stufftr/plugins/types';
import { describe, expect, it } from 'vitest';
import type { PropertyContext } from './components';
import { postFieldOf } from './registry';

const stars = { id: 'stars', type: ['number', 'number[]'] } as unknown as FieldPlugin;
const ctx = (id: string): PropertyContext => ({ id, mode: 'compose', state: {} });

describe('postFieldOf', () => {
  it('takes the contract, the texts and the plugin’s own input from the props', () => {
    const props = {
      label: 'Rating',
      description: 'How good',
      placeholder: 3,
      schema: { type: 'integer', maximum: 5 },
      required: true,
      mapTo: [{ tag: 'rating' }],
      mapBehavior: 'first-active',
      attachTo: 'photo',
      checks: [{ type: 'required' }],
      value: 2,
      showNumber: true,
    };
    expect(postFieldOf(stars, props, ctx('rating'))).toEqual({
      id: 'rating',
      type: 'number',
      uiPlugin: 'stars',
      input: { showNumber: true, value: { schema: { type: 'integer', maximum: 5 } } },
      mapTo: [{ tag: 'rating' }],
      mapBehavior: 'first-active',
      required: true,
      metadata: { label: 'Rating', description: 'How good' },
      attachTo: 'photo',
    });
  });

  it('keeps an empty input and mapTo, and takes the list type for an array schema', () => {
    expect(postFieldOf(stars, { schema: { type: 'array' } }, ctx('a'))).toEqual({
      id: 'a',
      type: 'number[]',
      uiPlugin: 'stars',
      input: { value: { schema: { type: 'array' } } },
      mapTo: [],
    });
    expect(postFieldOf(stars, {}, ctx('b'))).toEqual({
      id: 'b',
      type: 'number',
      uiPlugin: 'stars',
      input: {},
      mapTo: [],
    });
  });

  it('takes a written type and any mapBehavior as written', () => {
    expect(postFieldOf(stars, { type: 'text', mapBehavior: 'other' }, ctx('c'))).toEqual({
      id: 'c',
      type: 'text',
      uiPlugin: 'stars',
      input: {},
      mapTo: [],
      mapBehavior: 'other',
    });
  });
});
