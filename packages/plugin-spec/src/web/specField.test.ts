// @vitest-environment happy-dom

import type { StrTree } from '@stufftr/ui/web/tree';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyBody } from '../core';
import '../web';
import type { StrSpecInput, StrSpecView } from './specField';

afterEach(() => document.body.replaceChildren());

describe('<str-spec-input> and <str-spec-view> (#560)', () => {
  it('edits the body in the spec editor, firing the new body', async () => {
    const input = document.createElement('str-spec-input') as StrSpecInput;
    input.value = emptyBody();
    input.formData = { id: 'my-page', version: '1.0.0' };
    document.body.append(input);
    await input.updateComplete;
    const editor = input.shadowRoot?.querySelector('str-spec-editor');
    expect(editor).not.toBeNull();
    const values: unknown[] = [];
    input.addEventListener('str-value-changed', (e) =>
      values.push((e as CustomEvent).detail.value)
    );
    const body = [{ format: 'json-render@0.24', spec: { root: 'x', elements: {} } }];
    editor?.dispatchEvent(
      new CustomEvent('str-spec-change', { detail: { manifest: { id: 'my-page', body } } })
    );
    expect(values).toEqual([body]);
  });

  it('shows the elements as a read-only tree', async () => {
    const view = document.createElement('str-spec-view') as StrSpecView;
    view.value = [
      {
        format: 'json-render@0.24',
        spec: {
          root: 'page',
          elements: {
            page: { type: 'StrSplit', props: {}, children: [], slots: { start: ['feed'] } },
            feed: { type: 'StrFeed', props: {}, children: [] },
          },
        },
      },
    ];
    document.body.append(view);
    await view.updateComplete;
    const tree = view.shadowRoot?.querySelector('str-tree') as StrTree;
    expect(tree.items).toEqual([
      {
        id: 'page',
        label: 'page (StrSplit)',
        children: [{ id: 'feed', label: 'feed (StrFeed)', note: 'start' }],
      },
    ]);
  });
});
