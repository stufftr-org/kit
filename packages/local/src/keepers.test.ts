import { matchesFilter, type SignedEvent } from '@stufftr/signer';
import * as nip44 from 'nostr-tools/nip44';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { describe, expect, it } from 'vitest';
import { type NostrKeeperOptions, nostrKeeper, nostrSettingDTag, settingsKeeper } from './keepers';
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
  };
  return { pubkey, relay, options };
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

describe('nostrKeeper', () => {
  it('writes NIP-78 app data encrypted to the user, and reads the newest back', async () => {
    const { pubkey, relay, options } = nostrUser();
    const keeper = nostrKeeper(options);
    expect(await keeper.read('theme')).toEqual({ success: true, data: undefined });
    await keeper.write('theme', { scheme: 'dark' });
    await keeper.write('theme', { scheme: 'light' });

    expect(relay).toHaveLength(2);
    const event = relay[1] as SignedEvent;
    expect(event.kind).toBe(30078);
    expect(event.pubkey).toBe(pubkey);
    expect(event.tags).toContainEqual(['d', nostrSettingDTag('theme')]);
    expect(nostrSettingDTag('theme')).toBe('stufftr.setting:theme');
    expect(event.content).not.toContain('light');
    expect(await keeper.read('theme')).toEqual({ success: true, data: { scheme: 'light' } });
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
    expect((await offline.write('theme', {})).success).toBe(false);
  });
});
