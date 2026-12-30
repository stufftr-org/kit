import { type Chat, createChat, textMessage, timeline } from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { deviceCode, parseDeviceMessage } from './deviceLinks';
import { type MarmotStorage, memoryStorage } from './storage';
import { type TestAccount, testAccount } from './testAccount';
import { marmotTransport } from './transport';

const start = (who: TestAccount, storage: MarmotStorage = memoryStorage()): Promise<Chat> =>
  createChat({
    signer: who.signer,
    transports: [marmotTransport({ storage: () => storage })],
    knows: async () => true,
  });

const texts = (chat: Chat, id: string) => timeline(chat.messages(id)).map((e) => e.text);
const SLOW = 15_000;

describe("an account's devices", () => {
  let relay: SignedEvent[] = [];
  beforeAll(() => {
    relay = installTestRelay();
  });
  const ready = (count: number, ...people: TestAccount[]) =>
    vi.waitFor(
      () =>
        expect(
          relay.filter((e) => e.kind === 30443 && people.some((p) => p.pubkey === e.pubkey))
        ).toHaveLength(count),
      SLOW
    );

  it('get the chats of before, once the user compared the codes', async () => {
    const [alice, bob, carol] = [testAccount(), testAccount(), testAccount()];
    const [a, b, c] = [await start(alice), await start(bob), await start(carol)];
    await ready(3, alice, bob, carol);
    const dm = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    const group = unwrap(
      await a.create('marmot', { members: [bob.pubkey, carol.pubkey], title: 'Three' })
    );
    await vi.waitFor(() => expect(b.conversation(group.id)).toBeDefined(), SLOW);

    // Bob's second phone: he isn't an admin of the group, Alice's app adds it there
    const phone = await start(bob);
    await ready(4, alice, bob, carol);
    // Bob's tablet, set up long ago, hears the phone's request too
    const tablet = await start(bob);
    await ready(5, alice, bob, carol);
    await vi.waitFor(async () => expect((await phone.devices?.state())?.isNew).toBe(true), SLOW);
    const code = unwrap((await phone.devices?.ask()) ?? { success: false, error: new Error() });
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    // The request expires when it's no longer shown: relays drop it, devices skip it unread
    const request = relay.filter((e) => e.kind === 1059).at(-1);
    const expiry = Number(request?.tags.find((t) => t[0] === 'expiration')?.[1]);
    expect(expiry - Date.now() / 1000).toBeGreaterThan(23 * 60 * 60);
    await vi.waitFor(
      async () => expect((await b.devices?.state())?.requests).toMatchObject([{ code }]),
      SLOW
    );
    await vi.waitFor(
      async () => expect((await tablet.devices?.state())?.requests).toMatchObject([{ code }]),
      SLOW
    );
    expect(phone.conversation(dm.id)).toBeUndefined();
    unwrap((await b.devices?.answer(code, true)) ?? { success: false, error: new Error() });
    for (const { id } of [dm, group]) {
      await vi.waitFor(() => expect(phone.conversation(id)).toBeDefined(), SLOW);
      unwrap(await a.send(id, textMessage('Hello phone')));
      for (const device of [phone, b]) {
        await vi.waitFor(() => expect(texts(device, id)).toContain('Hello phone'), SLOW);
      }
    }
    expect(await phone.devices?.state()).toMatchObject({ isNew: false, requests: [] });
    // Answered on another device: gone here too, once the phone is in a group the tablet has
    unwrap(await a.invite(dm.id, bob.pubkey)); // the tablet joins the chat
    await vi.waitFor(() => expect(tablet.conversation(dm.id)).toBeDefined(), SLOW);
    await vi.waitFor(
      async () => expect((await tablet.devices?.state())?.requests).toEqual([]),
      SLOW
    );
    expect((await phone.devices?.state())?.code).toBeUndefined();
    expect(texts(c, group.id)).toEqual(['Hello phone']);
  }, 90_000);

  it('leave the chats when the user signs out, without the signer; the others stay', async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    const storage = memoryStorage();
    const [a, b, phone] = [await start(alice), await start(bob), await start(bob, storage)];
    await ready(3, alice, bob);
    const { id } = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    for (const device of [b, phone]) {
      await vi.waitFor(() => expect(device.conversation(id)).toBeDefined(), SLOW);
    }
    const before = bob.signed.length;
    await phone.forget();
    expect(bob.signed).toHaveLength(before);
    expect(await storage('groups').keys()).toEqual([]);
    expect(await storage('key-packages').keys()).toEqual([]);
    unwrap(await a.send(id, textMessage('Still there?')));
    await vi.waitFor(() => expect(texts(b, id)).toEqual(['Still there?']), SLOW);
    unwrap(await b.send(id, textMessage('Yes')));
    await vi.waitFor(() => expect(texts(a, id).sort()).toEqual(['Still there?', 'Yes']), SLOW);

    // The last one: Bob is gone, so Alice doesn't write to no one
    await b.forget();
    await vi.waitFor(() => expect(a.conversation(id)?.members).toEqual([alice.pubkey]), SLOW);
  }, 90_000);

  it('are out of a chat its creator leaves', async () => {
    const [alice, bob, carol] = [testAccount(), testAccount(), testAccount()];
    const [a, b] = [await start(alice), await start(bob), await start(carol)];
    await ready(3, alice, bob, carol);
    const members = [bob.pubkey, carol.pubkey];
    const { id } = unwrap(await a.create('marmot', { members, title: 'Left' }));
    await vi.waitFor(() => expect(b.conversation(id)).toBeDefined(), SLOW);
    unwrap(await a.leave(id));
    await vi.waitFor(() => {
      expect([...(b.conversation(id)?.members ?? [])].sort()).toEqual([...members].sort());
    }, SLOW);
    expect([...(b.conversation(id)?.admins ?? [])].sort()).toEqual([...members].sort());
  }, 60_000);

  it("ask only for the account's own devices", () => {
    const keyPackage = { kind: 30443, pubkey: 'mallory', id: 'ab'.repeat(32) };
    const rumor = { pubkey: 'bob', content: JSON.stringify({ type: 'join', keyPackage }) };
    expect(parseDeviceMessage(rumor as never)).toBeUndefined();
    expect(parseDeviceMessage({ ...rumor, pubkey: 'mallory' } as never)).toBeDefined();
    expect(parseDeviceMessage({ ...rumor, content: '{' } as never)).toBeUndefined();
    expect(deviceCode('00'.repeat(32))).toBe('AAAA-AAAA-AAAA');
  });
});
