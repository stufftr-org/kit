import { memoryStore } from '@stufftr/local';
import { addSpace } from '@stufftr/local/private';
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, expect, it, vi } from 'vitest';
import { mergeItems, openPlaceIds, placeRelays } from './mapItem';
import { nostrSource } from './nostrSource';

const note = {
  id: 'a'.repeat(64),
  pubkey: 'b'.repeat(64),
  sig: 'c'.repeat(128),
  kind: 1,
  created_at: 1,
  content: 'Quiet bench',
  tags: [...'u2fkbh'].map((_, i, all) => ['g', all.slice(0, i + 1).join('')]),
} satisfies SignedEvent;

const query = () =>
  nostrSource({ relays: [] }).query({
    bounds: { south: 50, west: 14.3, north: 50.2, east: 14.6 },
    zoom: 12,
    signal: new AbortController().signal,
    onUpdate: vi.fn(),
  });

let remove = () => {};
afterEach(() => remove());

it('shows posts of a private space like posts on relays, while the space is open', async () => {
  const store = memoryStore();
  await store.publish(note);
  remove = addSpace({ id: 'mine', name: 'Private', store });
  expect(await query()).toMatchObject({ success: true, data: [{ name: 'Quiet bench' }] });
  remove();
  expect(await query()).toEqual({ success: true, data: [] });
});

it('keeps the ids only a private post tells from the page and its relays (review on #727)', async () => {
  const store = memoryStore();
  await store.publish({ ...note, tags: [...note.tags, ['i', 'osm:node:1'], ['i', 'gplace:X']] });
  remove = addSpace({ id: 'mine', name: 'Private', store });
  const found = await query();
  const [item] = found.success ? found.data : [];
  if (!item) throw new Error('no place');
  expect(item.ids).toEqual(['osm:node:1', 'gplace:X']);
  expect(openPlaceIds(item)).toEqual([]);
  expect(placeRelays(item, ['wss://page.example'])).toBeUndefined();
  // Also on the map from elsewhere: what that says is open, in either order
  const bar = { id: 'osm:node:1', name: 'Bar', lat: item.lat, lon: item.lon };
  for (const both of [
    [bar, item],
    [item, bar],
  ]) {
    const [merged] = mergeItems(both);
    expect(merged && openPlaceIds(merged)).toEqual(['osm:node:1']);
    expect(merged && placeRelays(merged, ['wss://page.example'])).toBeUndefined();
  }
  expect(openPlaceIds(bar)).toEqual(['osm:node:1']);
  expect(placeRelays(bar, ['wss://page.example'])).toEqual(['wss://page.example']);
});
