// @vitest-environment happy-dom

import type { PostField } from '@stufftr/manifest/types';
import { afterEach, describe, expect, it } from 'vitest';
import './fieldFrame';
import type { StrFieldFrame } from './fieldFrame';

afterEach(() => document.body.replaceChildren());

const rating: PostField = {
  id: 'rating',
  type: 'number',
  uiPlugin: '',
  mapTo: [],
  input: { step: 0.5, value: { schema: { type: 'number', minimum: 1, maximum: 5 } } },
};

async function frameOf(field: PostField) {
  const frame = document.createElement('str-field-frame') as StrFieldFrame;
  frame.field = field;
  document.body.append(frame);
  await frame.updateComplete;
  const values: unknown[] = [];
  frame.addEventListener('str-value-changed', (e) =>
    values.push((e as CustomEvent<{ value: unknown }>).detail.value)
  );
  const input = frame.shadowRoot?.querySelector('input') as HTMLInputElement;
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('change'));
  };
  return { input, values, type };
}

describe('<str-field-frame> number fields', () => {
  it('keeps a number within the schema’s minimum and maximum, on the input’s step', async () => {
    const { input, values, type } = await frameOf(rating);
    expect([input.min, input.max, input.step]).toEqual(['1', '5', '0.5']);
    for (const text of ['9', '0', '2.7', '3', '', 'x']) type(text);
    expect(values).toEqual([5, 1, 2.5, 3, null, null]);
  });

  it('takes any number without limits', async () => {
    const { input, values, type } = await frameOf({
      id: 'n',
      type: 'number',
      uiPlugin: '',
      mapTo: [],
    });
    expect(input.hasAttribute('min')).toBe(false);
    type('-12.34');
    expect(values).toEqual([-12.34]);
  });
});
