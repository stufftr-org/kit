import { describe, expect, it, vi } from 'vitest';

const relays = vi.hoisted(() => ({ events: [] as unknown[], asked: 0 }));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: async (filter: { '#d'?: string[] }) => {
    relays.asked += 1;
    return (relays.events as { tags: string[][] }[]).filter(
      ({ tags }) =>
        !filter?.['#d'] || tags.some(([n, d]) => n === 'd' && filter['#d']?.includes(d ?? ''))
    );
  },
}));

import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import { loadManifestAt, missingParent } from './byAddress';

const author = 'b'.repeat(64);
const envelope = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'notes',
  version: '1.0.0',
  body: [
    {
      format: 'json-render@0.24',
      spec: { root: 'post', elements: { post: { type: 'StrPost', props: {}, children: [] } } },
    },
  ],
};

describe('loadManifestAt (#705)', () => {
  it('doesn’t keep a manifest it didn’t find: the next call asks again', async () => {
    const address = `30078:${author}:stufftr:notes`;
    expect((await loadManifestAt(address)).spec).toBeUndefined();
    relays.events = [
      { ...envelopeToEvent(envelope), pubkey: author, created_at: 1, id: 'e1', sig: '' },
    ];
    expect((await loadManifestAt(address)).spec).toBeDefined();
    // Found: kept
    const asked = relays.asked;
    await loadManifestAt(address);
    expect(relays.asked).toBe(asked);
  });

  it('names a parent it didn’t find, and asks for it again next time (#748)', async () => {
    const parent = `30078:${author}:stufftr:base`;
    const address = `30078:${author}:stufftr:child`;
    const event = (id: string, extend?: string) => ({
      ...envelopeToEvent({ ...envelope, id, ...(extend ? { extends: extend } : {}) }),
      pubkey: author,
      created_at: 1,
      id,
      sig: '',
    });
    relays.events = [event('child', parent)];
    expect(missingParent(await loadManifestAt(address))).toBe(parent);
    relays.events = [event('child', parent), event('base')];
    expect(missingParent(await loadManifestAt(address))).toBeUndefined();
  });

  it('reads an old nostr-post: address as its stufftr: one', async () => {
    relays.events = [
      { ...envelopeToEvent(envelope), pubkey: author, created_at: 1, id: 'e1', sig: '' },
    ];
    expect((await loadManifestAt(`30078:${author}:nostr-post:notes`)).spec).toBeDefined();
  });
});
