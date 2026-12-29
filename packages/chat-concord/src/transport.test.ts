import { PERM } from '@applesauce/concord';
import { ConcordClient } from '@applesauce/concord/client';
import { decryptMedia, normalizeMediaAttachment, parseImeta } from '@applesauce/concord/helpers';
import { createChat, edit, memoryChatStore, reaction, threadReply, timeline } from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { type TestAccount, testAccount, unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { managerOf } from './managers';
import { memoryStorage } from './storage';
import { concordTransport } from './transport';

const RELAYS = ['wss://relay.example.com'];
const COMMUNITY_LIST = 33302;
const WAIT = { timeout: 15_000, interval: 50 };

/** Another app of the account: the library itself, so what we read isn't what we wrote */
const otherApp = async ({ signer }: TestAccount) => {
  const client = new ConcordClient({
    signer,
    relays: RELAYS,
    storage: memoryStorage(),
    autoUnlock: true,
    watchDirectInvites: false,
  });
  await client.start();
  return client;
};

const openChat = (account: TestAccount, storage = memoryStorage(), store = memoryChatStore()) =>
  createChat({
    store,
    signer: account.signer,
    transports: [concordTransport({ relays: RELAYS, storage: () => storage })],
  });

const stops: Array<() => void> = [];
const stopping = <T>(value: T, stop: (value: T) => void): T => {
  stops.push(() => stop(value));
  return value;
};

/** Resolves once the stream says true */
const isTrue = (stream: {
  subscribe: (next: (value: boolean) => void) => { unsubscribe: () => void };
}): Promise<void> =>
  new Promise((resolve) => {
    const subscription = stream.subscribe((value) => {
      if (!value) return;
      resolve();
      queueMicrotask(() => subscription.unsubscribe());
    });
  });

/** A community of `owner` that `reader` joined in another app */
async function community(owner: TestAccount, reader: TestAccount, joins = true) {
  const owns = stopping(await otherApp(owner), (c) => c.dispose());
  const made = await owns.createNewCommunity('Bakers', 'Bread', RELAYS);
  await isTrue(made.authoritative$);
  const base = 'https://chat.example.com';
  const invite = await owns.invites.create(made.communityId, { base });
  const { url } = invite;
  const reads = stopping(await otherApp(reader), (c) => c.dispose());
  if (joins) await reads.joinByLink(url);
  const [channel] = made.state$.value.channels;
  const general = made.getChannel(channel?.channel_id ?? '');
  if (!general) throw new Error('No channel');
  return {
    owns,
    reads,
    made,
    general,
    invite,
    url,
    id: `concord:${made.communityId}:${general.id}`,
  };
}

describe('concordTransport', () => {
  let relay: SignedEvent[] = [];
  beforeEach(() => {
    relay = installTestRelay();
  });
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
  });

  it('shows the channels of a community joined in another app, with its members', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { id } = await community(owner, reader);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    await vi.waitFor(() => {
      const channel = chat.conversation(id);
      expect(channel?.title).toBe('general');
      expect(channel?.members).toEqual([owner.pubkey, reader.pubkey].sort());
    }, WAIT);
  }, 40_000);

  it('keeps the memberships on the device, encrypted', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { made, id } = await community(owner, reader);
    const values = new Map<string, string>();
    const inner = memoryStorage();
    const storage = {
      ...inner,
      setItem: async (key: string, value: string) => {
        values.set(key, value);
        await inner.setItem(key, value);
      },
    };
    const chat = await openChat(reader, storage);
    await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), WAIT);
    await vi.waitFor(() => expect(values.size).toBeGreaterThan(1), WAIT);
    chat.stop();
    const kept = [...values.values()].join();
    expect(kept).not.toContain(made.material.community_root);
    expect(kept).not.toContain('Bakers');
    // Only the device knows now what the user joined
    const others = relay.filter((event) => event.kind !== COMMUNITY_LIST);
    relay.splice(0, relay.length, ...others);
    const again = stopping(await openChat(reader, storage), (c) => c.stop());
    await vi.waitFor(() => expect(again.conversation(id)?.title).toBe('general'), WAIT);
  }, 40_000);

  it('reads messages, edits, reactions and deletions', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { general, id } = await community(owner, reader);
    const first = await general.sendMessage({ text: 'Rye or whaet?' });
    const second = await general.sendMessage({ text: 'Never mind' });
    await general.editMessage(first, 'Rye or wheat?');
    await general.react(first, '🍞');
    const chat = stopping(await openChat(reader), (c) => c.stop());
    const shown = () => timeline(chat.messages(id), reader.pubkey);
    await vi.waitFor(() => {
      const [entry] = shown();
      expect(entry).toMatchObject({ text: 'Rye or wheat?', edited: true });
      expect(entry?.reactions).toEqual([{ emoji: '🍞', pubkeys: [owner.pubkey] }]);
      expect(entry?.message).toMatchObject({ id: first, pubkey: owner.pubkey });
    }, WAIT);
    await general.deleteMessage(second);
    await vi.waitFor(() => expect(shown()[1]).toMatchObject({ deleted: true, text: '' }), WAIT);
  }, 40_000);

  it('asks the signer of someone without a community for nothing', async () => {
    const reader = testAccount();
    const asks: string[] = [];
    const { nip44 } = reader.signer;
    const signer = {
      ...reader.signer,
      nip44: {
        encrypt: async (to: string, text: string) => {
          asks.push('encrypt');
          return nip44.encrypt(to, text);
        },
        decrypt: async (from: string, text: string) => {
          asks.push('decrypt');
          return nip44.decrypt(from, text);
        },
      },
    };
    stopping(await openChat({ ...reader, signer }), (c) => c.stop());
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect([asks, reader.signed]).toEqual([[], []]);
  }, 40_000);

  it("starts again when the signer didn't answer the first time", async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { id } = await community(owner, reader);
    let asked = 0;
    let isAway = false;
    const signer = {
      ...reader.signer,
      getPublicKey: async () => {
        asked += 1;
        if (isAway) throw new Error('No answer');
        isAway = true; // once the chat knows who it is for
        return reader.pubkey;
      },
    };
    const chat = stopping(await openChat({ ...reader, signer }), (c) => c.stop());
    await vi.waitFor(() => expect(asked).toBeGreaterThan(1));
    const target = id.slice('concord:'.length);
    expect(await chat.open('concord', target)).toMatchObject({ error: new Error('No answer') });
    signer.getPublicKey = async () => reader.pubkey;
    await vi.waitFor(async () => {
      expect(await chat.open('concord', target)).toMatchObject({ success: true });
    }, 15_000);
  }, 40_000);

  it('leaves the whole community', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { made, id } = await community(owner, reader);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), WAIT);
    expect((await chat.leave(id)).success).toBe(true);
    await vi.waitFor(() => expect([...made.state$.value.members]).toEqual([owner.pubkey]), WAIT);
    expect(chat.conversation(id)).toBeUndefined();
  }, 40_000);

  it('shows where an invite link leads without joining, and joins by opening it', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { made, url, id } = await community(owner, reader, false);
    // The first in the community's own order opens, whichever arrives first
    for (const name of ['wheat', 'rye', 'spelt', 'oats']) await made.admin.createChannel(name);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    const seen = await chat.preview('concord', url);
    expect(seen.success && seen.data).toMatchObject({ title: 'Bakers', about: 'Bread' });
    expect([...made.state$.value.members]).toEqual([owner.pubkey]);
    expect(await chat.list()).toEqual([]);

    const opened = await chat.open('concord', url);
    expect(opened.success && opened.data).toMatchObject({
      id,
      title: 'general',
      community: { id: made.communityId, title: 'Bakers' },
    });
    await vi.waitFor(() => expect(made.state$.value.members).toContain(reader.pubkey), WAIT);
    const again = await chat.preview('concord', url);
    expect(again.success && again.data.joined).toBe(id);
    // The part after `#` opens the community's keys
    const secret = url.split('#')[1] ?? '';
    expect(JSON.stringify([opened, again, await chat.list()])).not.toContain(secret);
  }, 40_000);

  it('names no secret when a link is broken or withdrawn', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { owns, url, invite } = await community(owner, reader, false);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    const secret = url.split('#')[1] ?? '';
    await owns.invites.revoke(invite);
    for (const open of [chat.preview, chat.open]) {
      const result = await open('concord', url);
      expect(!result.success && result.error.message).toMatch(/withdrawn/);
      expect(!result.success && result.error.message).not.toContain(secret);
    }
    expect(concordTransport().opens?.(url)).toBe(true);
    expect(concordTransport().opens?.(`${url}x`)).toBe(false);
    expect(concordTransport().opens?.(owner.pubkey)).toBe(false);
  }, 40_000);

  it('sends messages, edits, reactions and replies in threads, each shown once', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { general, id } = await community(owner, reader);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), WAIT);
    const others = general.messages$;
    let seen: { id: string; content: string; reactions: string[] }[] = [];
    const watching = others.subscribe((all) => {
      seen = all.map((m) => ({
        id: m.rumor.id,
        content: m.content,
        reactions: (m.reactions ?? []).map((r) => r.content),
      }));
    });
    stops.push(() => watching.unsubscribe());

    const sending = chat.send(id, { content: 'Rye or whaet?' });
    // While it's on its way under an id that changes
    const [first] = await vi.waitFor(() => {
      const all = chat.messages(id);
      expect(all).toHaveLength(1);
      return all;
    });
    if (!first) throw new Error('No message');
    const editing = chat.send(id, edit(first, 'Rye or wheat?'));
    const sent = await sending;
    if (!sent.success) throw sent.error;
    expect((await editing).success).toBe(true);
    expect((await chat.send(id, reaction(sent.data, '🍞'))).success).toBe(true);
    const reply = threadReply(sent.data, { content: 'Rye' });
    expect((await chat.send(id, reply)).success).toBe(true);

    await vi.waitFor(() => {
      expect(seen).toHaveLength(2);
      expect(seen[1]).toEqual({ id: sent.data.id, content: 'Rye or wheat?', reactions: ['🍞'] });
      expect(seen[0]?.content).toBe('Rye');
    }, WAIT);
    // What comes back from relays is the same message
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(chat.messages(id)).toHaveLength(4);
    expect(timeline(chat.messages(id), reader.pubkey)).toMatchObject([
      { text: 'Rye or wheat?', replies: 1, reactions: [{ emoji: '🍞' }] },
    ]);
  }, 40_000);

  it('sends files other apps can open', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { general, id } = await community(owner, reader);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), WAIT);
    const data = new TextEncoder().encode('rye');
    const prepared = await chat.prepareFile(id, { data, name: 'rye.png', type: 'image/png' });
    if (!prepared.success) throw prepared.error;
    const url = 'https://media.example.com/rye';
    const sent = await chat.send(id, prepared.data.toMessage(url));
    if (!sent.success) throw sent.error;
    expect(chat.attachments(sent.data)).toEqual([{ url, type: 'image/png' }]);

    const theirs = await vi.waitFor(async () => {
      const found = await general.findRumor(sent.data.id);
      if (!found) throw new Error('Not there yet');
      return found;
    }, WAIT);
    expect(theirs.content).toBe(url);
    const [attachment] = parseImeta(theirs.tags).values();
    if (!attachment) throw new Error('No file');
    const opened = await decryptMedia(prepared.data.data, normalizeMediaAttachment(attachment));
    expect(new TextDecoder().decode(opened)).toBe('rye');
  }, 40_000);

  it('keeps what a moderator removed or a banned person wrote, but hidden', async () => {
    const [owner, reader, rude] = [testAccount(), testAccount(), testAccount()];
    const { made, general, id, url } = await community(owner, reader);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    const writes = stopping(await otherApp(rude), (c) => c.dispose());
    const theirs = (await writes.joinByLink(url)).getChannel(general.id);
    if (!theirs) throw new Error('No channel');
    const first = await theirs.sendMessage({ text: 'Rude' });
    await theirs.sendMessage({ text: 'Spam' });
    const shown = () => timeline(chat.messages(id), reader.pubkey);
    await vi.waitFor(() => expect(shown().map((e) => e.text)).toEqual(['Rude', 'Spam']), WAIT);

    await vi.waitFor(() => general.deleteMessage(first), WAIT);
    await vi.waitFor(() => {
      expect(shown()).toMatchObject([{ hidden: 'moderator', text: '' }, { text: 'Spam' }]);
    }, WAIT);
    await made.admin.ban(rude.pubkey);
    await vi.waitFor(() => expect(shown()[1]).toMatchObject({ hidden: 'banned' }), WAIT);
    expect(chat.messages(id).map((m) => m.content)).toContain('Spam');
    await made.admin.unban(rude.pubkey);
    await vi.waitFor(() => expect(shown()[1]).toMatchObject({ text: 'Spam' }), WAIT);
  }, 60_000);

  it('keeps what a moderator removed hidden after a reload', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { general, id } = await community(owner, reader);
    const [storage, store] = [memoryStorage(), memoryChatStore()];
    const chat = await openChat(reader, storage, store);
    await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), WAIT);
    const sent = await chat.send(id, { content: 'Rude' });
    if (!sent.success) throw sent.error;
    await general.sendMessage({ text: 'Fine' });
    await vi.waitFor(() => general.deleteMessage(sent.data.id), WAIT);
    const shown = (c: typeof chat) => timeline(c.messages(id), reader.pubkey);
    const hidden = [{ hidden: 'moderator' }, { text: 'Fine' }];
    await vi.waitFor(() => expect(shown(chat)).toMatchObject(hidden), WAIT);
    await new Promise((resolve) => setTimeout(resolve, 300));
    chat.stop();
    const again = stopping(await openChat(reader, storage, store), (c) => c.stop());
    const texts: string[] = [];
    again.subscribe(() => texts.push(shown(again)[0]?.text ?? ''));
    // Once the relay has sent everything again; never in between either
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(shown(again)).toMatchObject(hidden);
    expect(texts.filter(Boolean)).toEqual([]);
  }, 40_000);

  it('goes from the list when the user left in another app, while this one was closed', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { reads, made, id } = await community(owner, reader);
    const [storage, store] = [memoryStorage(), memoryChatStore()];
    const chat = await openChat(reader, storage, store);
    await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), WAIT);
    chat.stop();
    await reads.leave(made.communityId);
    const again = stopping(await openChat(reader, storage, store), (c) => c.stop());
    expect(again.conversation(id)).toBeDefined();
    await vi.waitFor(() => expect(again.conversation(id)).toBeUndefined(), WAIT);
    expect(await store.conversations()).toEqual([]);
  }, 40_000);

  it('hides what a member with the right removed, not what any member says is removed', async () => {
    const [owner, reader, helper] = [testAccount(), testAccount(), testAccount()];
    const { made, reads, general, id, url } = await community(owner, reader);
    const author = reads.getCommunity(made.communityId)?.getChannel(general.id);
    if (!author) throw new Error('No channel');
    const chat = stopping(await openChat(reader), (c) => c.stop());
    const helps = stopping(await otherApp(helper), (c) => c.dispose());
    const theirs = (await helps.joinByLink(url)).getChannel(general.id);
    if (!theirs) throw new Error('No channel');
    const message = await author.sendMessage({ text: 'Rude' });
    await vi.waitFor(() => expect(chat.messages(id)).toHaveLength(1), WAIT);
    const shown = () => timeline(chat.messages(id), reader.pubkey);
    await vi.waitFor(async () => expect(await theirs.findRumor(message)).toBeDefined(), WAIT);
    await theirs.sendEvent({ kind: 5, content: '', created_at: 0, tags: [['e', message]] });
    await vi.waitFor(() => expect(chat.messages(id).some((m) => m.kind === 5)).toBe(true), WAIT);
    expect(shown()).toMatchObject([{ text: 'Rude' }]);

    const role = await made.admin.createRole('Helper', 1, PERM.MANAGE_MESSAGES);
    await made.admin.grantRoles(helper.pubkey, [role]);
    await vi.waitFor(() => theirs.deleteMessage(message), WAIT);
    await vi.waitFor(() => expect(shown()).toMatchObject([{ hidden: 'moderator' }]), WAIT);
  }, 60_000);

  it('tells the chat when the user gets or loses a role, and refuses what they may not do', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { made } = await community(owner, reader);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    const manager = managerOf(reader.pubkey);
    if (!manager) throw new Error('No manager');
    const id = made.communityId;
    const seen: boolean[] = [];
    chat.subscribe(() => void seen.push(manager.rights(id).channels));

    const role = await made.admin.createRole('Helper', 1, PERM.MANAGE_CHANNELS);
    await made.admin.grantRoles(reader.pubkey, [role]);
    await vi.waitFor(() => expect(seen.at(-1)).toBe(true), WAIT);
    unwrap(await manager.addChannel(id, 'flour'));

    await made.admin.grantRoles(reader.pubkey, []);
    await vi.waitFor(() => expect(seen.at(-1)).toBe(false), WAIT);
    const refused = await manager.addChannel(id, 'water');
    expect(!refused.success && refused.error.message).toBe("You aren't allowed to do this anymore");
  }, 60_000);

  it('keeps a deleted channel readable, also when it was deleted meanwhile, until the user deletes it', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { made, general, id } = await community(owner, reader);
    const [storage, store] = [memoryStorage(), memoryChatStore()];
    const chat = await openChat(reader, storage, store);
    await general.sendMessage({ text: 'Bread at 6' });
    await vi.waitFor(() => expect(chat.messages(id)).toHaveLength(1), WAIT);
    await new Promise((resolve) => setTimeout(resolve, 300));
    chat.stop();
    await made.admin.deleteChannel(general.id);
    const again = await openChat(reader, storage, store);
    await vi.waitFor(() => expect(again.conversation(id)?.closed).toBe('deleted'), WAIT);
    expect(again.conversation(id)?.title).toBe('general');
    expect(again.messages(id).map((m) => m.content)).toEqual(['Bread at 6']);
    await again.deleteClosed(id);
    await new Promise((resolve) => setTimeout(resolve, 300)); // stored by then
    again.stop();
    const later = stopping(await openChat(reader, storage, store), (c) => c.stop());
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(await later.list()).toEqual([]);
    expect(later.messages(id)).toEqual([]);
  }, 60_000);

  it('reads nothing more while the user is banned, and goes on when they are back', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { made, general, id } = await community(owner, reader);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    await general.sendMessage({ text: 'Before' });
    const texts = () => chat.messages(id).map((m) => m.content);
    await vi.waitFor(() => expect(texts()).toEqual(['Before']), WAIT);
    await made.admin.ban(reader.pubkey);
    await vi.waitFor(() => expect(chat.conversation(id)?.closed).toBe('removed'), WAIT);
    await general.sendMessage({ text: 'Meanwhile' });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(texts()).toEqual(['Before']);
    await made.admin.unban(reader.pubkey);
    await vi.waitFor(() => expect(texts()).toEqual(['Before', 'Meanwhile']), WAIT);
    expect(chat.conversation(id)?.closed).toBeUndefined();
  }, 60_000);

  it('stays readable when the user was removed, and says so', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { made, general, id } = await community(owner, reader);
    const [storage, store] = [memoryStorage(), memoryChatStore()];
    const chat = await openChat(reader, storage, store);
    await general.sendMessage({ text: 'Bread at 6' });
    await vi.waitFor(() => expect(chat.messages(id)).toHaveLength(1), WAIT);
    await made.admin.banMembers([reader.pubkey], { refound: true });
    await vi.waitFor(() => expect(chat.conversation(id)?.closed).toBe('removed'), WAIT);
    expect((await chat.send(id, { content: 'Hello?' })).success).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 500));
    chat.stop();
    // Also later: it isn't taken for a community the user left
    const again = stopping(await openChat(reader, storage, store), (c) => c.stop());
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(again.conversation(id)?.closed).toBe('removed');
    expect(again.messages(id).map((m) => m.content)).toEqual(['Bread at 6']);
    await again.deleteClosed(id);
    again.stop();
    const later = stopping(await openChat(reader, storage, store), (c) => c.stop());
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(await later.list()).toEqual([]);
  }, 60_000);
});
