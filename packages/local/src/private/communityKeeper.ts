/**
 * A keeper in a group's space (`community`, #713): each value a page keeps there is one row
 * of the space, by key (`<page>#<pointer>`), which every member syncs and reads. Built on the
 * space's event store (`groupStore`): a value is a kind 30078 event with the `-` tag, wrapped and
 * encrypted with the group's keys like everything in the space, so nothing reaches a relay.
 *
 * - **One value per key; the newest write wins**, whoever wrote it, as Evolu merges rows. Shared
 *   state isn't a collaborative editor: two members changing a value at once keep the later one.
 * - **Signed with the group's key, not a member's**: a key derived from the space's current
 *   generation (`spaceKeySigner`), so the row is the same for every member (one per page and
 *   pointer) and the user's signer isn't asked on every change.
 * - **Removal from the group**: someone removed doesn't get the next generation's key, so they stop
 *   seeing new values; the values they had stay with them.
 *
 * No browser and no UI: `@stufftr/local/browser`'s `registerCommunityKeeper` registers it with
 * `registerKeeper` as `community:<space id>`.
 */

import { newestFirst } from '@stufftr/core/helpers/compare';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import type { SignedEvent } from '@stufftr/signer';
import { finalizeEvent } from 'nostr-tools/pure';
import type { Keeper } from '../keep';
import type { EventStore } from '../store';
import { currentSecret, generationKey, type SpaceKeyProvider } from './keys';

/** The kind of a kept value's event (app data) */
export const KEPT_VALUE_KIND = 30078;

/**
 * The `d` tag of the value kept under `key` (Q37 on #713): our prefix, with the type label
 * (`keptValueLabels`) telling it from a manifest, as `stufftr.type` does for manifests (#653)
 */
export const keptValueTag = (key: string): string => `stufftr:kept:${key}`;

/**
 * The type label of a kept value: `stufftr.type` `kept` (`TYPE_LABEL_NAMESPACE` of
 * `@stufftr/manifest/nip78`, written out here: local depends only on signer and core)
 */
export const keptValueLabels = (): string[][] => [
  ['L', 'stufftr.type'],
  ['l', 'kept', 'stufftr.type'],
];

/** An unsigned kept value's event */
export interface KeptValueTemplate {
  kind: number;
  created_at: number;
  tags: string[][];
  content: string;
}

export interface CommunityKeeperOptions {
  /** The group space's events (`groupStore`, or a `Space`'s `store`) */
  store: EventStore;
  /** Signs a value's event (`spaceKeySigner` of the space's keys) */
  sign: (template: KeptValueTemplate) => Promise<SignedEvent>;
  /** Shown to the user: the group's name ("members of <group> will see this") */
  group?: string;
  /** Now, in seconds (tests) */
  now?: () => number;
}

/** The newest event for `key` in `store` (any member's); of the same second, the lowest id */
async function newest(store: EventStore, key: string): Promise<Result<SignedEvent | undefined>> {
  const found = await store.query([{ kinds: [KEPT_VALUE_KIND], '#d': [keptValueTag(key)] }]);
  if (!found.success) return found;
  const [first] = [...found.data].sort(newestFirst);
  return ok(first);
}

const parse = (content: string): Result<unknown> => {
  try {
    return ok(JSON.parse(content) as unknown);
  } catch {
    return fail('A kept value in the space is not JSON');
  }
};

/**
 * Keeps values in a group's space, one row per key, the newest write winning (see the module).
 * Who can read it: the group's members (`reach: 'community'`, `group` its name)
 */
export function communityKeeper(options: CommunityKeeperOptions): Keeper {
  const { store, sign, now = () => Math.floor(Date.now() / 1000) } = options;
  return {
    read: async (key) => {
      try {
        const found = await newest(store, key);
        if (!found.success) return found;
        return found.data ? parse(found.data.content) : ok(undefined);
      } catch (error) {
        return fail(asError(error));
      }
    },
    write: async (key, value) => {
      try {
        const before = await newest(store, key);
        if (!before.success) return before;
        // Later than what is there, also within one second: the newest write wins
        const at = Math.max(now(), (before.data?.created_at ?? 0) + 1);
        const event = await sign({
          kind: KEPT_VALUE_KIND,
          created_at: at,
          tags: [['d', keptValueTag(key)], ...keptValueLabels(), ['-']],
          content: JSON.stringify(value ?? null),
        });
        const published = await store.publish(event);
        return published.success ? ok(undefined) : published;
      } catch (error) {
        return fail(asError(error));
      }
    },
    // Another member's write arrives as a new event in the space (#691, 7973313764)
    watch: (key, onChange) =>
      store.subscribe([{ kinds: [KEPT_VALUE_KIND], '#d': [keptValueTag(key)] }], () => onChange()),
    reach: 'community',
    ...(options.group ? { group: options.group } : {}),
  };
}

/** What the key a space's values are signed with is derived for */
const KEPT_PURPOSE = 'kept';

/**
 * Signs kept values with a key derived from the space's current generation, the same for every
 * member who has it; fails (rejects) while this member has no key for the space yet
 */
export function spaceKeySigner(
  keys: Pick<SpaceKeyProvider, 'ring'>
): (template: KeptValueTemplate) => Promise<SignedEvent> {
  return async (template) => {
    const secret = currentSecret(keys.ring());
    if (!secret.success) throw secret.error;
    const key = await generationKey(secret.data, KEPT_PURPOSE);
    return { ...finalizeEvent(template, key) } as unknown as SignedEvent;
  };
}
