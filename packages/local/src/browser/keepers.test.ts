import { clearPublicKeyCache, type SignedEvent } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readKept, writeKept, writeKeptAll } from '../keep';
import { memorySettings } from '../settings';
import { registerSharedSetting } from '../sharedSettings';

const relay: SignedEvent[] = [];
const sent = vi.hoisted(() => ({ success: 1 }));

vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  getPublishRelays: async () => ['wss://mine.example'],
  fetchEvents: async () => [...relay],
  publishToRelays: async (event: SignedEvent) => {
    if (sent.success > 0) relay.push(event);
    return { success: sent.success, failed: 0, results: [] };
  },
}));

const { registerNostrKeeper, registerSettingsKeeper } = await import('./keepers');

/** The page's signer (NIP-07 `window.nostr`), signed in as `me` */
const installSigner = (more: object = {}): void => {
  vi.stubGlobal('window', { nostr: signer(more) });
  vi.stubGlobal('nostr', signer(more));
};
const signer = (more: object) => ({
  getPublicKey: async () => 'me',
  signEvent: async (event: object) => ({ ...event, id: `id${relay.length}`, sig: 'sig' }),
  ...more,
});

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  relay.length = 0;
  sent.success = 1;
  clearPublicKeyCache();
  vi.unstubAllGlobals();
});

describe('registered keepers', () => {
  it('private keeps values as settings with a prefix', async () => {
    const store = memorySettings();
    stops.push(registerSettingsKeeper(store, 'private', 'kept:'));
    await writeKept('private', 'theme', 'x');
    expect(await store.all()).toEqual({ 'kept:theme': 'x' });
  });

  it('private keeps values in the settings store it is given', async () => {
    const store = memorySettings();
    stops.push(registerSettingsKeeper(store));
    expect((await writeKept('private', 'theme', { scheme: 'dark' })).success).toBe(true);
    expect(await store.get('theme')).toEqual({ scheme: 'dark' });
    expect(await readKept('private', 'theme')).toEqual({
      success: true,
      data: { scheme: 'dark' },
    });
  });

  it("nostr keeps values in the shared settings event with the page's signer", async () => {
    installSigner({
      nip44: {
        encrypt: async (pubkey: string, text: string) => `${pubkey}:${btoa(text)}`,
        decrypt: async (pubkey: string, text: string) => atob(text.slice(pubkey.length + 1)),
      },
    });
    stops.push(registerNostrKeeper());
    // Not registered by a component (Q31 on #713): refused, nothing published
    const unregistered = await writeKept('nostr', 'theme', 'dark');
    expect(unregistered.success ? '' : unregistered.error.message).toContain('registered');
    expect(relay).toEqual([]);
    stops.push(registerSharedSetting('theme', 'Light, dark or system'));
    expect((await writeKeptAll('nostr', { theme: 'dark', 'x-other-zoom': 2 })).success).toBe(false);
    expect(relay).toEqual([]);
    // Registered: written
    expect((await writeKept('nostr', 'theme', 'dark')).success).toBe(true);
    expect(relay[0]?.kind).toBe(30078);
    expect(relay[0]?.tags).toEqual([['d', 'evolustr:settings:v1']]);
    expect(relay[0]?.content.startsWith('me:')).toBe(true);
    expect(await readKept('nostr', 'theme')).toEqual({ success: true, data: 'dark' });
    sent.success = 0;
    expect((await writeKept('nostr', 'theme', 'light')).success).toBe(false);
  });

  it("nostr fails as a result when the signer can't encrypt", async () => {
    installSigner();
    stops.push(registerNostrKeeper(), registerSharedSetting('theme', 'Light, dark or system'));
    const written = await writeKept('nostr', 'theme', 'dark');
    expect(written.success ? '' : written.error.message).toContain('NIP-44');
  });
});
