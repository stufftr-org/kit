/**
 * Keepers: where a value is kept by key (`{ read, write }`), the shape `@stufftr/ui`'s
 * `registerKeeper` takes (#713). Here the two this package can reach: a settings store (the user's
 * private space, synced between their devices by evolustr) and the user's own app data on Nostr
 * (NIP-78, encrypted to themselves with NIP-44). Built on what they're given, no browser and no
 * UI; `/browser` registers them with the page's signer and stores.
 */

import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { AccountSigner, FetchFilter, SignedEvent } from '@stufftr/signer';
import type { SettingsStore, SettingValue } from './settings';
import { fail, ok, type Result } from './store';

/** Reads and writes values by key; a failure is a result (`@stufftr/ui`'s `Keeper`) */
export interface ValueKeeper {
  read: (key: string) => Promise<Result<unknown>>;
  write: (key: string, value: unknown) => Promise<Result<void>>;
}

const failed = (error: unknown): Result<never> =>
  fail(error instanceof Error ? error : String(error));

/** The value as JSON data (what JSON keeps of it) */
const asJson = (value: unknown): SettingValue => JSON.parse(JSON.stringify(value)) as SettingValue;

/**
 * A keeper over a settings store, each key a setting: `startEvolustrSync()`'s `settings` keeps
 * it in the user's private space (synced when a sync part names the setting, else on this device)
 */
export function settingsKeeper(store: SettingsStore): ValueKeeper {
  return {
    read: async (key) => {
      try {
        return ok(await store.get(key));
      } catch (error) {
        return failed(error);
      }
    },
    write: async (key, value) => {
      try {
        return await store.set(key, asJson(value));
      } catch (error) {
        return failed(error);
      }
    },
  };
}

/** Kind of NIP-78 app data */
export const APP_DATA_KIND = 30078;

/**
 * The `d` tag prefix of a user's own settings on Nostr: `stufftr.setting:<key>`, apart from
 * manifests and posts (`stufftr:<id>`)
 */
export const NOSTR_SETTING_PREFIX = 'stufftr.setting:';

/** The `d` tag a setting is kept under */
export const nostrSettingDTag = (key: string): string => `${NOSTR_SETTING_PREFIX}${key}`;

/** The relay filter for the user's setting */
export const nostrSettingFilter = (pubkey: string, key: string): FetchFilter => ({
  kinds: [APP_DATA_KIND],
  authors: [pubkey],
  '#d': [nostrSettingDTag(key)],
});

/** The newest of `events` that is the user's setting under `key` */
export function newestNostrSetting(
  events: readonly SignedEvent[],
  pubkey: string,
  key: string
): SignedEvent | undefined {
  const dTag = nostrSettingDTag(key);
  return events
    .filter(
      (event) =>
        event.kind === APP_DATA_KIND &&
        event.pubkey === pubkey &&
        event.tags.some((tag) => tag[0] === 'd' && tag[1] === dTag)
    )
    .reduce<SignedEvent | undefined>(
      (newest, event) => (!newest || event.created_at > newest.created_at ? event : newest),
      undefined
    );
}

/** The unsigned event of a setting: its value encrypted to the user (`content`) */
export const nostrSettingEvent = (
  key: string,
  content: string,
  createdAt: number
): Omit<UnsignedNostrEvent, 'pubkey'> => ({
  kind: APP_DATA_KIND,
  created_at: createdAt,
  tags: [
    ['d', nostrSettingDTag(key)],
    ['alt', 'An app setting, encrypted to its author'],
  ],
  content,
});

/** What the Nostr keeper needs: the user's signer, and reading and publishing on their relays */
export interface NostrKeeperOptions {
  signer: Pick<AccountSigner, 'getPublicKey' | 'signEvent' | 'nip44'>;
  /** The user's events matching `filter` (from their relays) */
  fetch: (filter: FetchFilter, pubkey: string) => Promise<SignedEvent[]>;
  /** Publishes the signed event to the user's relays; rejects when none took it */
  publish: (event: SignedEvent) => Promise<void>;
  /** Now, in seconds (tests) */
  now?: () => number;
}

/**
 * A keeper on Nostr: each key the user's NIP-78 app data (kind 30078, `stufftr.setting:<key>`),
 * the value as JSON encrypted to themselves (NIP-44), so only they read it, in any app they sign
 * in to
 */
export function nostrKeeper(options: NostrKeeperOptions): ValueKeeper {
  const { signer, now = () => Math.floor(Date.now() / 1000) } = options;
  return {
    read: async (key) => {
      try {
        const pubkey = await signer.getPublicKey();
        const events = await options.fetch(nostrSettingFilter(pubkey, key), pubkey);
        const event = newestNostrSetting(events, pubkey, key);
        if (!event) return ok(undefined);
        return ok(JSON.parse(await signer.nip44.decrypt(pubkey, event.content)) as unknown);
      } catch (error) {
        return failed(error);
      }
    },
    write: async (key, value) => {
      try {
        const pubkey = await signer.getPublicKey();
        const content = await signer.nip44.encrypt(pubkey, JSON.stringify(value));
        await options.publish(await signer.signEvent(nostrSettingEvent(key, content, now())));
        return ok(undefined);
      } catch (error) {
        return failed(error);
      }
    },
  };
}
