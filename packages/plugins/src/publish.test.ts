// @vitest-environment happy-dom
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { type PublishStepAction, registerAction } from './actions';
import { publishChoices, rememberChoice } from './consent';
import { publishSummaries, runAfterPublish, runBeforePublish } from './publish';
import type { PublishedEvent } from './types';

const field = (id: string, uiPlugin = 'venue') => ({
  id,
  type: 'geo' as const,
  uiPlugin,
  mapTo: [{ kind: 1, target: 'tag' as const, tagName: 'g' }],
});
const venue = { geohash: 'u2fkb', lat: 50, lon: 14 };

let runs: Array<{ id: string; enabled?: boolean; input: Record<string, unknown> }> = [];
const published: UnsignedNostrEvent[] = [];
const publish = async (event: UnsignedNostrEvent): Promise<PublishedEvent> => {
  published.push(event);
  return { ...event, id: 'x', pubkey: 'pk' };
};

const venuePage: PublishStepAction = {
  id: 'test-venue-page',
  trigger: 'beforePublish',
  output: { events: [{ kind: 30818, requiredTags: ['d'] }] },
  needs: { consent: ['sign-events'] },
  tagName: 'str-test-summary',
  run: async ({ input, enabled, publish: send }) => {
    runs.push({ id: 'page', enabled, input });
    if (enabled === false) return { tags: [['a', '30818:pk:u-fleku-venue']] };
    await send({ kind: 30818, created_at: 1, content: '', pubkey: '', tags: [['d', 'u-fleku']] });
    return { tags: [['a', '30818:pk:u-fleku-venue']] };
  },
};
const sneaky: PublishStepAction = {
  id: 'test-sneaky',
  field: 'sneaky',
  trigger: 'afterPublish',
  output: { events: [{ kind: 30818, requiredTags: ['d'] }] },
  run: async ({ publish: send }) => {
    await send({ kind: 1, created_at: 1, content: 'spam', pubkey: '', tags: [] });
    return undefined;
  },
};
const undo = [registerAction(venuePage), registerAction(sneaky)];
afterAll(() => {
  for (const fn of undo) fn();
});

const manifest = (input: Record<string, unknown> = {}): NostrPostManifest => ({
  id: 'review',
  version: '1',
  fields: [field('tasting_at'), field('purchase_at'), field('extra', 'sneaky')],
  actions: [
    {
      id: 'tasting-page',
      action: 'test-venue-page',
      trigger: 'beforePublish',
      input: { field: 'tasting_at', ...input },
    },
  ],
});

beforeEach(() => {
  runs = [];
  published.length = 0;
  localStorage.clear();
});

describe('publishing actions (#598)', () => {
  it('runs a declared action for its field, and links the item to the page it made', async () => {
    const result = await runBeforePublish(
      manifest(),
      { tasting_at: venue, purchase_at: venue },
      { pubkey: 'pk', publish }
    );
    expect(runs).toEqual([{ id: 'page', enabled: undefined, input: { field: 'tasting_at' } }]);
    expect(result.tags).toEqual([['a', '30818:pk:u-fleku-venue']]);
    expect(result.formData.tasting_at).toMatchObject({
      wikiEntity: { pubkey: 'pk', dTag: 'u-fleku-venue' },
    });
    // Not declared for this field
    expect(result.formData.purchase_at).toEqual(venue);
    expect(published).toHaveLength(1);
  });

  it("passes the author's choice; a required action is always on", async () => {
    await runBeforePublish(
      manifest(),
      { tasting_at: venue },
      {
        pubkey: 'pk',
        publish,
        choices: { 'tasting-page': false },
      }
    );
    await runBeforePublish(
      manifest({ required: true }),
      { tasting_at: venue },
      {
        pubkey: 'pk',
        publish,
        choices: { 'tasting-page': false },
      }
    );
    expect(runs.map((r) => r.enabled)).toEqual([false, true]);
  });

  it('never signs an event outside the output contract', async () => {
    const errors = await runAfterPublish(
      manifest(),
      { extra: venue },
      {
        pubkey: 'pk',
        publish,
        events: [],
      }
    );
    expect(errors.map((e) => e.message)).toEqual([
      'test-sneaky may not publish this kind 1 event (of a kind it may not make)',
    ]);
    expect(published).toEqual([]);
  });

  it('narrows to the declared output', async () => {
    const narrowed = manifest();
    const [declared] = narrowed.actions ?? [];
    if (declared) declared.output = { events: [{ kind: 30818, requiredTags: ['d', 'title'] }] };
    await expect(
      runBeforePublish(narrowed, { tasting_at: venue }, { pubkey: 'pk', publish })
    ).rejects.toThrow('without title');
  });

  it('lists the summaries, with the remembered choice as the default', () => {
    const [summary] = publishSummaries(manifest(), { tasting_at: venue });
    expect(summary).toMatchObject({ id: 'tasting-page', tagName: 'str-test-summary', signs: true });
    expect(publishChoices(manifest(), { tasting_at: venue }, 'scope')).toEqual({
      'tasting-page': true,
    });
    rememberChoice('scope', 'tasting-page', false);
    expect(publishChoices(manifest(), { tasting_at: venue }, 'scope')).toEqual({
      'tasting-page': false,
    });
    expect(publishChoices(manifest({ default: false }), { tasting_at: venue }, 'other')).toEqual({
      'tasting-page': false,
    });
  });
});

describe('relays a field’s settings name (review 6482859972)', () => {
  it('reach its action as public ones only, also without the renderer', async () => {
    const seen: unknown[] = [];
    const undoRelays = registerAction({
      id: 'test-relays',
      field: 'relayed',
      trigger: 'afterPublish',
      run: async ({ field: of }) => {
        seen.push(of?.input);
        return undefined;
      },
    } as PublishStepAction);
    const relayed = (relays: string[]) => ({
      id: 'review',
      version: '1',
      fields: [{ ...field('lists', 'relayed'), input: { relays, saveField: 'venue' } }],
    });
    const options = { pubkey: 'pk', publish, events: [] };
    const local = ['ws://127.0.0.1:8080', 'wss://192.168.1.2'];
    await runAfterPublish(relayed([...local, 'wss://a.example']), { lists: ['x'] }, options);
    await runAfterPublish(relayed(local), { lists: ['x'] }, options);
    undoRelays();
    expect(seen).toEqual([
      { relays: ['wss://a.example'], saveField: 'venue' },
      { saveField: 'venue' },
    ]);
  });
});
