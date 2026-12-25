import { memorySettings } from '@stufftr/local';
import { describe, expect, it, vi } from 'vitest';
import { createChat } from './chat';
import { shouldApplySyncedDraft } from './draftSync';
import { matchesSearch } from './listFilter';
import { conversationName, nameOf } from './people';
import {
  CHAT_PREFIX,
  chatSettings,
  chatSyncPart,
  hideMessages,
  isMuted,
  nicknames,
  setNickname,
  togglePinnedMessage,
  updateChatSettings,
} from './settings';
import { testAccount } from './testing';

describe('chat settings and draft sync (#641)', () => {
  it("stamps draftAt and keeps this device's edit, even when the stored one is later", async () => {
    const store = memorySettings();
    const pubkey = 'a'.repeat(64);
    // Another device, its clock ahead, wrote the stored draft
    await updateChatSettings(store, pubkey, 'c1', { draft: 'from phone', draftAt: 2000 });
    await updateChatSettings(store, pubkey, 'c1', { draft: 'typed here', draftAt: 1000 });
    expect(await chatSettings(store, pubkey, 'c1')).toMatchObject({
      draft: 'typed here',
      draftAt: 1000,
    });
    // Sending clears it, whatever the stored time
    await updateChatSettings(store, pubkey, 'c1', { draft: '', draftAt: 500 });
    expect(await chatSettings(store, pubkey, 'c1')).toMatchObject({ draft: '', draftAt: 500 });
  });

  it('chatSyncPart matches chat settings prefix', () => {
    const part = chatSyncPart();
    expect(part.settings?.(`${CHAT_PREFIX}${'a'.repeat(64)}:c1`)).toBe(true);
    expect(part.settings?.('other:key')).toBe(false);
  });

  it('notifies another chat session when a shared SettingsStore updates a draft', async () => {
    const sharedSettings = memorySettings();
    const account = testAccount();
    const a = await createChat({
      signer: account.signer,
      transports: [],
      settings: sharedSettings,
    });
    const b = await createChat({
      signer: account.signer,
      transports: [],
      settings: sharedSettings,
    });

    const listener = vi.fn();
    b.subscribe(listener);

    await a.configure('conv-1', { draft: 'hello from phone', draftAt: 5000 });
    expect(listener).toHaveBeenCalled();
    expect((await b.settings('conv-1')).draft).toBe('hello from phone');

    a.stop();
    b.stop();
  });

  it('does not overwrite local typing or editing with synced drafts', () => {
    expect(
      shouldApplySyncedDraft({ draft: '' }, { draft: 'from phone', draftAt: 10 }, false, false)
    ).toBe(true);
    expect(
      shouldApplySyncedDraft({ draft: '' }, { draft: 'from phone', draftAt: 10 }, true, false)
    ).toBe(false);
    expect(
      shouldApplySyncedDraft({ draft: '' }, { draft: 'from phone', draftAt: 10 }, false, true)
    ).toBe(false);
  });

  it('supports timed mute and clears mutedUntil on unmute (#550)', async () => {
    const store = memorySettings();
    const pubkey = 'a'.repeat(64);
    expect(isMuted({}, 1000)).toBe(false);
    expect(isMuted({ muted: true }, 1000)).toBe(true);
    expect(isMuted({ mutedUntil: 2000 }, 1000)).toBe(true);
    expect(isMuted({ mutedUntil: 2000 }, 2000)).toBe(false);

    await updateChatSettings(store, pubkey, 'c1', { mutedUntil: 5000 });
    expect(isMuted(await chatSettings(store, pubkey, 'c1'), 4000)).toBe(true);
    expect(isMuted(await chatSettings(store, pubkey, 'c1'), 5001)).toBe(false);

    await updateChatSettings(store, pubkey, 'c1', { muted: false });
    const unmuted = await chatSettings(store, pubkey, 'c1');
    expect(unmuted.mutedUntil).toBeUndefined();
    expect(isMuted(unmuted, 4000)).toBe(false);
  });

  it('tracks hiddenMessages without duplicates (#548)', async () => {
    const store = memorySettings();
    const pubkey = 'a'.repeat(64);
    const merged = hideMessages(['m1'], ['m1', 'm2']);
    expect(merged).toEqual(['m1', 'm2']);
    await updateChatSettings(store, pubkey, 'c1', { hiddenMessages: merged });
    expect((await chatSettings(store, pubkey, 'c1')).hiddenMessages).toEqual(['m1', 'm2']);
  });

  it('toggles pinnedMessages in order (#552)', () => {
    expect(togglePinnedMessage(undefined, 'm1')).toEqual(['m1']);
    expect(togglePinnedMessage(['m1'], 'm2')).toEqual(['m1', 'm2']);
    expect(togglePinnedMessage(['m1', 'm2'], 'm1')).toEqual(['m2']);
  });

  it('stores nicknames and custom chat titles synced via chatSyncPart (#628)', async () => {
    const store = memorySettings();
    const self = 'a'.repeat(64);
    const peer = 'b'.repeat(64);
    await setNickname(store, self, peer, 'Work Bob');
    const map = await nicknames(store, self);
    expect(map[peer]).toBe('Work Bob');
    expect(nameOf(peer, map)).toBe('Work Bob');

    const conv = { id: 'c1', transport: 'nip17', target: peer, members: [self, peer] };
    expect(conversationName(conv, self, 'You', { nicknames: map })).toBe('Work Bob');
    expect(conversationName(conv, self, 'You', { title: 'Project X', nicknames: map })).toBe(
      'Project X'
    );
    expect(
      matchesSearch(
        {
          conversation: conv,
          level: 'basic',
          settings: { title: 'Project X' },
          lastText: '',
          unread: 0,
          threads: [],
        },
        'project',
        self,
        map
      )
    ).toBe(true);
    expect(
      matchesSearch(
        { conversation: conv, level: 'basic', settings: {}, lastText: '', unread: 0, threads: [] },
        'work bob',
        self,
        map
      )
    ).toBe(true);

    // Clearing nickname removes it
    await setNickname(store, self, peer, '   ');
    expect((await nicknames(store, self))[peer]).toBeUndefined();
  });
});
