import { memorySettings } from '@stufftr/local';
import { describe, expect, it, vi } from 'vitest';
import { ann, ben, me, town } from './fixtures/town';
import { matchesFilter } from './listFilter';
import { APP_DATA_KIND, reaction } from './messages';
import type { MutedPeople, MuteList } from './muteList';
import { notifyMessages } from './notifications';
import { timeline } from './timeline';
import type { Conversation } from './types';

/** A mute list that relays keep; `answer` is what they say of it */
function listOf(...people: string[]) {
  let kept: MutedPeople = { people, at: people.length > 0 ? 1 : 0, isWhole: true };
  const list: MuteList = {
    read: async () => kept,
    change: async (person, isMuted) => {
      const others = kept.people.filter((p) => p !== person);
      kept = { people: isMuted ? [...others, person] : others, at: kept.at + 1, isWhole: true };
      return { success: true, data: kept };
    },
  };
  return {
    list,
    answer: (next: Partial<MutedPeople>) => {
      kept = { ...kept, ...next };
    },
  };
}
const withAnn: Conversation = {
  ...{ id: 'town:ann', transport: 'town', target: 'ann', members: [me, ann] },
};

describe('a blocked person', () => {
  it('shows nothing: no message, reaction, unread count or notification', async () => {
    const { chat, channels, says, arrives } = await town({ muteList: listOf().list });
    const { id } = channels.general;
    const notify = vi.fn();
    notifyMessages([chat], notify);
    const hello = says(ben, 'Hello');
    says(ann, 'Spam');
    arrives(ann, reaction(hello, '👎'));
    expect((await chat.block(ann, true)).success).toBe(true);
    says(ann, 'More spam');
    const entries = timeline(chat.messages(id), me);
    expect(entries.map((e) => [e.text, e.reactions])).toEqual([['Hello', []]]);
    const general = (await chat.list()).find((s) => s.conversation.id === id);
    expect(general).toMatchObject({ lastText: 'Hello', unread: 1 });
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(2));
    expect(notify.mock.calls.map(([n]) => n.message.content)).toEqual(['Hello', 'Spam']);
    // What keeps copies has them all, and they show again once unblocked
    expect(chat.messages(id, { blocked: true })).toHaveLength(4);
    await chat.block(ann, false);
    expect(timeline(chat.messages(id), me)).toHaveLength(3);
  });

  it('still gives apps their data, e.g. a group’s keys', async () => {
    const { chat, channels, arrives } = await town({ muteList: listOf(ann).list });
    await vi.waitFor(() => expect(chat.isBlocked(ann)).toBe(true));
    arrives(ann, { kind: APP_DATA_KIND, content: 'keys' });
    expect(chat.messages(channels.general.id)).toHaveLength(1);
  });

  it('takes their chat with the user off the list, not the groups they are in', async () => {
    const { chat, tell } = await town({ muteList: listOf().list });
    tell().onConversation(withAnn);
    const shown = async (filter = {}) =>
      (await chat.list()).filter((s) => matchesFilter(s, filter)).map((s) => s.conversation.id);
    expect(await shown()).toContain('town:ann');
    await chat.block(ann, true);
    expect(await shown()).toEqual(['town:general', 'town:music']);
    expect(await shown({ blocked: true })).toEqual(['town:ann']);
  });

  it('is remembered on the device, whatever an older or unreadable list says', async () => {
    const settings = memorySettings();
    const { list, answer } = listOf();
    const first = await town({ settings, muteList: list });
    await first.chat.block(ann, true);
    await vi.waitFor(async () =>
      expect(await settings.get(`chat:${me}:blocked`)).toMatchObject({ people: [ann] })
    );
    const again = async () => {
      const { chat } = await town({ settings, muteList: list });
      await new Promise((resolve) => setTimeout(resolve, 5));
      return chat;
    };
    const offline = { ...list, read: async () => undefined };
    expect((await town({ settings, muteList: offline })).chat.isBlocked(ann)).toBe(true);
    answer({ people: [], at: 0 });
    expect((await again()).isBlocked(ann)).toBe(true);
    answer({ people: [ben], at: 9, isWhole: false });
    const chat = await again();
    expect([ann, ben].map(chat.isBlocked)).toEqual([true, true]);
    answer({ people: [], at: 10, isWhole: true });
    expect((await again()).isBlocked(ann)).toBe(false);
  });

  it('is never the user, and nobody without a list to keep them on', async () => {
    const { chat } = await town({ muteList: listOf(me).list });
    expect((await chat.block(me, true)).success).toBe(false);
    expect(chat.isBlocked(me)).toBe(false);
    expect((await (await town()).chat.block(ann, true)).success).toBe(false);
  });
});
