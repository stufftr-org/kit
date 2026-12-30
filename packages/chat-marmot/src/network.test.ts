import { createChat, nip17Transport, textMessage } from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { groupRelay, isUnreachable, marmotNetwork } from './network';
import { testAccount } from './testAccount';
import { marmotTransport } from './transport';

const PUBLIC = 'wss://relay.example.com';
const LOCAL = 'ws://127.0.0.1:7777';
const LAN = 'wss://192.168.1.4';

const isPrivate = (url: string) => /127\.0\.0\.1|192\.168\./.test(url);

const contacted: string[] = [];
let held: SignedEvent[] = [];
// Once: open connections are shared between tests
beforeAll(() => {
  held = installTestRelay(contacted);
});
beforeEach(() => {
  contacted.length = 0;
});

const start = (who = testAccount(), relays: string[] = [PUBLIC]) =>
  createChat({
    signer: who.signer,
    transports: [marmotTransport({ storage: () => who.storage, relays }), nip17Transport()],
    knows: async () => true,
  });

/** Until others can add them: their key packages are on the relay */
const published = (...people: { pubkey: string }[]) =>
  vi.waitFor(() => {
    const authors = held.filter((e) => e.kind === 30443).map((e) => e.pubkey);
    for (const { pubkey } of people) expect(authors).toContain(pubkey);
  });

describe("a group's relays", () => {
  it('are used when public, or when the app lists them', () => {
    const own = new Set([LOCAL]);
    expect(groupRelay('wss://Relay.Example.com/', own)).toBe(PUBLIC);
    expect(groupRelay(`${LOCAL}/`, own)).toBe(LOCAL);
    for (const url of [LAN, 'ws://relay.example.com', 'wss://localhost', 'https://x.example', '']) {
      expect(groupRelay(url, own)).toBeUndefined();
    }
    expect(isUnreachable([LAN, LOCAL], [PUBLIC])).toBe(true);
    expect(isUnreachable([LAN, LOCAL], [LOCAL])).toBe(false);
    expect(isUnreachable([], [PUBLIC])).toBe(false);
  });

  it('answer under the URL given; without a usable one nothing is asked', async () => {
    const network = marmotNetwork({ relaysOf: async () => [] }, [PUBLIC]);
    const event = { id: 'a', kind: 1, pubkey: 'b', created_at: 1, tags: [], content: '', sig: 'c' };
    const answers = await network.publish(['wss://Relay.Example.com/', LAN], event as never);
    expect(answers['wss://Relay.Example.com/']?.ok).toBe(true);
    expect(answers[LAN]).toMatchObject({ from: LAN, ok: false });

    contacted.length = 0;
    expect(await network.request([LAN, LOCAL], { kinds: [1] })).toEqual([]);
    network
      .subscription([LAN], { kinds: [1] })
      .subscribe({ next: () => {} })
      .unsubscribe();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(contacted).toEqual([]);
  });

  it("include the user's own inbox relays, for their other devices' invitations", async () => {
    const network = marmotNetwork({ relaysOf: async () => [LOCAL] }, [PUBLIC]);
    const inbox = await network.getUserInboxRelays('me');
    const event = { id: 'd', kind: 1, pubkey: 'b', created_at: 1, tags: [], content: '', sig: 'c' };
    expect((await network.publish(inbox, event as never))[LOCAL]?.ok).toBe(true);
  });

  it('that are private are never contacted by who was invited; the public one works', async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    // Alice's own app lists the private relays, so her groups are on them
    const a = await start(alice, [PUBLIC, LOCAL, LAN]);
    const b = await start(bob);
    await published(alice, bob);
    contacted.length = 0;
    const chat = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    await vi.waitFor(async () => expect(await b.list()).toHaveLength(1), 10_000);
    expect(chat.relays).toEqual(expect.arrayContaining([PUBLIC, LOCAL, LAN]));
    unwrap(await a.send(chat.id, textMessage('Hi')));
    await vi.waitFor(() => expect(b.messages(chat.id)).toHaveLength(1), 10_000);
    a.stop();

    contacted.length = 0;
    unwrap(await b.send(chat.id, textMessage('Hi back')));
    b.stop();
    const again = await start(bob);
    await vi.waitFor(() => expect(contacted.length).toBeGreaterThan(0));
    unwrap(await again.send(chat.id, textMessage('Still here')));
    expect(contacted.filter(isPrivate)).toEqual([]);
    again.stop();
  }, 60_000);

  it("work on the app's own ws:// relay; elsewhere sending says why it can't", async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    const a = await start(alice, [LOCAL]);
    const b = await start(bob, [LOCAL]);
    await published(alice, bob);
    const chat = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    await vi.waitFor(async () => expect(await b.list()).toHaveLength(1), 10_000);
    unwrap(await a.send(chat.id, textMessage('Hi')));
    await vi.waitFor(() => expect(b.messages(chat.id)).toHaveLength(1), 10_000);
    a.stop();
    b.stop();

    contacted.length = 0;
    const elsewhere = await start(bob);
    const sent = await elsewhere.send(chat.id, textMessage('Hello?'));
    expect(sent.success === false && sent.error.message).toMatch(/can't connect/);
    expect(contacted.filter(isPrivate)).toEqual([]);
    elsewhere.stop();
  }, 60_000);
});
