import { describe, expect, it } from 'vitest';
import { chatEntryTarget } from '../chatEntryTarget';
import { ann, me, town } from '../fixtures/town';
import { chatMenuSource } from './menuSource';

async function open() {
  const t = await town();
  const source = chatMenuSource();
  source.set({ chat: t.chat });
  await expect.poll(() => source.entries().length).toBe(1);
  return { ...t, source };
}

describe('the chats as entries of a menu', () => {
  it('are plain data: a community, its channels, and the threads in them', async () => {
    const { source, says, replies, channels } = await open();
    const root = says(me, 'Lunch?');
    replies(ann, root, 'Yes');
    says(ann, 'Song?', channels.music);
    await expect
      .poll(() => source.entries())
      .toMatchObject([
        {
          label: 'Town',
          group: true,
          children: [
            {
              label: 'general',
              count: 0,
              detail: 'You: Lunch?',
              children: [{ label: 'Lunch?', count: 1 }],
            },
            { label: 'music', count: 1, detail: 'Song?', children: [] },
          ],
        },
      ]);
    const thread = source.entries()[0]?.children?.[0]?.children?.[0]?.id ?? '';
    expect(chatEntryTarget(thread)).toEqual({ conversation: channels.general.id, thread: root.id });
    // A thread the user isn't in has no entry
    const other = `${channels.general.id} ${'f'.repeat(64)}`;
    expect(source.markedFor?.(thread)).toBe(thread);
    expect(source.markedFor?.(other)).toBe(channels.general.id);
  });

  it('do what their menus say, and leave details to the panel', async () => {
    const { source, chat, channels } = await open();
    expect(source.act?.(channels.music.id, 'pin')).toBe(true);
    await expect.poll(async () => (await chat.settings(channels.music.id)).pinned).toBe(true);
    await expect.poll(() => source.entries()[0]?.children?.[1]?.pinned).toBe(true);
    expect(source.act?.(channels.music.id, 'details')).toBe(false);
  });

  it('mute and leave a thread, as its own menu does', async () => {
    const { source, chat, says, replies, channels } = await open();
    const root = says(me, 'Lunch?');
    replies(ann, root, 'Yes');
    const threads = () => source.entries()[0]?.children?.[0]?.children ?? [];
    await expect.poll(() => threads().length).toBe(1);
    const id = threads()[0]?.id ?? '';
    source.act?.(id, 'mute');
    await expect.poll(() => threads()[0]).toMatchObject({ quiet: true, badges: [{ text: '🔕' }] });
    expect(threads()[0]?.actions?.[0]?.label).toBe('Unmute');
    source.act?.(id, 'leave');
    await expect.poll(threads).toEqual([]);
    const kept = (await chat.settings(channels.general.id)).threads?.[root.id];
    expect(kept).toMatchObject({ joined: false, muted: false });
    expect(source.act?.(id, 'details')).toBe(false);
  });

  it('go at once, also when an older load of the list ends last', async () => {
    const { source, chat, channels, tell, says } = await open();
    const { settings } = chat;
    const waiting: Array<() => void> = [];
    // The next load is held up while it reads the settings
    chat.settings = async (id) => {
      const kept = await settings(id);
      await new Promise<void>((resolve) => waiting.push(resolve));
      return kept;
    };
    says(ann, 'Hi');
    await expect.poll(() => waiting.length).toBeGreaterThan(0);
    chat.settings = settings;
    for (const { id } of Object.values(channels)) tell().onLeft(id);
    await expect.poll(() => source.entries()).toEqual([]);
    for (const go of waiting) go();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(source.entries()).toEqual([]);
  });

  it('show what is new while more keeps arriving', async () => {
    const { source, chat, says } = await open();
    const { settings } = chat;
    // Reading the settings takes longer than the next message
    chat.settings = async (id) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return settings(id);
    };
    let count = 0;
    const burst = setInterval(() => {
      count += 1;
      says(ann, `${count}`);
    }, 2);
    await expect
      .poll(() => source.entries()[0]?.children?.some((c) => (c.count ?? 0) > 0), {
        timeout: 500,
        interval: 5,
      })
      .toBe(true)
      .finally(() => {
        clearInterval(burst);
      });
  });
});
