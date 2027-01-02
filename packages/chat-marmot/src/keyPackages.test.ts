import { MarmotClient, type MarmotClientOptions } from '@internet-privacy/marmot-ts';
import { createChat, nip17Transport } from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchKeyPackages, LOOKUP_RELAYS, withOldKeyPackages } from './keyPackages';
import { marmotNetwork } from './network';
import { testAccount } from './testAccount';
import { marmotTransport } from './transport';

const APP_RELAYS = ['wss://relay.example'];

/** Relays of which only White Noise's have or keep anything */
function onlyWhiteNoiseHasEvents(): void {
  const Shared = WebSocket;
  // biome-ignore lint/complexity/useArrowFunction: called with `new`
  const Socket = function (url: string) {
    const socket = new Shared(url);
    if (LOOKUP_RELAYS.some((relay) => String(url).startsWith(relay))) return socket;
    socket.send = (raw) => {
      const [type, about] = JSON.parse(String(raw)) as [string, string & { id: string }];
      if (type === 'CLOSE') return;
      const data = JSON.stringify(type === 'EVENT' ? ['OK', about.id, true, ''] : ['EOSE', about]);
      queueMicrotask(() => socket.onmessage?.({ data } as MessageEvent));
    };
    return socket;
  };
  vi.stubGlobal('WebSocket', Socket);
}

afterEach(() => vi.unstubAllGlobals());

describe('key packages', () => {
  it('are found of somebody who is only on White Noise’s relays, who gets the invitation there (#1175)', async () => {
    const contacted: string[] = [];
    const relay = installTestRelay(contacted);
    const [alice, max] = [testAccount(), testAccount()];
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
        tags: LOOKUP_RELAYS.map((url) => [name, url]),
        content: '',
      });
    relay.push(await list(10002, 'r'), await list(10050, 'relay'));
    onlyWhiteNoiseHasEvents();
    const relays = ['wss://app.example']; // not connected yet, so without events
    const marmot = marmotTransport({ storage: () => alice.storage, relays });
    const chat = await createChat({ signer: alice.signer, transports: [marmot, nip17Transport()] });
    // As "New chat" does: both look for him at once
    expect(await chat.choose([max.pubkey])).toMatchObject({ type: 'use', transport: 'marmot' });
    unwrap(await chat.create('marmot', { members: [max.pubkey] }));
    const invitation = (e: SignedEvent) =>
      e.kind === 1059 && e.tags.some(([name, value]) => name === 'p' && value === max.pubkey);
    await vi.waitFor(() => expect(relay.some(invitation)).toBe(true), 10_000);
    chat.stop();

    // Without Marmot, White Noise's relays aren't asked
    contacted.length = 0;
    const plain = await createChat({
      signer: testAccount().signer,
      transports: [nip17Transport()],
    });
    await plain.create('nip17', { members: [testAccount().pubkey] });
    expect(contacted.length).toBeGreaterThan(0);
    expect(contacted.filter((url) => url.includes('whitenoise'))).toEqual([]);
    plain.stop();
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
