import { addReadSource, isDryRun, type SignedEvent, setDryRun } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { followRelays, sendTo } from './relays';

const sockets: string[] = [];

/** A relay that takes every event */
class Relay {
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  constructor(readonly url: string) {
    sockets.push(url);
    queueMicrotask(() => this.onopen?.());
  }
  send(data: string): void {
    const [type, event] = JSON.parse(data) as [string, { id: string }];
    if (type !== 'EVENT') return;
    queueMicrotask(() => this.onmessage?.({ data: JSON.stringify(['OK', event.id, true, '']) }));
  }
  close(): void {}
}

afterEach(() => {
  setDryRun(false);
  vi.unstubAllGlobals();
});

describe('messages in test mode', () => {
  it('go to no relay, and none took them', async () => {
    vi.stubGlobal('WebSocket', Relay);
    setDryRun(true);
    expect(isDryRun()).toBe(true);
    const event = {
      id: 'a',
      pubkey: 'b',
      kind: 1059,
      created_at: 1,
      tags: [],
      content: '',
      sig: '',
    };
    expect(await sendTo(event, ['wss://relay.example'])).toBe(false);
    expect(sockets).toEqual([]);
    setDryRun(false);
    expect(await sendTo(event, ['wss://relay.example'])).toBe(true);
    expect(sockets).toEqual(['wss://relay.example']);
  });
});

describe('following relays', () => {
  it('starts with what the read sources have (an offline cache, sample events), each once', async () => {
    const message = (id: string): SignedEvent => ({
      id,
      pubkey: 'b',
      kind: 42,
      created_at: 1,
      tags: [['e', 'channel']],
      content: id,
      sig: '',
    });
    const asked: unknown[] = [];
    const remove = addReadSource({
      name: 'samples',
      query: async (filters) => {
        asked.push(filters);
        return [message('m1'), message('m2'), message('m1')];
      },
    });
    const got: [string, string][] = [];
    const stop = followRelays(
      [],
      () => [{ kinds: [42], '#e': ['channel'] }],
      (event, from) => got.push([event.id, from])
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    stop();
    remove();
    expect(asked).toEqual([[{ kinds: [42], '#e': ['channel'] }]]);
    expect(got).toEqual([
      ['m1', 'samples'],
      ['m2', 'samples'],
    ]);
  });
});
