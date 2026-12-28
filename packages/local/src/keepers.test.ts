import { mergeSettings, parseSettings } from '@evolustr/core';
import { matchesFilter, type SignedEvent } from '@stufftr/signer';
import * as nip44 from 'nostr-tools/nip44';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { describe, expect, it } from 'vitest';
import { mergeSettingsDocs, parseSettingsDoc, settingsKey } from './evolustrSettings';
import {
  type NostrKeeperOptions,
  newestSettingsEvent,
  nostrKeeper,
  settingsKeeper,
} from './keepers';
import { memorySettings } from './settings';

/** A user with a key in memory, and relays that keep what they get */
function nostrUser() {
  const secret = generateSecretKey();
  const pubkey = getPublicKey(secret);
  const key = (other: string) => nip44.v2.utils.getConversationKey(secret, other);
  const relay: SignedEvent[] = [];
  const options: NostrKeeperOptions = {
    signer: {
      getPublicKey: async () => pubkey,
      signEvent: async (event) => finalizeEvent(event, secret) as unknown as SignedEvent,
      nip44: {
        encrypt: async (other, text) => nip44.v2.encrypt(text, key(other)),
        decrypt: async (other, text) => nip44.v2.decrypt(text, key(other)),
      },
    },
    fetch: async (filter) => relay.filter((event) => matchesFilter(event, filter)),
    publish: async (event) => {
      relay.push(event);
    },
    now: () => 1_700_000_000 + relay.length,
    // The keys components registered (`isSharedSetting` in the page)
    allowed: (key) => ['theme', 'x-stufftr-theme', 'theme-full', 'language'].includes(key),
  };
  return { pubkey, secret, relay, options };
}

describe('settingsKeeper', () => {
  it('keeps values as settings', async () => {
    const store = memorySettings();
    const keeper = settingsKeeper(store);
    expect(await keeper.read('theme')).toEqual({ success: true, data: undefined });
    expect((await keeper.write('theme', { scheme: 'dark', font: undefined })).success).toBe(true);
    expect(await store.get('theme')).toEqual({ scheme: 'dark' });
    expect(await keeper.read('theme')).toEqual({ success: true, data: { scheme: 'dark' } });
  });
});

describe('settingsKeeper watching a value', () => {
  it('tells when that value changes, not when another one does', async () => {
    const store = memorySettings();
    const keeper = settingsKeeper(store, 'kept:');
    let told = 0;
    const stop = keeper.watch?.('theme', () => {
      told++;
    });
    const settled = () => new Promise((resolve) => setTimeout(resolve));
    await settled();
    await store.set('kept:other', 1);
    await settled();
    expect(told).toBe(0);
    await store.set('kept:theme', { scheme: 'dark' });
    await settled();
    expect(told).toBe(1);
    stop?.();
    await store.set('kept:theme', { scheme: 'light' });
    await settled();
    expect(told).toBe(1);
  });
});

describe('settingsKeeper with a prefix', () => {
  it('keeps each key as a setting named prefix + key', async () => {
    const store = memorySettings();
    const keeper = settingsKeeper(store, 'kept:');
    await keeper.write('theme', { scheme: 'dark' });
    expect(await store.all()).toEqual({ 'kept:theme': { scheme: 'dark' } });
    expect(await keeper.read('theme')).toEqual({ success: true, data: { scheme: 'dark' } });
  });
});

/** The settings document of the event, decrypted as any app with the user's key would */
async function decrypted(user: ReturnType<typeof nostrUser>, event: SignedEvent) {
  return JSON.parse(await user.options.signer.nip44.decrypt(user.pubkey, event.content));
}

describe('nostrKeeper: evolustr’s shared settings event', () => {
  it('reads, merges and writes the one event, keeping other apps’ fields', async () => {
    const user = nostrUser();
    const { pubkey, relay, options } = user;
    // Another app wrote language and its own key before
    const before = {
      v: 1,
      values: {
        language: { value: 'cs', at: 1_600_000_000 },
        'x-other-zoom': { value: 2, at: 1_600_000_001 },
      },
    };
    relay.push(
      finalizeEvent(
        {
          kind: 30078,
          created_at: 1_600_000_001,
          tags: [['d', 'evolustr:settings:v1']],
          content: await options.signer.nip44.encrypt(pubkey, JSON.stringify(before)),
        },
        user.secret
      ) as unknown as SignedEvent
    );
    const keeper = nostrKeeper(options);
    expect(keeper.explicit).toBe(true);
    expect(keeper.shared).toBe(true);
    expect(await keeper.read('language')).toEqual({ success: true, data: 'cs' });
    expect(await keeper.read('theme')).toEqual({ success: true, data: undefined });

    await keeper.writeAll?.({ theme: 'dark', 'x-stufftr-theme': { scheme: 'dark' } });
    expect(relay).toHaveLength(2);
    const event = relay[1] as SignedEvent;
    expect(event.kind).toBe(30078);
    expect(event.pubkey).toBe(pubkey);
    expect(event.tags).toEqual([['d', 'evolustr:settings:v1']]);
    expect(event.content).not.toContain('dark');
    const doc = await decrypted(user, event);
    expect(doc.v).toBe(1);
    expect(doc.values.language).toEqual(before.values.language);
    expect(doc.values['x-other-zoom']).toEqual(before.values['x-other-zoom']);
    expect(doc.values.theme).toEqual({ value: 'dark', at: event.created_at });
    expect(doc.values['x-stufftr-theme'].value).toEqual({ scheme: 'dark' });

    // evolustr's own reader takes it as its settings
    const parsed = parseSettings(JSON.stringify(doc));
    expect(parsed.ok && parsed.value.values.theme?.value).toBe('dark');
    expect(await keeper.read('x-stufftr-theme')).toEqual({
      success: true,
      data: { scheme: 'dark' },
    });
  });

  it('names other keys x-stufftr-<key> and refuses a standard key’s bad value', async () => {
    const user = nostrUser();
    const keeper = nostrKeeper(user.options);
    await keeper.write('theme-full', { scheme: 'dark' });
    const doc = await decrypted(user, user.relay[0] as SignedEvent);
    expect(Object.keys(doc.values)).toEqual(['x-stufftr-theme-full']);
    expect(await keeper.read('theme-full')).toEqual({ success: true, data: { scheme: 'dark' } });
    const bad = await keeper.write('theme', { scheme: 'dark' });
    expect(bad.success).toBe(false);
    expect(user.relay).toHaveLength(1);
  });

  it('writes only keys it is allowed, and nothing without `allowed` (Q31 on #713)', async () => {
    const user = nostrUser();
    const keeper = nostrKeeper(user.options);
    const zoom = await keeper.write('x-other-zoom', 2);
    expect(zoom.success ? '' : zoom.error.message).toContain('x-other-zoom');
    expect((await keeper.writeAll?.({ theme: 'dark', 'x-other-zoom': 2 }))?.success).toBe(false);
    const { allowed: _allowed, ...withoutAllowed } = user.options;
    const unchecked = nostrKeeper(withoutAllowed);
    expect((await unchecked.write('theme', 'dark')).success).toBe(false);
    expect(user.relay).toHaveLength(0);
    expect((await keeper.write('theme', 'dark')).success).toBe(true);
    expect(user.relay).toHaveLength(1);
  });

  it('never writes a page’s value (Q30 on #713)', async () => {
    const user = nostrUser();
    const keeper = nostrKeeper(user.options);
    const page = await keeper.write('30078:abc:genres#/genre', 'jazz');
    expect(page.success).toBe(false);
    const mixed = await keeper.writeAll?.({ theme: 'dark', 'page#/genre': 'jazz' });
    expect(mixed?.success).toBe(false);
    expect(user.relay).toHaveLength(0);
  });

  it('never overwrites settings it can’t read', async () => {
    const user = nostrUser();
    user.relay.push(
      finalizeEvent(
        { kind: 30078, created_at: 1, tags: [['d', 'evolustr:settings:v1']], content: 'garbled' },
        user.secret
      ) as unknown as SignedEvent
    );
    const keeper = nostrKeeper(user.options);
    expect((await keeper.write('theme', 'dark')).success).toBe(false);
    expect(user.relay).toHaveLength(1);
  });

  it('decrypts an event once, until a newer one comes', async () => {
    const user = nostrUser();
    let decrypts = 0;
    const decrypt = user.options.signer.nip44.decrypt;
    const keeper = nostrKeeper({
      ...user.options,
      signer: {
        ...user.options.signer,
        nip44: {
          ...user.options.signer.nip44,
          decrypt: (pubkey, text) => {
            decrypts++;
            return decrypt(pubkey, text);
          },
        },
      },
    });
    await keeper.write('language', 'en');
    await keeper.read('language');
    await keeper.read('theme');
    expect(decrypts).toBe(0);
  });

  it('merges per field as evolustr does', () => {
    const a = {
      v: 1 as const,
      values: { theme: { value: 'dark', at: 2 }, language: { value: 'cs', at: 1 } },
    };
    const b = {
      v: 1 as const,
      values: { theme: { value: 'light', at: 1 }, language: { value: 'en', at: 3 } },
    };
    expect(mergeSettingsDocs(a, b)).toEqual(mergeSettings(a, b));
    expect(settingsKey('fontScale')).toBe('fontScale');
    expect(settingsKey('x-app-k')).toBe('x-app-k');
    expect(settingsKey('theme-full')).toBe('x-stufftr-theme-full');
  });

  it("fails as a result without a signer, or when it can't publish", async () => {
    const { options } = nostrUser();
    const signedOut = nostrKeeper({
      ...options,
      signer: { ...options.signer, getPublicKey: () => Promise.reject(new Error('signed out')) },
    });
    const read = await signedOut.read('theme');
    expect(read.success ? undefined : read.error.message).toBe('signed out');
    const offline = nostrKeeper({
      ...options,
      publish: () => Promise.reject(new Error('No relay accepted the setting')),
    });
    expect((await offline.write('theme', 'dark')).success).toBe(false);
  });
});

describe('the settings event read', () => {
  const at = (id: string, created_at: number) =>
    ({
      id,
      pubkey: 'p',
      kind: 30078,
      created_at,
      tags: [['d', 'evolustr:settings:v1']],
      content: '',
      sig: '',
    }) as SignedEvent;

  it('takes the newest event, and of the same second the lowest id (NIP-01)', () => {
    expect(newestSettingsEvent([at('b', 2), at('a', 1)], 'p')?.id).toBe('b');
    expect(newestSettingsEvent([at('c', 2), at('b', 2)], 'p')?.id).toBe('b');
  });

  it('refuses values that are a list', () => {
    expect(parseSettingsDoc(JSON.stringify({ v: 1, values: ['dark'] })).success).toBe(false);
  });
});
