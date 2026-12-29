import type { NostrTag } from '@stufftr/core/nostr/event';
import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchUserRelays, getPublishRelays, publishRelayListUrls, relayListUrls } from './relays';

vi.mock('./fetch', () => ({
  DEFAULT_RELAYS: ['wss://default.example'],
  fetchEvents: vi.fn(),
}));

import { fetchEvents } from './fetch';
import type { SignedEvent } from './index';
import { setKnownPublicKey } from './knownPubkey';
import { clearListCache } from './newestList';

const relayList = (created_at: number, tags: NostrTag[], pubkey = 'pk'): SignedEvent => ({
  id: `${pubkey}${created_at}`,
  pubkey,
  sig: 'sig',
  kind: 10002,
  created_at,
  content: '',
  tags,
});

describe('relayListUrls', () => {
  it('uses the newest list, read and write relays, without trailing slashes', () => {
    const urls = relayListUrls([
      relayList(1, [['r', 'wss://old.example']]),
      relayList(2, [
        ['r', 'wss://a.example/', 'read'],
        ['r', 'wss://b.example', 'write'],
        ['r', 'wss://a.example'],
        ['client', 'x'],
      ]),
    ]);
    expect(urls).toEqual(['wss://a.example', 'wss://b.example']);
  });

  it('merges the newest list of each author', () => {
    const urls = relayListUrls([
      relayList(1, [['r', 'wss://a.example']], 'alice'),
      relayList(1, [['r', 'wss://b.example']], 'bob'),
    ]);
    expect(urls).toEqual(['wss://a.example', 'wss://b.example']);
  });

  it('returns [] without a relay list', () => {
    expect(relayListUrls([])).toEqual([]);
  });
});

describe('fetchUserRelays', () => {
  beforeEach(() => {
    clearListCache();
    (fetchEvents as Mock).mockReset();
  });

  it('puts user relays first, then the given relays', async () => {
    (fetchEvents as Mock).mockResolvedValue([relayList(1, [['r', 'wss://mine.example/', 'read']])]);
    expect(await fetchUserRelays('pk', ['wss://x.example'])).toEqual([
      'wss://mine.example',
      'wss://x.example',
    ]);
  });

  it('caches lookups per pubkey', async () => {
    (fetchEvents as Mock).mockResolvedValue([relayList(1, [['r', 'wss://mine.example']])]);
    await fetchUserRelays('pk');
    await fetchUserRelays(['pk']);
    expect(fetchEvents).toHaveBeenCalledTimes(1);
  });

  it('waits for every relay, so an old list from the first one doesn’t stand (#767)', async () => {
    const old = relayList(1, [['r', 'wss://old.example']]);
    const current = relayList(2, [['r', 'wss://current.example']]);
    // As fetchEvents answers: the first relay's events, or with waitForAll everyone's
    (fetchEvents as Mock).mockImplementation(async (_filter, _relays, options) =>
      options?.waitForAll ? [old, current] : [old]
    );
    expect(await fetchUserRelays('pk', [])).toEqual(['wss://current.example']);
    expect(await getPublishRelays('pk', [])).toEqual(['wss://current.example']);
  });

  it('looks up again after a lookup that found no list (relays down or slow)', async () => {
    (fetchEvents as Mock).mockResolvedValueOnce([]);
    expect(await fetchUserRelays('pk')).toEqual(['wss://default.example']);
    (fetchEvents as Mock).mockResolvedValueOnce([relayList(1, [['r', 'wss://mine.example']])]);
    expect(await fetchUserRelays('pk')).toEqual(['wss://mine.example', 'wss://default.example']);
    expect(fetchEvents).toHaveBeenCalledTimes(2);
  });

  // Showing someone's posts must not reach the reader's device or network (#758)
  it("leaves out others' private relays, and keeps the user's own", async () => {
    (fetchEvents as Mock).mockImplementation(async ({ authors: [pubkey] }) => [
      relayList(
        1,
        [
          ['r', 'ws://127.0.0.1:8080'],
          ['r', 'wss://192.168.1.1'],
          ['r', `wss://${pubkey}.example/`],
        ],
        pubkey
      ),
    ]);
    setKnownPublicKey('me');
    try {
      expect(await fetchUserRelays('other')).toEqual([
        'wss://other.example',
        'wss://default.example',
      ]);
      expect(await getPublishRelays('other')).not.toContain('ws://127.0.0.1:8080');
      const own = ['ws://127.0.0.1:8080', 'wss://192.168.1.1', 'wss://me.example'];
      expect(await fetchUserRelays('me')).toEqual([...own, 'wss://default.example']);
      expect(await getPublishRelays('me')).toEqual([...own, 'wss://default.example']);
    } finally {
      setKnownPublicKey(undefined);
    }
  });

  it('falls back to the given relays on error', async () => {
    (fetchEvents as Mock).mockRejectedValue(new Error('offline'));
    expect(await fetchUserRelays('pk')).toEqual(['wss://default.example']);
  });
});

describe('publishRelayListUrls', () => {
  it('uses write and unmarked relays', () => {
    const urls = publishRelayListUrls([
      relayList(1, [
        ['r', 'wss://read.example', 'read'],
        ['r', 'wss://write.example/', 'write'],
        ['r', 'wss://both.example'],
      ]),
    ]);
    expect(urls).toEqual(['wss://write.example', 'wss://both.example']);
  });

  it('uses all relays when every relay is marked read', () => {
    const urls = publishRelayListUrls([
      relayList(1, [
        ['r', 'wss://a.example', 'read'],
        ['r', 'wss://b.example', 'read'],
      ]),
    ]);
    expect(urls).toEqual(['wss://a.example', 'wss://b.example']);
  });
});

describe('getPublishRelays', () => {
  beforeEach(() => {
    clearListCache();
    (fetchEvents as Mock).mockReset();
  });

  it('puts the user write relays first, then the given relays', async () => {
    (fetchEvents as Mock).mockResolvedValue([
      relayList(1, [
        ['r', 'wss://read.example', 'read'],
        ['r', 'wss://write.example', 'write'],
      ]),
    ]);
    expect(await getPublishRelays('pk', ['wss://x.example'])).toEqual([
      'wss://write.example',
      'wss://x.example',
    ]);
  });

  it('merges the signer relays with the relay list', async () => {
    (fetchEvents as Mock).mockResolvedValue([relayList(1, [['r', 'wss://list.example']])]);
    vi.stubGlobal('window', {
      nostr: {
        getRelays: async () => ({
          'wss://signer.example/': { read: true, write: true },
          'wss://readonly.example': { read: true, write: false },
        }),
      },
    });
    try {
      expect(await getPublishRelays('pk', ['wss://x.example'])).toEqual([
        'wss://signer.example',
        'wss://list.example',
        'wss://x.example',
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('falls back to the given relays without a relay list', async () => {
    (fetchEvents as Mock).mockResolvedValue([]);
    expect(await getPublishRelays('pk')).toEqual(['wss://default.example']);
  });
});
