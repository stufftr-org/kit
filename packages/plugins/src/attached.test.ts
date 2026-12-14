import { coordinateEvents } from '@stufftr/manifest/coordinator';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { afterAll, describe, expect, it } from 'vitest';
import { type ExtractAction, registerAction, type TextEventAction } from './actions';
import { attachedActions, prepareFormData } from './attached';

const manifest: NostrPostManifest = {
  id: 'test',
  version: '1.0.0',
  publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
  fields: [
    {
      id: 'content',
      type: 'string',
      uiPlugin: 'textarea',
      mapTo: [{ kind: 1, target: 'content' }],
    },
    {
      id: 'tags',
      type: 'string[]',
      uiPlugin: 'hashtag',
      attachTo: 'content',
      mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
    },
    {
      id: 'more',
      type: 'string[]',
      uiPlugin: 'hashtag',
      mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
    },
  ],
};

const undo = [
  registerAction<ExtractAction>({
    id: 'hashtag-extract',
    field: 'hashtag',
    trigger: 'input',
    run: ({ field, formData, from }) => {
      const text = from && typeof formData[from] === 'string' ? (formData[from] as string) : '';
      const tags = [...text.matchAll(/#(\w+)/g)].map((m) => (m[1] as string).toLowerCase());
      return tags.length ? { [field.id]: tags } : {};
    },
  }),
  registerAction<TextEventAction>({
    id: 'hashtag-paste',
    field: 'hashtag',
    trigger: 'paste',
    run: async () => {},
  }),
];
afterAll(() => {
  for (const fn of undo) fn();
});

describe('field actions on the text a field is attached to (#598)', () => {
  it('extracts from the text before the post is built', () => {
    const formData = prepareFormData(manifest, { content: 'Check out #nostr and #bitcoin!' });
    expect(formData.tags).toEqual(['nostr', 'bitcoin']);
    // Not attached: nothing to read
    expect(formData.more).toBeUndefined();
    const result = coordinateEvents(manifest, formData);
    expect(result.success && result.data.events[0]?.tags).toContainEqual(['t', 'nostr']);
  });

  it('offers the attached fields’ actions on the text field', () => {
    const offered = attachedActions(manifest, 'content', { trigger: 'paste' });
    expect(offered.map((o) => [o.action.id, o.field.id])).toEqual([['hashtag-paste', 'tags']]);
    expect(attachedActions(manifest, 'more', { trigger: 'paste' })).toEqual([]);
  });
});
