import { ConcordCommunity } from '@applesauce/concord/client';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { type Opened, stopAll, town, WAIT } from './fixtures/town';
import type { ChannelAccessChange } from './managers';

const channelOf = (conversation: string): string => conversation.split(':')[2] ?? '';
const texts = ({ chat }: Opened, id: string) => chat.messages(id).map((m) => m.content);

describe('who may read and write in a channel', () => {
  beforeAll(() => {
    installTestRelay();
  });
  afterEach(stopAll);

  const setUp = async (count: number) => {
    const { owner, people, id } = await town(count);
    const set = async (conversation: string, change: ChannelAccessChange) =>
      unwrap(await owner.manager.setAccess(id, channelOf(conversation), change));
    const member = (who: Opened, writes = false) => ({
      kind: 'member' as const,
      id: who.pubkey,
      reads: true,
      writes,
    });
    return { owner, people, id, set, member };
  };

  it('makes a private channel that others see nothing of, lets someone in, and out again', async () => {
    const { owner, people, id, set, member } = await setUp(2);
    const [ann, ben] = people as [Opened, Opened];
    const mill = unwrap(await owner.manager.addChannel(id, 'mill', { isPrivate: true }));
    await vi.waitFor(() => expect(owner.chat.conversation(mill)?.title).toBe('mill'), WAIT);
    unwrap(await owner.chat.send(mill, { content: 'Secret' }));
    await vi.waitFor(() => expect(owner.manager.access(id, channelOf(mill))).toBeDefined(), WAIT);

    await set(mill, { isPrivate: true, isRestricted: false, guests: [member(ann)] });
    await vi.waitFor(() => expect(ann.chat.conversation(mill)?.title).toBe('mill'), WAIT);
    expect(ann.chat.conversation(mill)?.readOnly).toBeUndefined();
    expect(ann.chat.conversation(mill)?.members).toEqual([owner.pubkey, ann.pubkey].sort());
    unwrap(await ann.chat.send(mill, { content: 'Thanks' }));
    await vi.waitFor(() => expect(texts(owner, mill)).toContain('Thanks'), WAIT);
    expect(ben.chat.conversation(mill)).toBeUndefined();
    // A member can't change it
    const own = { isPrivate: false, isRestricted: false, guests: [] };
    expect((await ann.manager.setAccess(id, channelOf(mill), own)).success).toBe(false);

    await set(mill, { isPrivate: true, isRestricted: false, guests: [] });
    await vi.waitFor(() => expect(ann.chat.conversation(mill)?.closed).toBe('noAccess'), WAIT);
    unwrap(await owner.chat.send(mill, { content: 'Among us' }));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(texts(ann, mill)).toContain('Thanks');
    expect(texts(ann, mill)).not.toContain('Among us');

    await set(mill, { isPrivate: true, isRestricted: false, guests: [member(ann)] });
    await vi.waitFor(() => expect(ann.chat.conversation(mill)?.closed).toBeUndefined(), WAIT);
  }, 60_000);

  it('makes a channel in which only some write; a role and a person added later can', async () => {
    const { owner, people, id, set, member } = await setUp(2);
    const [ann, ben] = people as [Opened, Opened];
    unwrap(await owner.manager.setRole(id, ann.pubkey, 'moderator', true, 'Moderator'));
    const news = unwrap(await owner.manager.addChannel(id, 'news'));
    await vi.waitFor(() => expect(ben.chat.conversation(news)?.title).toBe('news'), WAIT);
    const role = owner.manager
      .access(id, channelOf(news))
      ?.guests.find((g) => g.ready === 'moderator');
    if (!role) throw new Error('No role');
    const guests = [{ ...role, writes: true }];
    await set(news, { isPrivate: false, isRestricted: true, guests });
    await vi.waitFor(() => expect(ben.chat.conversation(news)?.readOnly).toBe(true), WAIT);
    expect(ann.chat.conversation(news)?.readOnly).toBeUndefined();
    await vi.waitFor(async () => unwrap(await ann.chat.send(news, { content: 'By Ann' })), WAIT);
    await vi.waitFor(() => expect(texts(ben, news)).toContain('By Ann'), WAIT);
    expect((await ben.chat.send(news, { content: 'By Ben' })).success).toBe(false);

    const more = { isPrivate: false, isRestricted: true, guests: [...guests, member(ben, true)] };
    // The keys don't get out: saving it again sends them
    const mint = vi.spyOn(ConcordCommunity.prototype, 'mintChannelWriters');
    mint.mockRejectedValueOnce(new Error('No relay'));
    expect((await owner.manager.setAccess(id, channelOf(news), more)).success).toBe(false);
    await set(news, more);
    mint.mockRestore();
    await vi.waitFor(() => expect(ben.chat.conversation(news)?.readOnly).toBeUndefined(), WAIT);
    await vi.waitFor(async () => unwrap(await ben.chat.send(news, { content: 'Me too' })), WAIT);
    await vi.waitFor(() => expect(texts(ann, news)).toContain('Me too'), WAIT);

    await set(news, { isPrivate: false, isRestricted: false, guests: [] });
    expect(owner.manager.access(id, channelOf(news))?.isRestricted).toBe(false);
  }, 60_000);

  it('makes an open channel private and open again', async () => {
    const { owner, people, id, set, member } = await setUp(2);
    const [ann, ben] = people as [Opened, Opened];
    const flour = unwrap(await owner.manager.addChannel(id, 'flour'));
    await vi.waitFor(() => expect(ben.chat.conversation(flour)?.title).toBe('flour'), WAIT);
    await vi.waitFor(() => expect(ann.chat.conversation(flour)?.title).toBe('flour'), WAIT);
    // The library can't write in one that is both
    const both = { isPrivate: true, isRestricted: true, guests: [member(ann, true)] };
    expect((await owner.manager.setAccess(id, channelOf(flour), both)).success).toBe(false);
    await set(flour, { isPrivate: true, isRestricted: false, guests: [member(ann)] });
    await vi.waitFor(() => expect(ben.chat.conversation(flour)?.closed).toBe('noAccess'), WAIT);
    unwrap(await owner.chat.send(flour, { content: 'For Ann' }));
    await vi.waitFor(() => expect(texts(ann, flour)).toContain('For Ann'), WAIT);
    expect(texts(ben, flour)).not.toContain('For Ann');
    await set(flour, { isPrivate: false, isRestricted: false, guests: [] });
    await vi.waitFor(() => expect(ben.chat.conversation(flour)?.closed).toBeUndefined(), WAIT);
    unwrap(await ben.chat.send(flour, { content: 'Back' }));
    await vi.waitFor(() => expect(texts(ann, flour)).toContain('Back'), WAIT);
  }, 60_000);
});
