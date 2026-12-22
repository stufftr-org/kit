import { memoryStore } from '@stufftr/local';
import { addSpace } from '@stufftr/local/private';
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, expect, it, vi } from 'vitest';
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
