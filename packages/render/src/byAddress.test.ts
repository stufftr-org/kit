import { describe, expect, it, vi } from 'vitest';

const relays = vi.hoisted(() => ({ events: [] as unknown[], asked: 0 }));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: async () => {
    relays.asked += 1;
    return relays.events;
  },
}));

import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import { loadManifestAt } from './byAddress';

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

  it('reads an old nostr-post: address as its stufftr: one', async () => {
    relays.events = [
      { ...envelopeToEvent(envelope), pubkey: author, created_at: 1, id: 'e1', sig: '' },
    ];
    expect((await loadManifestAt(`30078:${author}:nostr-post:notes`)).spec).toBeDefined();
  });
});
