import {
  publishToRelays,
  readSources,
  type SignedEvent,
  setDryRun,
  signAndPublish,
} from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '../memoryStore';
import { addSpace, makePublic, publishToSpace, spaceOf, spaces } from './spaces';

const sockets = vi.fn();
vi.stubGlobal(
  'WebSocket',
  class {
    constructor(url: string) {
      sockets(url);
      throw new Error('no relays in this test');
    }
  }
);
let signed = 0;
vi.stubGlobal('window', {
  dispatchEvent: () => true,
  nostr: {
    getPublicKey: async () => 'me',
    signEvent: async (event: object) => ({ ...event, pubkey: 'me', id: `id${signed++}`, sig: '' }),
  },
});

const note = { kind: 1, content: 'hi', tags: [], created_at: 1, pubkey: 'me' };

describe('private spaces', () => {
  afterEach(() => {
    setDryRun(false);
    sockets.mockClear();
  });

  it('get everything a publish signs, with the "-" tag; relays get nothing', async () => {
    const store = memoryStore();
    const space = { id: 'club', name: 'Club', store };
    const remove = addSpace(space);
    expect(spaces()).toEqual([space]);
    const { signedEvent } = await publishToSpace(space, () => signAndPublish(note, ['wss://r']));
    const kept = await store.query([{}]);
    expect(kept.success && kept.data.map((e) => e.tags)).toEqual([[['-']]]);
    expect(sockets).not.toHaveBeenCalled();
    expect(spaceOf(signedEvent.id)?.name).toBe('Club');
    remove();
    expect(spaceOf(signedEvent.id)).toBeUndefined();
    // Later posts are public again
    await publishToRelays(signedEvent, ['wss://r']);
    expect(sockets).toHaveBeenCalled();
  });

  it('leave out what its author deleted in the space (Q40.4 on #560)', async () => {
    const store = memoryStore();
    const space = { id: 'club', name: 'Club', store };
    const remove = addSpace(space);
    const { signedEvent } = await publishToSpace(space, () => signAndPublish(note));
    await publishToSpace(space, () =>
      signAndPublish({ ...note, kind: 5, tags: [['e', signedEvent.id]] })
    );
    const source = readSources().find((s) => s.name === 'space:club');
    expect(await source?.query([{ kinds: [1] }])).toEqual([]);
    remove();
  });

  it('take nothing in test mode', async () => {
    setDryRun(true);
    const space = { id: 's', name: 'S', store: memoryStore() };
    await expect(publishToSpace(space, async () => 1)).rejects.toThrow('Test mode');
  });

  it("make only the author's own events public", async () => {
    const event = { ...note, tags: [['-']], id: 'x', sig: '', pubkey: 'other' } as SignedEvent;
    const made = await makePublic(event, ['wss://r']);
    expect(made.success ? '' : made.error.message).toContain('Only its author');
    expect(sockets).not.toHaveBeenCalled();
  });
});
