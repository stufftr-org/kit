import { createOutbox, memorySettings, memoryStorage } from '@stufftr/local';
import { describe, expect, it, vi } from 'vitest';
import { chatDrafts } from './drafts';
import { keptSettings } from './keptSettings';
import { chatSettings, updateChatSettings } from './settings';

const ME = 'a'.repeat(64);
const CHAT = 'nip17:x';
const name = (part = '') => `chat:${ME}:${part}${CHAT}`;

const open = (store = memorySettings()) =>
  keptSettings({
    store,
    pubkey: ME,
    drafts: chatDrafts(createOutbox(memoryStorage()), ME),
    changed: () => {},
  });

describe('a chat’s settings by sort of data (#707)', () => {
  it('are kept apart, and read as one', async () => {
    const store = memorySettings();
    const settings = {
      readAt: 5,
      title: 'Work',
      pinned: true,
      threads: { t: { readAt: 3, muted: true } },
    };
    await updateChatSettings(store, ME, CHAT, settings);
    expect(await store.all()).toEqual({
      [name('read:')]: { readAt: 5, threads: { t: { readAt: 3 } } },
      [name('names:')]: { title: 'Work' },
      [name()]: { pinned: true, threads: { t: { muted: true } } },
    });
    expect(await chatSettings(store, ME, CHAT)).toEqual(settings);
  });

  it('take over what was kept as one before', async () => {
    const store = memorySettings();
    await store.set(name(), { readAt: 5, title: 'Work' });
    await updateChatSettings(store, ME, CHAT, { pinned: true });
    expect(await chatSettings(store, ME, CHAT)).toEqual({ readAt: 5, title: 'Work', pinned: true });
    expect(await store.get(name())).toEqual({ pinned: true });
  });

  it('write back what an older copy of another device lacks', async () => {
    const store = memorySettings();
    const kept = await open(store);
    await kept.configure(CHAT, { readAt: 9, hiddenMessages: ['m1'] });
    await store.set(name('read:'), { readAt: 4 });
    await store.set(name(), { hiddenMessages: ['m2'] });
    await vi.waitFor(async () =>
      expect(await chatSettings(store, ME, CHAT)).toEqual({
        readAt: 9,
        hiddenMessages: ['m2', 'm1'],
      })
    );
    kept.stop();
  });

  it('write nothing back once the settings are gone from here', async () => {
    const store = memorySettings();
    const kept = await open(store);
    await kept.configure(CHAT, { readAt: 9 });
    for (const key of Object.keys(await store.all())) await store.remove(key);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await store.all()).toEqual({});
    kept.stop();
  });
});
