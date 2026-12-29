import { type Chat, createChat, memoryChatStore } from '@stufftr/chat';
import { type TestAccount, testAccount, unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { type CommunityManager, managerOf } from './managers';
import { memoryStorage } from './storage';
import { concordTransport } from './transport';

const RELAYS = ['wss://relay.example.com'];
const WAIT = { timeout: 15_000, interval: 50 };

const stops: Array<() => void> = [];

const open = async (account: TestAccount, inviteBase?: string) => {
  const chat = await createChat({
    store: memoryChatStore(),
    signer: account.signer,
    transports: [concordTransport({ relays: RELAYS, ...(inviteBase ? { inviteBase } : {}) })],
  });
  stops.push(() => chat.stop());
  const manager = managerOf(account.pubkey);
  if (!manager) throw new Error('No manager');
  // The client is ready once the chat asked something of it
  await chat.preview('concord', 'nothing');
  return { chat, manager };
};

const found = async (manager: CommunityManager) => {
  const first = unwrap(await manager.create('Bakers', 'Bread'));
  return { first, community: first.community?.id ?? '' };
};

const titles = async (chat: Chat) =>
  (await chat.list()).map(({ conversation: c }) => [c.community?.title, c.title]).sort();

describe('running a community', () => {
  // One for all: connections to it stay open between tests
  beforeAll(() => {
    installTestRelay();
  });
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
  });

  it('renames a channel, sets its topic and takes it away', async () => {
    const { chat, manager } = await open(testAccount());
    const { first, community } = await found(manager);
    const channel = first.target.split(':')[1] ?? '';
    const now = async () => {
      const { title, about } = (await chat.list())[0]?.conversation ?? {};
      return [title, about];
    };
    unwrap(await manager.editChannel(community, channel, { title: 'flour', about: 'Rye' }));
    await vi.waitFor(async () => expect(await now()).toEqual(['flour', 'Rye']), WAIT);
    unwrap(await manager.editChannel(community, channel, { about: '' }));
    await vi.waitFor(async () => expect(await now()).toEqual(['flour', undefined]), WAIT);
  });

  it('founds one with a channel, invites someone, and withdraws the link', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { chat, manager } = await open(owner);
    const { first, community } = await found(manager);
    expect(first).toMatchObject({ title: 'general', community: { title: 'Bakers' } });
    expect(manager.rights(community)).toEqual({ invite: true, edit: true, channels: true });

    const invite = unwrap(await manager.invite(community, 'Friends'));
    // Nothing says that this page opens such links
    expect(invite.url).toMatch(/^https:\/\/vectorapp\.io\/invite\/naddr1/);
    expect(manager.invites(community)).toEqual([invite]);
    const secret = invite.url.split('#')[1] ?? '';
    expect(JSON.stringify([invite.id, first])).not.toContain(secret);

    const other = await open(reader);
    const joined = unwrap(await other.chat.open('concord', invite.url));
    expect(joined.id).toBe(first.id);
    expect(other.manager.rights(community)).toEqual({
      invite: false,
      edit: false,
      channels: false,
    });
    const refused = await other.manager.addChannel(community, 'Mine');
    expect(refused.success).toBe(false);

    unwrap(await manager.withdraw(invite.id));
    expect(manager.invites(community)).toEqual([]);
    const late = await open(testAccount());
    expect(await late.chat.preview('concord', invite.url)).toMatchObject({ success: false });
    // Who joined with it stays
    expect(await titles(other.chat)).toEqual([['Bakers', 'general']]);
    expect(await titles(chat)).toEqual([['Bakers', 'general']]);
  }, 60_000);

  it("lets a member read an invite and write while one of their relays doesn't answer", async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { chat: owns, manager } = await open(owner);
    const { first, community } = await found(manager);
    const { url } = unwrap(await manager.invite(community));
    const [storage, store] = [memoryStorage(), memoryChatStore()];
    const start = (relays: string[]) =>
      createChat({
        store,
        signer: reader.signer,
        transports: [concordTransport({ relays, storage: () => storage })],
      });
    const before = await start(RELAYS);
    unwrap(await before.open('concord', url));
    await new Promise((resolve) => setTimeout(resolve, 300));
    before.stop();
    const chat = await start([...RELAYS, 'wss://silent.example.com']);
    stops.push(() => chat.stop());
    const from = Date.now();
    const sent = chat.send(first.id, { content: 'Hello' });
    expect(unwrap(await chat.preview('concord', url)).title).toBe('Bakers');
    unwrap(await sent);
    // The client gives such a relay 8 seconds
    expect(Date.now() - from).toBeLessThan(5000);
    const arrived = () => owns.messages(first.id).map((m) => m.content);
    await vi.waitFor(() => expect(arrived()).toContain('Hello'), WAIT);
  }, 60_000);

  it('changes its name and channels for every member', async () => {
    const { manager } = await open(testAccount(), 'https://chat.example.com/');
    const { community } = await found(manager);
    const { url } = unwrap(await manager.invite(community));
    expect(url).toMatch(/^https:\/\/chat\.example\.com\/invite\/naddr1/);
    const { chat } = await open(testAccount());
    unwrap(await chat.open('concord', url));

    unwrap(await manager.edit(community, { title: 'Millers' }));
    const id = unwrap(await manager.addChannel(community, 'flour'));
    const both = [
      ['Millers', 'flour'],
      ['Millers', 'general'],
    ];
    await vi.waitFor(async () => expect(await titles(chat)).toEqual(both), WAIT);

    unwrap(await manager.deleteChannel(community, id.split(':')[2] ?? ''));
    await vi.waitFor(() => expect(chat.conversation(id)?.closed).toBe('deleted'), WAIT);
    const seen = unwrap(await chat.preview('concord', url));
    // Its description is as it was
    expect(seen.about).toBe('Bread');
  }, 60_000);

  it('removes what others wrote, not the other way round', async () => {
    const [owner, writer] = [testAccount(), testAccount()];
    const { chat: owns, manager } = await open(owner);
    const { first, community } = await found(manager);
    const { url } = unwrap(await manager.invite(community));
    const { chat, manager: theirs } = await open(writer);
    unwrap(await chat.open('concord', url));
    const message = unwrap(await chat.send(first.id, { content: 'Rude' }));
    const mine = unwrap(await owns.send(first.id, { content: 'Welcome' }));
    const channel = first.target.split(':')[1] ?? '';
    await vi.waitFor(() => expect(owns.messages(first.id)).toHaveLength(2), WAIT);
    await vi.waitFor(() => expect(chat.messages(first.id)).toHaveLength(2), WAIT);

    expect(theirs.mayRemove(community, channel, owner.pubkey)).toBe(false);
    expect((await theirs.remove(community, channel, mine)).success).toBe(false);
    // The chat deletes one's own
    expect(manager.mayRemove(community, channel, owner.pubkey)).toBe(false);

    expect(manager.mayRemove(community, channel, writer.pubkey)).toBe(true);
    unwrap(await manager.remove(community, channel, message));
    const hidden = (c: Chat) => c.messages(first.id).find((m) => m.id === message.id)?.hidden;
    await vi.waitFor(
      () => expect([hidden(owns), hidden(chat)]).toEqual(['moderator', 'moderator']),
      WAIT
    );
  }, 60_000);

  it('founds one from "New chat"', async () => {
    const { chat, manager } = await open(testAccount());
    const first = unwrap(await chat.create('concord', { title: 'Bakers', about: 'Bread' }));
    expect(first).toMatchObject({ title: 'general', community: { title: 'Bakers' } });
    const about = manager.about(first.community?.id ?? '');
    expect(about).toEqual({ title: 'Bakers', about: 'Bread' });
  }, 60_000);
});
