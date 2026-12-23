import { describe, expect, it } from 'vitest';
import { edit } from './messages';
import { ann, ben, me, town } from './testTown';
import { timeline } from './timeline';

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
    const hide = (hidden?: 'moderator') =>
      tell().onMessage({ ...rude, conversation, ...(hidden ? { hidden } : {}) });
    hide('moderator');
    const entries = (revealed?: ReadonlySet<string>) =>
      timeline(chat.messages(conversation), me, revealed ? { revealed } : {});
    expect(entries()[1]).toMatchObject({ text: '', deleted: true, hidden: 'moderator' });
    expect(await summary(t)).toMatchObject({ lastText: 'Hello', unread: 1 });
    const [, shown] = entries(new Set([rude.id]));
    expect(shown).toMatchObject({ text: 'Very rude', deleted: false });
    expect(shown?.hidden).toBeUndefined();
    // The moderator takes it back
    hide();
    expect(entries()[1]).toMatchObject({ text: 'Very rude', deleted: false });
  });

  it("isn't kept when this device never had it", async () => {
    const { chat, channels, tell } = await town();
    tell().onMessage({
      id: 'f'.repeat(64),
      pubkey: ben,
      kind: 9,
      content: 'Rude',
      tags: [],
      created_at: 1,
      conversation: channels.general.id,
      hidden: 'moderator',
    });
    expect(chat.messages(channels.general.id)).toEqual([]);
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
});
