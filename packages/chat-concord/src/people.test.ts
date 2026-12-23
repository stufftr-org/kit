import { type Chat, createChat, memoryChatStore } from '@stufftr/chat';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { managerOf } from './managers';
import { type TestAccount, testAccount, unwrap } from './testAccount';
import { installTestRelay } from './testRelay';
import { concordTransport } from './transport';

const RELAYS = ['wss://relay.example.com'];
const WAIT = { timeout: 15_000, interval: 50 };
const stops: Array<() => void> = [];

const open = async (account: TestAccount) => {
  const chat = await createChat({
    store: memoryChatStore(),
    signer: account.signer,
    transports: [concordTransport({ relays: RELAYS })],
  });
  stops.push(() => chat.stop());
  const manager = managerOf(account.pubkey);
  if (!manager) throw new Error('No manager');
  await chat.preview('concord', 'nothing');
  return { chat, manager, pubkey: account.pubkey };
};

/** A community of an owner, with these many who joined and wrote */
const town = async (count: number) => {
  const owner = await open(testAccount());
  const first = unwrap(await owner.manager.create('Bakers', 'Bread'));
  const id = first.community?.id ?? '';
  const { url } = unwrap(await owner.manager.invite(id));
  const people = [];
  for (let i = 0; i < count; i++) {
    const person = await open(testAccount());
    unwrap(await person.chat.open('concord', url));
    unwrap(await person.chat.send(first.id, { content: `Hello from ${i}` }));
    people.push(person);
  }
  const texts = (chat: Chat) =>
    chat
      .messages(first.id)
      .filter((m) => !m.hidden)
      .map((m) => m.content);
  await vi.waitFor(() => expect(texts(owner.chat)).toHaveLength(count), WAIT);
  return { owner, people, id, channel: first.id, url, texts };
};

const has = (person: { roles: Array<{ id: string; has: boolean }> }) =>
  person.roles.filter((r) => r.has).map((r) => r.id);

describe('moderating people', () => {
  beforeAll(() => {
    installTestRelay();
  });
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
  });

  it('gives the ready-made roles, each only what ranks below', async () => {
    const { owner, people, id } = await town(3);
    const [ann, ben, cleo] = people as [typeof owner, typeof owner, typeof owner];
    const of = (who: typeof owner, about: typeof owner) => who.manager.person(id, about.pubkey);
    const can = (who: typeof owner, about: typeof owner) =>
      of(who, about)
        .roles.filter((r) => r.canChange)
        .map((r) => r.id);
    expect(of(ann, ben)).toEqual({ isBanned: false, mayRemove: false, mayBan: false, roles: [] });
    expect(of(owner, owner)).toMatchObject({ mayRemove: false, mayBan: false, roles: [] });

    // The moderator first: the admin's role goes above it
    unwrap(await owner.manager.setRole(id, ben.pubkey, 'moderator', true, 'Moderator'));
    unwrap(await owner.manager.setRole(id, ann.pubkey, 'admin', true, 'Admin'));
    await vi.waitFor(() => expect(has(of(owner, ann))).toEqual(['admin']), WAIT);
    await vi.waitFor(() => expect(can(ann, cleo)).toEqual(['moderator']), WAIT);
    await vi.waitFor(() => expect(of(ben, cleo).mayBan).toBe(true), WAIT);
    expect(can(ben, cleo)).toEqual([]);
    expect(of(ann, ben)).toMatchObject({ mayRemove: true, mayBan: true });
    await vi.waitFor(() => expect(of(ben, ann).mayBan).toBe(false), WAIT);
    expect(of(ben, ann)).toEqual({ isBanned: false, mayRemove: false, mayBan: false, roles: [] });
    expect((await ben.manager.kick(id, ann.pubkey)).success).toBe(false);
    expect((await ben.manager.ban(id, ann.pubkey, { newKeys: false })).success).toBe(false);

    // An admin's own changes: the role that exists, and a ban
    unwrap(await ann.manager.setRole(id, cleo.pubkey, 'moderator', true, 'Moderator'));
    await vi.waitFor(() => expect(has(of(owner, cleo))).toEqual(['moderator']), WAIT);
    unwrap(await ann.manager.ban(id, ben.pubkey, { newKeys: false }));
    await vi.waitFor(() => expect(of(owner, ben).isBanned).toBe(true), WAIT);

    // Taking one role leaves the person's other one. What they changed as an admin lapses
    unwrap(await owner.manager.setRole(id, ann.pubkey, 'moderator', true, 'Moderator'));
    await vi.waitFor(() => expect(has(of(owner, ann))).toEqual(['admin', 'moderator']), WAIT);
    unwrap(await owner.manager.setRole(id, ann.pubkey, 'admin', false, 'Admin'));
    await vi.waitFor(() => expect(has(of(owner, ann))).toEqual(['moderator']), WAIT);
    await vi.waitFor(() => expect(has(of(owner, cleo))).toEqual([]), WAIT);
    expect(of(owner, ben).isBanned).toBe(false);
  }, 60_000);

  it('removes someone, who can still read and come back', async () => {
    const { owner, people, id, channel, url, texts } = await town(1);
    const [ann] = people as [typeof owner];
    unwrap(await owner.manager.kick(id, ann.pubkey));
    await vi.waitFor(
      () => expect(owner.manager.person(id, ann.pubkey).mayRemove).toBe(false),
      WAIT
    );
    unwrap(await owner.chat.send(channel, { content: 'Without Ann' }));
    await vi.waitFor(() => expect(texts(ann.chat)).toContain('Without Ann'), WAIT);
    expect((await owner.chat.preview('concord', url)).success).toBe(true);
    unwrap(await ann.chat.send(channel, { content: 'Still here' }));
    await vi.waitFor(() => expect(texts(owner.chat)).toContain('Still here'), WAIT);
  }, 60_000);

  it('bans someone by the list alone: hidden, but they can read; and lifts it', async () => {
    const { owner, people, id, channel, texts } = await town(1);
    const [ann] = people as [typeof owner];
    expect(owner.manager.hasPublicLink(id)).toBe(true);
    unwrap(await owner.manager.ban(id, ann.pubkey, { newKeys: false }));
    await vi.waitFor(() => expect(texts(owner.chat)).toEqual([]), WAIT);
    expect(owner.manager.banned(id)).toEqual([ann.pubkey]);
    expect(owner.manager.person(id, ann.pubkey)).toEqual({
      isBanned: true,
      mayRemove: false,
      mayBan: true,
      roles: [],
    });
    expect(owner.manager.hasPublicLink(id)).toBe(true);
    unwrap(await owner.manager.unban(id, ann.pubkey));
    await vi.waitFor(() => expect(owner.manager.banned(id)).toEqual([]), WAIT);
    await vi.waitFor(() => expect(ann.chat.conversation(channel)?.closed).toBeUndefined(), WAIT);
  }, 60_000);

  it('bans someone with new keys: they read nothing new, the others go on, links are retired', async () => {
    const { owner, people, id, channel, url, texts } = await town(2);
    const [ann, ben] = people as [typeof owner, typeof owner];
    unwrap(await owner.manager.ban(id, ann.pubkey, { newKeys: true }));
    await vi.waitFor(() => expect(ann.chat.conversation(channel)?.closed).toBe('removed'), WAIT);
    unwrap(await owner.chat.send(channel, { content: 'After the ban' }));
    await vi.waitFor(() => expect(texts(ben.chat)).toContain('After the ban'), WAIT);
    unwrap(await ben.chat.send(channel, { content: 'Ben again' }));
    await vi.waitFor(() => expect(texts(owner.chat)).toContain('Ben again'), WAIT);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(texts(ann.chat)).not.toContain('After the ban');

    await vi.waitFor(() => expect(owner.manager.invites(id)).toEqual([]), WAIT);
    const late = await open(testAccount());
    expect((await late.chat.preview('concord', url)).success).toBe(false);
    const next = unwrap(await owner.manager.invite(id));
    unwrap(await late.chat.open('concord', next.url));
    await vi.waitFor(() => expect(texts(late.chat)).toContain('Ben again'), WAIT);
  }, 60_000);
});
