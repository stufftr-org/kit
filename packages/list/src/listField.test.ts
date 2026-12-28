import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@stufftr/signer', () => import('./testRelay.testHelpers').then((m) => m.signerMock));

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { type PublishEvent, registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';
import { runAfterPublish } from '@stufftr/plugins/publish';
import type { PostField } from '@stufftr/plugins/types';
import { itemsToSave, listFieldPlugin, listSaveAction, unsavable } from './listField';
import { createList, onListPublished } from './lists';
import { relay, signerMock } from './testRelay.testHelpers';

registerAction(listSaveAction);

/** The composer's publish: signs and publishes, failing when no relay took it */
const publish: PublishEvent = async (event) => {
  const { signedEvent, publishResults } = await signerMock.signAndPublish(event as never, [
    'wss://r',
  ]);
  if (publishResults.success === 0) throw new Error('No relay accepted the event');
  return signedEvent;
};

const field = (input: Record<string, unknown> = {}): PostField =>
  ({
    id: 'lists',
    type: 'string[]',
    uiPlugin: 'list',
    mapTo: [{ kind: 1, target: 'tag' }],
    input,
  }) as PostField;

const venueValue = {
  name: 'Tap House',
  wikiEntity: {
    pubkey: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    dTag: 'tap-house-venue',
  },
};
const venueAddress =
  '30818:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb:tap-house-venue';
const post = {
  id: 'post1',
  kind: 1,
  pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
  created_at: 1,
  tags: [],
  content: '',
};

beforeEach(() => relay.reset());

describe('list field', () => {
  it('saves the entity of saveField, else the post itself', () => {
    const ctx = { formData: { venue: venueValue }, events: [post] };
    expect(itemsToSave(field({ saveField: 'venue' }), ctx)).toEqual([
      { tag: 'a', value: venueAddress, relay: undefined },
    ]);
    // A picked entity (wiki-entity picker value)
    expect(
      itemsToSave(field({ saveField: 'beer' }), {
        formData: {
          beer: {
            dTag: 'pliny-beer',
            resolvedPubkey: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
          },
        },
        events: [],
      })
    ).toEqual([
      {
        tag: 'a',
        value: '30818:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc:pliny-beer',
        relay: undefined,
      },
    ]);
    // One without a page, by its ids
    const unlinked = { dTag: '', resolvedPubkey: '', displayName: 'Kout', unlinked: true };
    const manifest = { id: 'm', version: '1', fields: [{ id: 'beer', type: 'ref[]', mapTo: [] }] };
    const saved = (externalIds: string[]) =>
      itemsToSave(field({ saveField: 'beer' }), {
        formData: { beer: [{ ...unlinked, externalIds }] },
        events: [],
        manifest: manifest as never,
      });
    expect(saved(['untappd:beer:5', 'https://kout.example'])).toEqual([
      { tag: 'i', value: 'untappd:beer:5', others: [{ id: 'https://kout.example' }] },
    ]);
    expect(saved([])).toEqual([]);
    expect(itemsToSave(field(), ctx)).toEqual([{ tag: 'e', value: 'post1', relay: undefined }]);
  });

  it('adds nothing to the post', () => {
    expect(listFieldPlugin.serializeValue?.(['new:x'])).toBe('');
  });

  it('after publishing, saves to an existing list, a preset not created yet and a new list', async () => {
    const existing = await createList({ title: 'Pubs' });
    if (!existing.success) throw existing.error;
    const manifest = {
      id: 'venue-review',
      version: '1',
      fields: [
        {
          id: 'venue',
          type: 'geo[]',
          uiPlugin: 'venue',
          input: {
            value: { schema: { maxItems: 1 } },
            wikiEntity: {
              id: 'venue-e',
              version: '1',
              lists: [{ id: 'visited', label: 'Visited' }],
              listType: 'venue',
              fields: [],
            },
          },
          mapTo: [{ kind: 1, target: 'tag' }],
          // The venue's entity manifest names the list (its title comes from there)
        },
        field({ saveField: 'venue' }),
      ],
    };
    const formData = {
      // As runBeforePublish returns it: the venue linked to its page
      venue: venueValue,
      lists: [
        existing.data.address,
        '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:stufftr:venue:visited',
        'new:Date night',
      ],
    };
    const errors = await runAfterPublish(manifest as never, formData, {
      pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      events: [post],
      publish,
    });
    expect(errors).toEqual([]);

    const sets = relay.events.filter((e) => e.kind === 30003);
    const newest = (d: string) =>
      sets.filter((e) => e.tags.some((t) => t[0] === 'd' && t[1] === d)).at(-1);
    expect(newest(existing.data.dTag)?.tags).toContainEqual(['a', venueAddress]);
    expect(newest('stufftr:venue:visited')?.tags).toEqual([
      ['d', 'stufftr:venue:visited'],
      ['title', 'Visited'],
      ['a', venueAddress],
    ]);
    const dateNight = sets.find((e) =>
      e.tags.some((t) => t[0] === 'title' && t[1] === 'Date night')
    );
    expect(dateNight?.tags).toContainEqual(['a', venueAddress]);
  });

  it("reports a list it couldn't save to, without stopping the others", async () => {
    relay.accept = false;
    const errors = await runAfterPublish(
      { id: 'm', version: '1', fields: [field({ saveField: 'venue' })] } as never,
      { venue: venueValue, lists: ['new:A'] },
      {
        pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        events: [post],
        publish,
      }
    );
    expect(errors.map((e) => e.message)).toEqual([
      'Saving to lists failed (A: No relay accepted the event)',
    ]);
  });

  // #691: a ticked list was ignored silently when the place had no page
  it('reports the lists it couldn’t save to when what it saves has no page; with one, saves', async () => {
    const pubkey = 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
    const manifest = {
      id: 'm',
      version: '1',
      fields: [
        { id: 'venue', type: 'geo', metadata: { label: 'Place' } },
        field({ saveField: 'venue' }),
      ],
    } as never;
    const newPlace = { name: 'Tap House' };
    const errors = await runAfterPublish(
      manifest,
      { venue: newPlace, lists: ['new:Want to go'] },
      { pubkey, events: [post], publish }
    );
    expect(errors.map((e) => e.message)).toEqual([
      'Not saved to Want to go: the place has no page and no id',
    ]);
    // With its page: saved, and a list field hears of the list (its count)
    const heard: number[] = [];
    const stop = onListPublished((list) => heard.push(list.items.length));
    const saved = await runAfterPublish(
      manifest,
      { venue: venueValue, lists: ['new:Want to go'] },
      { pubkey, events: [post], publish }
    );
    stop();
    expect(saved).toEqual([]);
    expect(heard).toEqual([1]);
  });

  // Review 6482859972: a format that only runs its actions publishes no post to save
  it('reports the lists when it saves the post and none was published', async () => {
    const errors = await runAfterPublish(
      { id: 'm', version: '1', fields: [field({})] } as never,
      { lists: ['new:Want to go'] },
      { pubkey: 'e'.repeat(64), events: [], publish }
    );
    expect(errors.map((e) => e.message)).toEqual([
      'Not saved to Want to go: no post was published',
    ]);
  });

  it('tells the form before publishing (unsavable)', () => {
    const f = field({ saveField: 'venue' });
    expect(unsavable(f, ['new:A'], { venue: { name: 'Tap House' } })).toBe(true);
    expect(unsavable(f, ['new:A'], { venue: venueValue })).toBe(false);
    // Its field plugin gives an id to save it by, without a page (#472)
    const manifest = {
      id: 'review',
      version: '1',
      fields: [{ id: 'venue', type: 'geo[]', uiPlugin: 'known-place', mapTo: [] }],
    } as unknown as NostrPostManifest;
    const of = (value: unknown) => {
      const { osmId } = value as { osmId?: string };
      return osmId ? { id: `osm:node:${osmId}` } : undefined;
    };
    registerField({ id: 'known-place', type: 'geo[]', ids: { schemes: ['osm'], of } });
    expect(unsavable(f, ['new:A'], { venue: { osmId: '1' } }, manifest)).toBe(false);
    expect(unsavable(f, ['new:A'], { venue: { geohash: 'u2s1' } }, manifest)).toBe(true);
    expect(unsavable(f, null, { venue: { name: 'Tap House' } })).toBe(false);
  });
});
