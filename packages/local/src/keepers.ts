/**
 * Keepers: where a value is kept by key (`{ read, write }`), the shape `@stufftr/ui`'s
 * `registerKeeper` takes (#713). Here the two this package can reach: a settings store (the user's
 * private space, synced between their devices by evolustr) and the settings all the user's apps
 * share on Nostr (evolustr's settings event, `evolustrSettings`). Built on what they're given, no
 * browser and no UI; `/browser` registers them with the page's signer and stores.
 */

import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { AccountSigner, FetchFilter, SignedEvent } from '@stufftr/signer';
import {
  APP_DATA_KIND,
  emptySettingsDoc,
  parseSettingsDoc,
  SETTINGS_D_TAG,
  type SettingsDoc,
  setSettings,
  settingsKey,
  settingValue,
} from './evolustrSettings';
import type { SettingsStore, SettingValue } from './settings';
import { fail, ok, type Result } from './store';

/** Reads and writes values by key; a failure is a result (`@stufftr/ui`'s `Keeper`) */
export interface ValueKeeper {
  read: (key: string) => Promise<Result<unknown>>;
  write: (key: string, value: unknown) => Promise<Result<void>>;
  /** Several keys in one write (one event) */
  writeAll?: (values: Readonly<Record<string, unknown>>) => Promise<Result<void>>;
  /** Written only on the user's explicit action (each write signs and encrypts) */
  explicit?: boolean;
  /** Its keys are the settings all the user's apps share */
  shared?: boolean;
  /** Who can read it (`@stufftr/ui`'s `KeepReach`) */
  reach?: 'device' | 'devices' | 'community' | 'apps' | 'app';
  /** Whom it shares with, for the user: a group's name (`@stufftr/ui`'s `Keeper.group`) */
  group?: string;
}

const failed = (error: unknown): Result<never> =>
  fail(error instanceof Error ? error : String(error));

/** The value as JSON data (what JSON keeps of it) */
const asJson = (value: unknown): SettingValue => JSON.parse(JSON.stringify(value)) as SettingValue;

/** The settings a keeper over a sync's settings keeps values under: `kept:<key>` */
export const KEPT_SETTING_PREFIX = 'kept:';

/**
 * A keeper over a settings store, each key a setting named `prefix + key`:
 * `startEvolustrSync()`'s `settings` keeps them in the user's private space (synced while its
 * "Kept settings" part is on and sync is active, else on this device)
 */
export function settingsKeeper(store: SettingsStore, prefix = ''): ValueKeeper {
  return {
    read: async (key) => {
      try {
        return ok(await store.get(prefix + key));
      } catch (error) {
        return failed(error);
      }
    },
    write: async (key, value) => {
      try {
        return await store.set(prefix + key, asJson(value));
      } catch (error) {
        return failed(error);
      }
    },
    reach: 'devices',
  };
}

/** The relay filter for the user's shared settings event */
export const settingsEventFilter = (pubkey: string): FetchFilter => ({
  kinds: [APP_DATA_KIND],
  authors: [pubkey],
  '#d': [SETTINGS_D_TAG],
});

/**
 * The newest of `events` that is the user's shared settings event; of two with the same
 * `created_at`, the one with the lowest id (NIP-01's rule for replaceable events)
 */
export function newestSettingsEvent(
  events: readonly SignedEvent[],
  pubkey: string
): SignedEvent | undefined {
  return events
    .filter(
      (event) =>
        event.kind === APP_DATA_KIND &&
        event.pubkey === pubkey &&
        event.tags.some((tag) => tag[0] === 'd' && tag[1] === SETTINGS_D_TAG)
    )
    .reduce<SignedEvent | undefined>(
      (newest, event) =>
        !newest ||
        event.created_at > newest.created_at ||
        (event.created_at === newest.created_at && event.id < newest.id)
          ? event
          : newest,
      undefined
    );
}

/** The unsigned settings event: the document encrypted to the user (`content`) */
export const settingsEvent = (
  content: string,
  createdAt: number
): Omit<UnsignedNostrEvent, 'pubkey'> => ({
  kind: APP_DATA_KIND,
  created_at: createdAt,
  tags: [['d', SETTINGS_D_TAG]],
  content,
});

/** What the Nostr keeper needs: the user's signer, and reading and publishing on their relays */
export interface NostrKeeperOptions {
  signer: Pick<AccountSigner, 'getPublicKey' | 'signEvent' | 'nip44'>;
  /** The user's events matching `filter` (from every one of their relays: a write builds on it) */
  fetch: (filter: FetchFilter, pubkey: string) => Promise<SignedEvent[]>;
  /** Publishes the signed event to the user's relays; rejects when none took it */
  publish: (event: SignedEvent) => Promise<void>;
  /**
   * Whether a component registered `key` (as given, before `settingsKey`) for the shared settings:
   * `@stufftr/ui`'s `isSharedSetting`, which `/browser`'s `registerNostrKeeper` passes (Q31 on
   * #713). Without it every write is refused
   */
  allowed?: (key: string) => boolean;
  /** Now, in seconds (tests) */
  now?: () => number;
}

/**
 * A keeper on Nostr: the settings all the user's apps share, in evolustr's settings event (kind
 * 30078, `d` `evolustr:settings:v1`, NIP-44 encrypted to the user). A key is a setting: the
 * standard ones (`theme`, `language`, `fontScale`, `density`, …) as they are, any other as
 * `x-stufftr-<key>` (`settingsKey`). Writing reads the event, sets the keys over the other apps'
 * (newest wins per key) and publishes it signed: only on the user's explicit action (`explicit`).
 * Only keys a component registered are written (`allowed`, `@stufftr/ui`'s allowlist: today
 * `theme` and `x-stufftr-theme`); any other key fails as a result with nothing published, and so
 * does every write without `allowed`. Any app they let decrypt reads it: never keep anything
 * private there
 */
export function nostrKeeper(options: NostrKeeperOptions): ValueKeeper {
  const { signer, now = () => Math.floor(Date.now() / 1000) } = options;
  /** The last event decrypted: read again only when a newer one came */
  let cache: { id: string; pubkey: string; doc: SettingsDoc } | undefined;

  const current = async (
    pubkey: string
  ): Promise<Result<{ doc: SettingsDoc; event?: SignedEvent }>> => {
    const event = newestSettingsEvent(
      await options.fetch(settingsEventFilter(pubkey), pubkey),
      pubkey
    );
    if (!event) return ok({ doc: emptySettingsDoc });
    if (cache?.id === event.id && cache.pubkey === pubkey) return ok({ doc: cache.doc, event });
    const doc = parseSettingsDoc(await signer.nip44.decrypt(pubkey, event.content));
    if (!doc.success) return doc;
    cache = { id: event.id, pubkey, doc: doc.data };
    return ok({ doc: doc.data, event });
  };

  const writeAll = async (values: Readonly<Record<string, unknown>>): Promise<Result<void>> => {
    const refused = Object.keys(values).find((key) => !options.allowed?.(key));
    if (refused !== undefined) {
      return fail(
        `"${refused}" isn't a registered shared setting: not written to the shared event`
      );
    }
    try {
      const pubkey = await signer.getPublicKey();
      const read = await current(pubkey);
      // Another app's settings we can't read are never overwritten
      if (!read.success) return read;
      const at = Math.max(now(), (read.data.event?.created_at ?? 0) + 1);
      const named = Object.entries(values).map(([key, value]) => [settingsKey(key), asJson(value)]);
      const next = setSettings(read.data.doc, Object.fromEntries(named), at);
      if (!next.success) return next;
      const content = await signer.nip44.encrypt(pubkey, JSON.stringify(next.data));
      const event = await signer.signEvent(settingsEvent(content, at));
      await options.publish(event);
      cache = { id: event.id, pubkey, doc: next.data };
      return ok(undefined);
    } catch (error) {
      return failed(error);
    }
  };

  return {
    read: async (key) => {
      try {
        const read = await current(await signer.getPublicKey());
        return read.success ? ok(settingValue(read.data.doc, settingsKey(key))) : read;
      } catch (error) {
        return failed(error);
      }
    },
    write: (key, value) => writeAll({ [key]: value }),
    writeAll,
    explicit: true,
    shared: true,
    reach: 'apps',
  };
}
