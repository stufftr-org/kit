import type { NostrTag } from '@stufftr/core/nostr/event';
import type { SignedEvent } from '@stufftr/signer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatSigner, EventTemplate } from './types';

const relays = vi.hoisted(() => ({ queryRelays: vi.fn(), publishToRelays: vi.fn() }));
vi.mock('@stufftr/local', async (original) => ({
  ...(await original<object>()),
  queryRelays: relays.queryRelays,
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<object>()),
  publishToRelays: relays.publishToRelays,
  fetchUserRelays: async () => ['wss://relay.example'],
  getPublishRelays: async () => ['wss://relay.example'],
}));

import { muteList } from './muteList';

const [me, ann, ben, cat] = ['1', '2', '3', '4'].map((c) => c.repeat(64)) as [
  string,
  string,
  string,
  string,
];
const SECRET = 'secret:';
const signer: ChatSigner = {
  getPublicKey: async () => me,
  signEvent: async (event: EventTemplate) => ({
    ...{ ...event, tags: event.tags as NostrTag[] },
    ...{ id: 'new', pubkey: me, sig: '' },
  }),
  nip44: {
    encrypt: async (_to, text) => SECRET + text,
    decrypt: async (_from, text) => {
      if (!text.startsWith(SECRET)) throw new Error('Not NIP-44');
      return text.slice(SECRET.length);
    },
  },
};
const list = (created_at: number, tags: NostrTag[], hidden?: string[][]): SignedEvent => ({
  ...{ id: `${created_at}`, kind: 10000, pubkey: me, sig: '', created_at, tags },
  content: hidden ? SECRET + JSON.stringify(hidden) : '',
});
const published = () => relays.publishToRelays.mock.calls[0]?.[0] as SignedEvent;

beforeEach(() => {
  vi.clearAllMocks();
  relays.publishToRelays.mockResolvedValue({ success: 1, results: [] });
});

describe('the mute list on Nostr', () => {
  it('is read with its private part, the newest one', async () => {
    relays.queryRelays.mockResolvedValue([
      list(5, [['p', ann]], [['p', ben]]),
      list(1, [['p', cat]]),
    ]);
    expect(await muteList(signer).read()).toEqual({ people: [ann, ben], at: 5, isWhole: true });
  });

  it('says when its private part can’t be read', async () => {
    const old = { ...list(5, [['p', ann]]), content: 'abc?iv=def' };
    relays.queryRelays.mockResolvedValue([old]);
    expect(await muteList(signer).read()).toEqual({ people: [ann], at: 5, isWhole: false });
    expect((await muteList(signer).change(ben, true, 0)).success).toBe(false);
    expect(relays.publishToRelays).not.toHaveBeenCalled();
  });

  it('gets a person in private, and keeps all else', async () => {
    const at = Math.floor(Date.now() / 1000) + 100;
    const open: NostrTag[] = [
      ['p', ann],
      ['t', 'spam'],
    ];
    relays.queryRelays.mockResolvedValue([list(at, open, [['word', 'casino']])]);
    const result = await muteList(signer).change(ben, true, 0);
    expect(result).toEqual({
      success: true,
      data: { people: [ann, ben], at: at + 1, isWhole: true },
    });
    expect(published()).toMatchObject({
      created_at: at + 1,
      tags: open,
      content: `${SECRET}${JSON.stringify([
        ['word', 'casino'],
        ['p', ben],
      ])}`,
    });
    expect(JSON.stringify(published().tags)).not.toContain(ben);
  });

  it('loses a person wherever they are on it', async () => {
    relays.queryRelays.mockResolvedValue([list(5, [['p', ann]], [['p', ann]])]);
    expect(await muteList(signer).change(ann, false, 0)).toMatchObject({ data: { people: [] } });
    expect(published()).toMatchObject({ tags: [], content: '' });
  });

  it('is started when there is none, but not when the relays can’t say or have an older one', async () => {
    const lists = muteList(signer);
    relays.queryRelays.mockResolvedValue(null);
    expect((await lists.change(ann, true, 0)).success).toBe(false);
    relays.queryRelays.mockResolvedValue([list(5, [])]);
    expect((await lists.change(ann, true, 6)).success).toBe(false);
    expect(relays.publishToRelays).not.toHaveBeenCalled();
    relays.queryRelays.mockResolvedValue([]);
    expect((await lists.change(ann, true, 0)).success).toBe(true);
  });
});
