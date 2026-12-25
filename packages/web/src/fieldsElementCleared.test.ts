// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './fieldsElement';

type Fields = HTMLElement & {
  manifest: unknown;
  value: Record<string, unknown>;
  updateComplete: Promise<boolean>;
  _set: (fieldId: string, value: unknown) => void;
};

describe('<str-post-fields> (review 6471350205)', () => {
  it('a cleared field with a default stays cleared, until the app gives other values', async () => {
    const element = document.createElement('str-post-fields') as Fields;
    element.manifest = {
      id: 'cleared-test',
      version: '1.0.0',
      fields: [
        {
          id: 'size',
          type: 'string',
          uiPlugin: 'text',
          input: { value: { schema: { default: 'M' } } },
          mapTo: [],
        },
      ],
    };
    document.body.append(element);
    await element.updateComplete;
    const frame = () => element.shadowRoot?.querySelector('str-field-frame') as { value?: unknown };
    expect(frame().value).toBe('M');
    element._set('size', undefined);
    await element.updateComplete;
    expect(element.value).toEqual({});
    expect(frame().value).toBeUndefined();
    element.value = {};
    await element.updateComplete;
    expect(frame().value).toBe('M');
    element.remove();
  });
});
