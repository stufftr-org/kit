import { describe, expect, it } from 'vitest';
import { ann, ben, me, town } from './fixtures/town';
import { deletion, edit, reaction } from './messages';
import { notifyMessages } from './notifications';
import { makeRumor, now } from './rumor';
import { memoryChatStore } from './store';
import { timeline } from './timeline';
import type { MessageDraft } from './types';

type Town = Awaited<ReturnType<typeof town>>;

const summary = async ({ chat, channels }: Town) =>
  (await chat.list()).find((s) => s.conversation.id === channels.general.id);

describe('a message someone else took away', () => {
  it('stays on the device, but shows nothing of it until the user wants to see it', async () => {
    const t = await town();
    const { chat, channels, says, arrives, tell } = t;
    const conversation = channels.general.id;
    says(ann, 'Hello');
    const rude = says(ben, 'Rude');
    arrives(ben, edit(rude, 'Very rude'));
    tell().onHidden(conversation, 'moderator', (m) => m.id === rude.id);
    const entries = (revealed?: ReadonlySet<string>) =>
      timeline(chat.messages(conversation), me, revealed ? { revealed } : {});
    expect(entries()[1]).toMatchObject({ text: '', deleted: true, hidden: 'moderator' });
    expect(await summary(t)).toMatchObject({ lastText: 'Hello', unread: 1 });
    const [, shown] = entries(new Set([rude.id]));
    expect(shown).toMatchObject({ text: 'Very rude', deleted: false });
    expect(shown?.hidden).toBeUndefined();
    // The moderator takes it back
    tell().onHidden(conversation, 'moderator', () => false);
    expect(entries()[1]).toMatchObject({ text: 'Very rude', deleted: false });
  });

  it('is everything a banned person wrote, but not their reactions', async () => {
    const { chat, channels, says, arrives, tell } = await town();
    const { general } = channels;
    const hello = says(ann, 'Hello');
    says(ben, 'Spam');
    arrives(ben, reaction(hello, '👍'));
    tell().onHidden(general.id, 'banned', (m) => m.pubkey === ben);
    const [first, second] = timeline(chat.messages(general.id), me);
    expect(first).toMatchObject({ text: 'Hello', reactions: [{ emoji: '👍' }] });
    expect(second).toMatchObject({ text: '', hidden: 'banned' });
  });
});

describe('what is hidden', () => {
  const hiddenIn = ({ chat, channels }: Town) =>
    chat.messages(channels.general.id).map((m) => m.hidden);

  it('stays so when a relay sends it again, and what a banned person writes next is too', async () => {
    const t = await town();
    const conversation = t.channels.general.id;
    const spam = t.says(ben, 'Spam');
    t.tell().onHidden(conversation, 'banned', (m) => m.pubkey === ben);
    t.tell().onMessage({ ...spam, conversation });
    t.says(ben, 'More spam');
    t.says(ann, 'Hello');
    expect(hiddenIn(t)).toEqual(['banned', 'banned', undefined]);
    // One reason doesn't undo another
    t.tell().onHidden(conversation, 'moderator', () => false);
    expect(hiddenIn(t)).toEqual(['banned', 'banned', undefined]);
    t.tell().onHidden(conversation, 'banned', () => false);
    expect(hiddenIn(t)).toEqual([undefined, undefined, undefined]);
  });

  it('stays so after a start, until the transport says otherwise', async () => {
    const store = memoryChatStore();
    const before = await town({ store });
    const conversation = before.channels.general.id;
    const spam = before.says(ben, 'Spam');
    before.tell().onHidden(conversation, 'banned', (m) => m.pubkey === ben);
    before.chat.stop();
    const t = await town({ store });
    t.tell().onMessage({ ...spam, conversation });
    expect(hiddenIn(t)).toEqual(['banned']);
    t.tell().onHidden(conversation, 'banned', () => false);
    expect(hiddenIn(t)).toEqual([undefined]);
  });

  it('notifies nobody', async () => {
    const { chat, channels, tell } = await town();
    const conversation = channels.general.id;
    const texts: string[] = [];
    notifyMessages([chat], ({ message }) => texts.push(message.content));
    const says = (pubkey: string, content: string) =>
      tell().onMessage({
        ...makeRumor({ kind: 9, content, tags: [], created_at: now() }, pubkey),
        conversation,
      });
    tell().onHidden(conversation, 'banned', (m) => m.pubkey === ben);
    says(ben, 'Spam');
    says(ann, 'Hello');
    await expect.poll(() => texts).toEqual(['Hello']);
  });
});

describe('a message its author deleted', () => {
  it('is gone from the device with its edits, and a copy of it stays gone', async () => {
    const store = memoryChatStore();
    const { chat, channels, says, arrives, tell } = await town({ store });
    const conversation = channels.general.id;
    const root = says(ann, 'The door code is 1234');
    arrives(ann, edit(root, 'The door code is 5678'));
    says(ben, 'Thanks');
    // Only its author can
    arrives(ben, deletion(root));
    // Whole sentences: digits alone can turn up in the data's hex ids by chance (#819)
    expect(JSON.stringify(await store.messages())).toContain('The door code is 1234');
    arrives(ann, deletion(root));
    tell().onMessage({ ...root, conversation });
    const kept = JSON.stringify([await store.messages(), chat.messages(conversation)]);
    expect(kept).not.toContain('The door code is 1234');
    expect(kept).not.toContain('The door code is 5678');
    expect(timeline(chat.messages(conversation), me)).toMatchObject([
      { deleted: true, text: '' },
      { deleted: false, text: 'Thanks' },
    ]);
  });
});

describe('a deleted message', () => {
  it('stays where it was among those of the same second', async () => {
    const { chat, channels, tell } = await town();
    const conversation = channels.general.id;
    const says = (content: string, ms: string, draft: MessageDraft = { content }) => {
      const tags = [...(draft.tags ?? []), ['ms', ms]];
      const rumor = makeRumor({ kind: 9, ...draft, tags, created_at: 1000 }, ann);
      tell().onMessage({ ...rumor, conversation });
      return rumor;
    };
    says('One', '100');
    const two = says('Two', '200');
    says('Three', '300');
    says('', '400', deletion(two));
    const shown = timeline(chat.messages(conversation), me).map((e) => e.text);
    expect(shown).toEqual(['One', '', 'Three']);
  });
});

describe('a community', () => {
  it('goes with all its channels when the user left it', async () => {
    const { chat, channels, says, tell } = await town();
    says(ann, 'Hello');
    says(ann, 'Song?', channels.music);
    await chat.leave(channels.general.id);
    tell().onLeft(channels.music.id);
    await expect.poll(async () => chat.list()).toEqual([]);
    expect(chat.messages(channels.music.id)).toEqual([]);
  });

  it('stays readable when the user was removed, until they delete it or are back', async () => {
    const { chat, channels, sent, says, tell } = await town();
    const { general, music } = channels;
    says(ann, 'Hello');
    for (const c of [general, music]) tell().onConversation({ ...c, closed: 'removed' });
    expect((await chat.send(general.id, { content: 'Hi' })).success).toBe(false);
    expect(sent).toEqual([]);
    expect(chat.messages(general.id)).toHaveLength(1);
    for (const c of [general, music]) tell().onConversation({ ...c, closed: undefined });
    expect((await chat.send(general.id, { content: 'Hi' })).success).toBe(true);
    // Nothing is deleted while they are in it
    await chat.deleteClosed(general.id);
    expect(await chat.list()).toHaveLength(2);
    for (const c of [general, music]) tell().onConversation({ ...c, closed: 'removed' });
    await chat.deleteClosed(general.id);
    expect(await chat.list()).toEqual([]);
  });

  it('a deleted channel stays readable, and is deleted from the device alone', async () => {
    const { chat, channels, says, tell } = await town();
    const { general, music } = channels;
    says(ann, 'Hello');
    for (const c of [general, music]) tell().onConversation({ ...c, closed: 'deleted' });
    const sent = await chat.send(general.id, { content: 'Hi' });
    expect(!sent.success && sent.error.message).toBe('This channel was deleted');
    expect(chat.messages(general.id)).toHaveLength(1);
    await chat.deleteClosed(general.id);
    expect((await chat.list()).map((s) => s.conversation.id)).toEqual([music.id]);
    // The transport says so again at each start: it doesn't come back
    tell().onConversation({ id: general.id, closed: 'deleted' });
    tell().onConversation({ id: music.id, closed: 'deleted' });
    expect((await chat.list()).map((s) => s.conversation.title)).toEqual(['music']);
  });
});
