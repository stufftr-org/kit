// @vitest-environment happy-dom

import type { PostField } from '@stufftr/manifest/types';
import { afterEach, describe, expect, it } from 'vitest';
import './input';
import './view';

afterEach(() => document.body.replaceChildren());

const lineup = {
  id: 'lineup',
  type: 'object[]',
  uiPlugin: 'group',
  mapTo: [{ kind: 1, target: 'table' }],
  input: {
    fields: [
      { id: 'band', type: 'string', uiPlugin: 'text' },
      { id: 'guest', type: 'boolean', uiPlugin: 'checkbox' },
      { id: 'from', type: 'string', uiPlugin: 'text', visible: { $item: 'guest', eq: true } },
      {
        id: 'fee',
        type: 'number',
        uiPlugin: 'number',
        visible: { $state: '/post/paid', eq: true },
      },
    ],
  },
} as unknown as PostField;
const rows = [
  { band: 'A', guest: true, from: 'Prague' },
  { band: 'B', guest: false, from: 'Brno' },
  { band: 'C', from: 'Plzeň' },
];

describe('a group’s fields with `visible` (#907)', () => {
  it('shows a field by its own row, or by the post in every row', async () => {
    const input = document.createElement('str-group-input');
    // A field of the post with the same name says nothing about the rows
    Object.assign(input, { field: lineup, value: rows, formData: { guest: true } });
    document.body.append(input);
    const drawn = async () => {
      await input.updateComplete;
      const forms = [...(input.shadowRoot?.querySelectorAll('str-post-fields') ?? [])];
      return Promise.all(
        forms.map(async (form) => {
          await form.updateComplete;
          const frames = [...(form.shadowRoot?.querySelectorAll('str-field-frame') ?? [])];
          return frames.map((frame) => (frame as unknown as { field: PostField }).field.id);
        })
      );
    };
    const [without, all] = [
      ['band', 'guest'],
      ['band', 'guest', 'from'],
    ];
    expect(await drawn()).toEqual([all, without, without]);
    input.value = rows.map((row, i) => (i === 1 ? { ...row, guest: true } : row));
    expect(await drawn()).toEqual([all, all, without]);
    input.formData = { paid: true };
    expect(await drawn()).toEqual([
      [...all, 'fee'],
      [...all, 'fee'],
      [...without, 'fee'],
    ]);
  });

  it('leaves a hidden field’s cell empty in the viewed post', async () => {
    const view = document.createElement('str-group-view');
    Object.assign(view, { field: lineup, value: rows });
    document.body.append(view);
    await view.updateComplete;
    const lines = [...(view.shadowRoot?.querySelectorAll('tbody tr') ?? [])];
    expect(lines.map((line) => line.querySelectorAll('td')[2]?.textContent?.trim())).toEqual([
      'Prague',
      '',
      '',
    ]);
  });
});
