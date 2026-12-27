/**
 * The user's own private space (#943): what only they have, read by lists and menus like a group's
 * space, e.g. their private lists (`@stufftr/list`). It is over their settings
 * (`startEvolustrSync` opens it over the synced ones), so on this device until sync runs and then
 * on all of theirs. Nobody else reads it, so nothing in it is signed and the signer is never
 * asked. One setting per event, by its address; removing it removes it. Each account has its own.
 * Posts the user hasn't published are drafts (the outbox), not this.
 */

import { sha256Hex } from '@stufftr/core/helpers/hex';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import { DELETION_KIND, type UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { knownPublicKey, onKnownPublicKeyChange, type SignedEvent } from '@stufftr/signer';
import { getEventHash } from 'nostr-tools/pure';
import { withoutDeleted } from '../deletions';
import { isEphemeral, isNewerVersion, versionKey } from '../memoryStore';
import type { SettingsStore, SettingValue } from '../settings';
import { type EventStore, selectEvents } from '../store';
import { isProtected } from './protected';
import { addSpace, type Space, spaces } from './spaces';

/** Its id among the spaces */
export const OWN_SPACE = 'own';

/** Settings with one of its events start with this, then whose it is */
const PREFIX = 'own:';

/** Whether a setting is an event of an own space */
export const isOwnEvent = (name: string): boolean => name.startsWith(PREFIX);

const NOT_SIGNED_IN = 'Sign in to keep this';

/** Settings' names are short (100 characters): the start of the key tells accounts apart */
const prefixOf = (pubkey: string): string => `${PREFIX}${pubkey.slice(0, 16)}:`;

/** Whether a setting may go to `pubkey`'s devices: any but another account's own events (#789) */
export const mayGoTo = (name: string, pubkey: string | undefined): boolean =>
  !isOwnEvent(name) || (!!pubkey && name.startsWith(prefixOf(pubkey)));

export interface OwnStore extends EventStore {
  has: (id: string) => boolean;
  /** Calls `listener` when what it holds may have changed, here or on another device */
  onChange: (listener: () => void) => () => void;
}

const isEvent = (value: unknown): value is SignedEvent => {
  const event = value as Partial<SignedEvent> | null;
  return typeof event?.id === 'string' && !!event.tags;
};

/** The signed-in user's own events in `settings`, as an event store */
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
  const heldVersion = async (event: SignedEvent) => {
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
      if (!pubkey) return fail(NOT_SIGNED_IN);
      if (isEphemeral(event.kind)) return ok({ store: OWN_SPACE });
      try {
        // What a deletion names goes; nobody needs to be told
        if (event.kind === DELETION_KIND) {
          const all = await events();
          const left = new Set(withoutDeleted(all, [event]));
          await remove(all.filter((held) => !left.has(held)).map(({ id }) => id));
          return ok({ store: OWN_SPACE });
        }
        const held = await heldVersion(event);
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
    onChange,
  };
}

/** The user's own space, when the page opened one (`openOwnSpace`) */
export const ownSpace = (): (Space & { store: OwnStore }) | undefined =>
  spaces().find((space) => space.own) as (Space & { store: OwnStore }) | undefined;

/**
 * Opens the user's own space over `settings`: lists and views read it. `name` is what
 * the user sees; returns the function that closes it
 */
export const openOwnSpace = (settings: SettingsStore, name = 'Only me'): (() => void) =>
  addSpace({ id: OWN_SPACE, name, store: ownStore(settings), own: true });

/**
 * Keeps an event of the user's own: with the `-` tag and an id, not signed. An addressable one
 * replaces the version before it, a deletion (kind 5) removes what it names
 */
export async function keepOwn(event: UnsignedNostrEvent): Promise<Result<SignedEvent>> {
  const space = ownSpace();
  if (!space) return fail("Keeping something only for you isn't set up on this page");
  const pubkey = knownPublicKey();
  if (!pubkey) return fail(NOT_SIGNED_IN);
  const { kind, content, created_at } = event;
  const tags = isProtected(event) ? event.tags : [...event.tags, ['-'] as [string]];
  const unsigned = { kind, content, created_at, tags, pubkey };
  const kept = { ...unsigned, id: getEventHash(unsigned), sig: '' } as SignedEvent;
  const done = await space.store.publish(kept);
  return done.success ? ok(kept) : done;
}
