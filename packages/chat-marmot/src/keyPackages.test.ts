import { MarmotClient, type MarmotClientOptions } from '@internet-privacy/marmot-ts';
import { CHAT_LOOKUP_RELAYS, inboxRelays } from '@stufftr/chat';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchKeyPackages, withOldKeyPackages } from './keyPackages';
import { marmotNetwork } from './network';
import { testAccount } from './testAccount';

const APP_RELAYS = ['wss://relay.example'];

/** Relays of which only White Noise's have anything */
function onlyWhiteNoiseHasEvents(): void {
  const Shared = WebSocket;
  // biome-ignore lint/complexity/useArrowFunction: called with `new`
  const Socket = function (url: string) {
    const socket = new Shared(url);
    if (CHAT_LOOKUP_RELAYS.some((relay) => String(url).startsWith(relay))) return socket;
    socket.send = (raw) => {
      const [type, id] = JSON.parse(String(raw)) as [string, string];
      const data = JSON.stringify(['EOSE', id]);
      if (type === 'REQ') queueMicrotask(() => socket.onmessage?.({ data } as MessageEvent));
    };
    return socket;
  };
  vi.stubGlobal('WebSocket', Socket);
}

afterEach(() => vi.unstubAllGlobals());

describe('key packages', () => {
  it('and the inbox are found of somebody who is only on White Noise’s relays (#1175)', async () => {
    const relay = installTestRelay();
    const max = testAccount();
    const client = new MarmotClient({
      signer: max.signer as unknown as MarmotClientOptions['signer'],
      network: marmotNetwork({ relaysOf: async () => [] }, APP_RELAYS),
      database: max.storage.database,
      clientId: '1'.repeat(64),
    });
    await client.keyPackages.create({ relays: APP_RELAYS });
    const list = (kind: number, name: string) =>
      max.signer.signEvent({
        kind,
        created_at: 1,
        tags: CHAT_LOOKUP_RELAYS.map((url) => [name, url]),
        content: '',
      });
    relay.push(await list(10002, 'r'), await list(10050, 'relay'));
    onlyWhiteNoiseHasEvents();
    expect([...(await fetchKeyPackages([max.pubkey], APP_RELAYS)).keys()]).toEqual([max.pubkey]);
    expect(await inboxRelays(max.pubkey, APP_RELAYS)).toEqual(CHAT_LOOKUP_RELAYS);
  }, 30_000);

  it('in the format from before marmot-ts 0.10 count as too old, for another encryption not', async () => {
    const relay = installTestRelay();
    const [old, other] = [testAccount(), testAccount()];
    const unreadable = (who: typeof old, encryption: string) =>
      who.signer.signEvent({
        kind: 30443,
        created_at: 1,
        tags: [
          ['d', '1'.repeat(64)],
          ['mls_ciphersuite', encryption],
        ],
        content: 'AAEAASC+',
      });
    relay.push(await unreadable(old, '0x0001'), await unreadable(other, '0x0020'));
    const people = [old.pubkey, other.pubkey];
    const relays = ['wss://old.example']; // connections to the others are the first test's
    expect((await fetchKeyPackages(people, relays)).size).toBe(0);
    expect(await withOldKeyPackages(people, relays)).toEqual([old.pubkey]);
  }, 30_000);
});
