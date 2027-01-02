import { MarmotClient, type MarmotClientOptions } from '@internet-privacy/marmot-ts';
import {
  type Chat,
  createChat,
  deletion,
  groupKeys,
  nip17Transport,
  switchTransport,
  textMessage,
  timeline,
} from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { marmotNetwork } from './network';
import { type MarmotStorage, memoryStorage } from './storage';
import { type TestAccount, testAccount } from './testAccount';
import { marmotTransport } from './transport';

const start = (who: TestAccount, storage: MarmotStorage = who.storage): Promise<Chat> =>
  createChat({
    signer: who.signer,
    transports: [marmotTransport({ storage: () => storage }), nip17Transport()],
    knows: async () => true,
  });

describe('Marmot chats', () => {
  let relay: SignedEvent[] = [];
  beforeAll(() => {
    relay = installTestRelay();
  });

  it('carry messages both ways, without the signer for each, also after a restart', async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    const [a, b] = [await start(alice), await start(bob)];
    await vi.waitFor(() => expect(relay.filter((e) => e.kind === 30443)).toHaveLength(2));
    expect(await a.choose([bob.pubkey])).toMatchObject({ type: 'use', transport: 'marmot' });

    const chat = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    expect([...chat.members].sort()).toEqual([alice.pubkey, bob.pubkey].sort());
    await vi.waitFor(async () => expect(await b.list()).toHaveLength(1), 10_000);

    const before = alice.signed.length;
    unwrap(await a.send(chat.id, textMessage('Hi from MLS')));
    await vi.waitFor(() => expect(b.messages(chat.id)).toHaveLength(1), 10_000);
    unwrap(await b.send(chat.id, textMessage('Hi back')));
    await vi.waitFor(() => expect(a.messages(chat.id)).toHaveLength(2), 10_000);
    expect(alice.signed.length).toBe(before);
    expect(JSON.stringify(relay)).not.toContain('Hi from MLS');

    // Members share a secret others don't have
    const secrets = await Promise.all([a, b].map((c) => c.exportSecret(chat.id, 'test')));
    expect(unwrap(secrets[0] as never)).toEqual(unwrap(secrets[1] as never));

    // Files open for members
    const data = new TextEncoder().encode('a photo');
    const file = unwrap(await a.prepareFile(chat.id, { data, name: 'p.jpg', type: 'image/jpeg' }));
    expect(new TextDecoder().decode(file.data)).not.toContain('a photo');
    const sent = unwrap(await a.send(chat.id, file.toMessage('https://blobs.example/x')));
    await vi.waitFor(() => expect(b.messages(chat.id).map((m) => m.id)).toContain(sent.id), 10_000);
    expect(b.attachments(sent)).toMatchObject([{ type: 'image/jpeg', name: 'p.jpg' }]);
    const opened = unwrap(await b.openFile(sent, file.data));
    expect(new TextDecoder().decode(opened)).toBe('a photo');

    // A restart keeps the group
    b.stop();
    const again = await start(bob);
    unwrap(await again.send(chat.id, textMessage('Back again')));
    await vi.waitFor(
      () => expect(timeline(a.messages(chat.id)).map((e) => e.text)).toContain('Back again'),
      10_000
    );
  }, 60_000);

  it('aren’t offered to somebody whose keys can’t be used any more (#1036)', async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    const [a, b] = [await start(alice), await start(bob)];
    await vi.waitFor(
      () => expect(relay.some((e) => e.pubkey === bob.pubkey && e.kind === 30443)).toBe(true),
      10_000
    );
    expect(await a.choose([bob.pubkey])).toMatchObject({ type: 'use', transport: 'marmot' });
    const later = Date.now() + 100 * 86_400_000;
    const now = vi.spyOn(Date, 'now').mockReturnValue(later);
    expect(await a.choose([bob.pubkey])).toMatchObject({
      type: 'needsChoice',
      missing: [bob.pubkey],
      outdated: [bob.pubkey],
    });
    now.mockRestore();
    a.stop();
    b.stop();
  }, 30_000);

  it('aren’t offered to somebody whose app uses another encryption (#1171)', async () => {
    const [alice, max] = [testAccount(), testAccount()];
    const a = await start(alice);
    const m = new MarmotClient({
      signer: max.signer as unknown as MarmotClientOptions['signer'],
      network: marmotNetwork({ relaysOf: async () => [] }, ['wss://relay.example']),
      database: memoryStorage().database,
      clientId: '1'.repeat(64),
    });
    await m.keyPackages.create({
      relays: ['wss://relay.example'],
      ciphersuite: 'MLS_128_DHKEMX25519_CHACHA20POLY1305_SHA256_Ed25519',
    });
    expect(relay.some((e) => e.pubkey === max.pubkey && e.kind === 30443)).toBe(true);
    const choice = await a.choose([max.pubkey]);
    expect(choice).toMatchObject({ type: 'needsChoice', missing: [max.pubkey] });
    expect(choice).not.toHaveProperty('outdated'); // opening it again wouldn't help
    a.stop();
  }, 30_000);

  it('are made once when a chat with somebody is switched to them twice (#1040)', async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    const [a, b] = [await start(alice), await start(bob)];
    await vi.waitFor(
      () => expect(relay.some((e) => e.pubkey === bob.pubkey && e.kind === 30443)).toBe(true),
      10_000
    );
    const { members } = unwrap(await a.create('nip17', { members: [bob.pubkey] }));
    const first = await switchTransport(a, members, 'marmot');
    expect(first).toMatchObject({ type: 'open', conversation: { transport: 'marmot' } });
    expect(await switchTransport(a, members, 'marmot')).toEqual(first);
    const marmot = async () =>
      (await b.list()).filter((s) => s.conversation.transport === 'marmot').length;
    await vi.waitFor(async () => expect(await marmot()).toBe(1), 10_000);
    a.stop();
    b.stop();
  }, 60_000);

  it('delete a message for everyone also where marmot-ts keeps it', async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    const [a, b] = [await start(alice), await start(bob)];
    const devices = () =>
      relay.filter((e) => e.kind === 30443 && [alice.pubkey, bob.pubkey].includes(e.pubkey));
    await vi.waitFor(() => expect(devices()).toHaveLength(2), 10_000);
    const chat = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    await vi.waitFor(() => expect(b.conversation(chat.id)).toBeDefined(), 10_000);
    const sent = unwrap(await a.send(chat.id, textMessage('Oops')));
    const kept = async (who: TestAccount) => {
      const group = await who.storage.database.groups.open(chat.target);
      return (await group.messages.query({})).map((m) => m.content);
    };
    await vi.waitFor(async () => expect(await kept(bob)).toContain('Oops'), 10_000);
    unwrap(await a.send(chat.id, deletion(sent)));
    for (const who of [alice, bob]) {
      await vi.waitFor(async () => expect(await kept(who)).not.toContain('Oops'), 10_000);
    }
    a.stop();
    b.stop();
  }, 60_000);

  it('open a file first opened after the group changed many times', async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    const [a, b] = [await start(alice), await start(bob)];
    const devices = () =>
      relay.filter((e) => e.kind === 30443 && [alice.pubkey, bob.pubkey].includes(e.pubkey));
    await vi.waitFor(() => expect(devices()).toHaveLength(2), 10_000);
    const { id } = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    await vi.waitFor(() => expect(b.conversation(id)).toBeDefined(), 10_000);
    const data = new TextEncoder().encode('a photo');
    const file = unwrap(await a.prepareFile(id, { data, name: 'p.jpg', type: 'image/jpeg' }));
    const sent = unwrap(await a.send(id, file.toMessage('https://blobs.example/y')));
    await vi.waitFor(() => expect(b.messages(id)).toHaveLength(1), 10_000);
    // MLS itself keeps the keys of 5 changes
    for (let days = 1; days <= 8; days++) {
      const after = days * 86_400;
      unwrap(await a.setDisappearing(id, after));
      await vi.waitFor(() => expect(b.conversation(id)?.disappearAfter).toBe(after), 10_000);
    }
    const opened = unwrap(await b.openFile(sent, file.data));
    expect(new TextDecoder().decode(opened)).toBe('a photo');
    a.stop();
    b.stop();
  }, 60_000);

  it("reach every device of the people in them, also the sender's own", async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    const packages = () =>
      relay.filter((e) => e.kind === 30443 && [alice.pubkey, bob.pubkey].includes(e.pubkey));
    const a = await start(alice);
    const others = [
      await start(alice, memoryStorage()),
      await start(bob),
      await start(bob, memoryStorage()),
    ];
    await vi.waitFor(() => expect(packages()).toHaveLength(4), 10_000);
    const { id, members } = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    expect([...members].sort()).toEqual([alice.pubkey, bob.pubkey].sort());

    const texts = (chat: Chat) => timeline(chat.messages(id)).map((e) => e.text);
    for (const device of others) {
      await vi.waitFor(() => expect(device.conversation(id)).toBeDefined(), 10_000);
    }
    unwrap(await a.send(id, textMessage('To all of you')));
    for (const device of others) {
      await vi.waitFor(() => expect(texts(device)).toEqual(['To all of you']), 10_000);
    }
    // Any of them answers, and all read it
    unwrap(await (others[2] as Chat).send(id, textMessage('From the second phone')));
    for (const device of [a, ...others]) {
      await vi.waitFor(() => expect(texts(device)).toHaveLength(2), 10_000);
    }
    expect((await a.list())[0]?.conversation.members).toHaveLength(2);
  }, 60_000);

  it('hand out the keys of a private space, also to who joins later', async () => {
    const [alice, bob, carol] = [testAccount(), testAccount(), testAccount()];
    const [a, b, c] = [await start(alice), await start(bob), await start(carol)];
    const people = [alice, bob, carol].map((p) => p.pubkey);
    await vi.waitFor(() => {
      const ready = relay.filter((e) => e.kind === 30443).map((e) => e.pubkey);
      expect(people.every((p) => ready.includes(p))).toBe(true);
    }, 10_000);
    const { id } = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    await vi.waitFor(() => expect(b.conversation(id)).toBeDefined(), 10_000);
    const [keysA, keysB] = [groupKeys(a, id), groupKeys(b, id)];
    const first = unwrap(await keysA.rotate());
    await vi.waitFor(() => expect(keysB.ring()).toEqual([first]), 10_000);
    expect(timeline(b.messages(id))).toEqual([]);

    unwrap(await a.invite(id, carol.pubkey));
    await vi.waitFor(() => expect(c.conversation(id)).toBeDefined(), 10_000);
    const keysC = groupKeys(c, id);
    expect(keysC.ring()).toEqual([]);
    unwrap(await keysC.request());
    await vi.waitFor(() => expect(keysC.ring()).toEqual([first]), 10_000);

    // Someone left: the admin's app makes new keys, and the old ones still open what was written
    unwrap(await b.leave(id));
    await vi.waitFor(() => expect(keysC.ring().map((s) => s.generation)).toEqual([2, 1]), 20_000);
  }, 60_000);

  it('have a timer for everyone that only admins set, and that removes older messages too', async () => {
    const [alice, bob, carol] = [testAccount(), testAccount(), testAccount()];
    const [a, b, c] = [await start(alice), await start(bob), await start(carol)];
    const people = [alice, bob, carol].map((p) => p.pubkey);
    await vi.waitFor(() => {
      const ready = relay.filter((e) => e.kind === 30443).map((e) => e.pubkey);
      expect(people.every((p) => ready.includes(p))).toBe(true);
    }, 10_000);
    const { id } = unwrap(await a.create('marmot', { members: [bob.pubkey, carol.pubkey] }));
    await vi.waitFor(() => expect(c.conversation(id)).toBeDefined(), 10_000);
    unwrap(await a.send(id, textMessage('Before the timer')));
    await vi.waitFor(() => expect(c.messages(id)).toHaveLength(1), 10_000);
    await vi.waitFor(() => expect(b.messages(id)).toHaveLength(1), 10_000);

    // In a group only the admins (who made it) set it
    expect(await c.disappearing(id)).toEqual({ scope: 'chat', canChange: false });
    expect((await c.setDisappearing(id, 300)).success).toBe(false);

    // A timer shorter than the message's age: it goes everywhere
    const later = Date.now() + 301_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    unwrap(await a.setDisappearing(id, 300));
    expect(await a.disappearing(id)).toEqual({ after: 300, scope: 'chat', canChange: true });
    expect(timeline(a.messages(id))).toEqual([]);
    await vi.waitFor(() => expect(c.conversation(id)?.disappearAfter).toBe(300), 10_000);
    await vi.waitFor(() => expect(timeline(c.messages(id))).toEqual([]), 40_000);
    vi.restoreAllMocks();
  }, 60_000);

  it('asks the user when someone has no Marmot, instead of going lower by itself', async () => {
    const [alice, carol] = [testAccount(), testAccount()];
    const a = await start(alice);
    // Carol has only a NIP-17 app
    const c = await createChat({ signer: carol.signer, transports: [nip17Transport()] });
    unwrap(await c.create('nip17', { members: [alice.pubkey] }));
    await c.send((await c.list())[0]?.conversation.id ?? '', textMessage('x'));
    const choice = await a.choose([carol.pubkey]);
    expect(choice).toMatchObject({
      type: 'needsChoice',
      best: 'marmot',
      missing: [carol.pubkey],
      alternatives: [{ id: 'nip17' }],
    });
    expect(choice).not.toHaveProperty('outdated'); // she never had it
  }, 30_000);
});
