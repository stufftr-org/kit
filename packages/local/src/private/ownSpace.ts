/**
 * The user's own private space (#943): a space with only them in it, over their settings
 * (`startEvolustrSync` opens it over the synced ones), so it is on this device until sync runs and
 * then on all of theirs. Their own private posts go there ("Publish to: Only me"), and copies of
 * others' posts they save, a published manifest for example, as the author signed them. One
 * setting per post, by its address, so a newer version replaces the older one, and removing it
 * removes it. Each account sees its own.
 */

import { sha256Hex } from '@stufftr/core/helpers/hex';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { knownPublicKey, onKnownPublicKeyChange, type SignedEvent } from '@stufftr/signer';
import { withoutDeleted } from '../deletions';
import { isEphemeral, isNewerVersion, versionKey } from '../memoryStore';
import type { SettingsStore, SettingValue } from '../settings';
import { type EventStore, selectEvents } from '../store';
import { addSpace, type Space, spaces } from './spaces';

/** Its id among the spaces */
export const OWN_SPACE = 'own';

/** Settings with a saved post start with this, then whose it is */
const PREFIX = 'post:';

/** Whether a setting is a saved post */
export const isSavedPost = (name: string): boolean => name.startsWith(PREFIX);

/** Settings' names are short (100 characters): the start of the key tells accounts apart */
const prefixOf = (pubkey: string): string => `${PREFIX}${pubkey.slice(0, 16)}:`;

/** Whether a setting may go to `pubkey`'s devices: any but another account's saved post (#789) */
export const mayGoTo = (name: string, pubkey: string | undefined): boolean =>
  !isSavedPost(name) || (!!pubkey && name.startsWith(prefixOf(pubkey)));

export interface OwnStore extends EventStore {
  has: (id: string) => boolean;
  /** Its version of an event: the same one, or another version of the same address */
  saved: (event: SignedEvent) => Promise<SignedEvent | undefined>;
  /** Takes events out by id: they are gone from the user's other devices too */
  remove: (ids: readonly string[]) => Promise<void>;
  /** Calls `listener` when what it holds may have changed, here or on another device */
  onChange: (listener: () => void) => () => void;
}

const isEvent = (value: unknown): value is SignedEvent => {
  const event = value as Partial<SignedEvent> | null;
  return typeof event?.id === 'string' && typeof event.sig === 'string' && !!event.tags;
};

/** The signed-in user's saved posts in `settings`, as an event store */
export function ownStore(
  settings: SettingsStore,
  user: () => string | undefined = knownPublicKey
): OwnStore {
  // Module-local state: the ids it holds, for `has`
  let known = new Set<string>();
  const entries = async (): Promise<[string, SignedEvent][]> => {
    const pubkey = user();
    const all = pubkey ? Object.entries(await settings.all()) : [];
    const mine = all.flatMap(([name, value]): [string, SignedEvent][] =>
      pubkey && name.startsWith(prefixOf(pubkey)) && isEvent(value) ? [[name, value]] : []
    );
    known = new Set(mine.map(([, event]) => event.id));
    return mine;
  };
  const events = async () => (await entries()).map(([, event]) => event);
  const saved = async (event: SignedEvent) => {
    const key = versionKey(event);
    return (await events()).find((held) => versionKey(held) === key);
  };
  const remove = async (ids: readonly string[]) => {
    for (const [name, event] of await entries()) {
      if (ids.includes(event.id)) await settings.remove(name);
    }
    for (const id of ids) known.delete(id);
  };
  const onChange = (listener: () => void) => {
    const stops = [settings.subscribe(listener), onKnownPublicKeyChange(listener)];
    return () => {
      for (const stop of stops) stop();
    };
  };

  return {
    name: OWN_SPACE,
    capabilities: { deletion: true, private: true, offline: true },
    query: async (filters, options) => {
      try {
        const found = selectEvents(await events(), filters);
        options?.onUpdate?.(found);
        return ok(found);
      } catch (error) {
        return fail(asError(error));
      }
    },
    has: (id) => known.has(id),
    subscribe: (filters, onEvent) => {
      const seen = new Set<string>();
      const check = async (isFirst: boolean) => {
        for (const event of selectEvents(await events(), filters).reverse()) {
          if (seen.has(event.id)) continue;
          seen.add(event.id);
          if (!isFirst) onEvent(event);
        }
      };
      let checking = check(true).catch(() => undefined);
      return onChange(() => {
        checking = checking.then(() => check(false)).catch(() => undefined);
      });
    },
    publish: async (event) => {
      const pubkey = user();
      if (!pubkey) return fail('Sign in to save this');
      if (isEphemeral(event.kind)) return ok({ store: OWN_SPACE });
      try {
        // Its author's deletion: what it names goes, nothing needs to be told
        if (event.kind === DELETION_KIND) {
          const all = await events();
          const left = new Set(withoutDeleted(all, [event]));
          await remove(all.filter((held) => !left.has(held)).map(({ id }) => id));
          return ok({ store: OWN_SPACE });
        }
        const held = await saved(event);
        if (held && !isNewerVersion(event, held)) return ok({ store: OWN_SPACE });
        const key = await sha256Hex(new TextEncoder().encode(versionKey(event)));
        const { id, kind, tags, content, created_at, sig, pubkey: author } = event;
        const value = { id, pubkey: author, created_at, kind, tags, content, sig };
        const kept = await settings.set(`${prefixOf(pubkey)}${key}`, value as SettingValue);
        if (!kept.success) return kept;
        known.add(event.id);
        return ok({ store: OWN_SPACE });
      } catch (error) {
        return fail(asError(error));
      }
    },
    saved,
    remove,
    onChange,
  };
}

/** The user's own space, when the page opened one (`openOwnSpace`) */
export const ownSpace = (): (Space & { store: OwnStore }) | undefined =>
  spaces().find((space) => space.own) as (Space & { store: OwnStore }) | undefined;

/**
 * Opens the user's own space over `settings`: composers offer it, views read it. `name` is what
 * the user sees; returns the function that closes it
 */
export const openOwnSpace = (settings: SettingsStore, name = 'Only me'): (() => void) =>
  addSpace({ id: OWN_SPACE, name, store: ownStore(settings), own: true });

const NOT_OPEN = "Saving posts isn't set up on this page";

/** Saves a post as it is, signed by its author, in the user's own space */
export async function savePost(event: SignedEvent): Promise<Result<void>> {
  const space = ownSpace();
  if (!space) return fail(NOT_OPEN);
  const kept = await space.store.publish(event);
  return kept.success ? ok(undefined) : kept;
}

/** The saved version of a post, if the user saved it */
export const savedPost = async (event: SignedEvent): Promise<SignedEvent | undefined> =>
  ownSpace()?.store.saved(event);

/** Takes a post out of the user's own space, on all their devices; where else it is, it stays */
export async function removeSavedPost(event: SignedEvent): Promise<Result<void>> {
  const space = ownSpace();
  if (!space) return fail(NOT_OPEN);
  try {
    const held = await space.store.saved(event);
    if (held) await space.store.remove([held.id]);
    return ok(undefined);
  } catch (error) {
    return fail(asError(error));
  }
}
