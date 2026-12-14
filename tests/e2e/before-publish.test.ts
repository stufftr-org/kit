import { afterAll, describe, expect, it } from 'vitest';
import type { EventBundle, NostrPostManifest } from '../../packages/manifest/src/types';
import { type PublishStepAction, registerAction } from '../../packages/plugins/src/actions';
import { runBeforePublish } from '../../packages/plugins/src/publish';
import { withTags } from '../../packages/posts/src/publish';

const manifest = {
  id: 'hook-test',
  version: '1.0.0',
  fields: [
    {
      id: 'place',
      type: 'string',
      uiPlugin: 'hook-test-plugin',
      mapTo: [{ kind: 1, target: 'content' }],
    },
    {
      id: 'empty',
      type: 'string',
      uiPlugin: 'hook-test-plugin',
      mapTo: [{ kind: 1, target: 'content' }],
    },
    { id: 'text', type: 'string', uiPlugin: 'text', mapTo: [{ kind: 1, target: 'content' }] },
  ],
} as unknown as NostrPostManifest;

// A field action of the plugin's fields (#598), run before publishing for fields with a value
const hookAction: PublishStepAction = {
  id: 'hook-test-action',
  field: 'hook-test-plugin',
  trigger: 'beforePublish',
  run: async ({ value, field, pubkey }) => ({
    tags: [['a', `30818:${pubkey}:${field?.id}-${value}`]],
  }),
};
const undo = registerAction(hookAction);
afterAll(() => undo());
const publish = () => Promise.reject(new Error('the hook publishes nothing'));

describe('beforePublish hooks', () => {
  it('runs hooks of fields with a value and collects their tags', async () => {
    const { tags } = await runBeforePublish(
      manifest,
      { place: 'louvre', empty: '', text: 'hi' },
      { pubkey: 'pk', publish }
    );
    expect(tags).toEqual([['a', '30818:pk:place-louvre']]);
  });

  it('adds the tags to every event of the bundle', () => {
    const bundle = {
      events: [
        { kind: 1, content: '', created_at: 1, pubkey: 'pk', tags: [['t', 'x']] },
        { kind: 30078, content: '', created_at: 1, pubkey: 'pk', tags: [] },
      ],
    } as unknown as EventBundle;
    const result = withTags(bundle, [['a', '30818:pk:x']]);
    expect(result.events.map((e) => e.tags)).toEqual([
      [
        ['t', 'x'],
        ['a', '30818:pk:x'],
      ],
      [['a', '30818:pk:x']],
    ]);
    expect(withTags(bundle, [])).toBe(bundle);
  });
});
