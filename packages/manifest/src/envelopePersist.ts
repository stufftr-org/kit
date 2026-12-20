/**
 * @stufftr/manifest/envelopePersist - Where a reader's state is kept between visits (#713, Q28):
 * the envelope's `persist`, by JSON Pointer into the body's state, a target each:
 *
 * ```json
 * "persist": { "/theme": "space:private", "/genre": "local" }
 * ```
 *
 * - `local`: this device's storage;
 * - `space:private`: the user's private space (synced between their devices, when they sync);
 * - `space:community`: the group space the page runs in, as the host names it (`/host/space`) or
 *   the app's `persist` (`space:community:<id>`): one value per page and pointer that every member
 *   reads, the newest write winning (shared state, not a collaborative editor). Where the page
 *   runs without one, the value falls back to the user's private space while sync runs, else this
 *   device; the loader warns that it may (`persist-fallback`; Q30 on #713).
 *
 * `nostr` isn't a target (Q30): the settings all the user's apps share (evolustr's settings event)
 * are for harmless preferences, written only by components with their own explicit button ("Use
 * for all apps"), never with a page's values; an entry naming it is left out (`persist-nostr`).
 *
 * Not the host's context (`/host`, read-only) nor a post's field values (`/post…`: a post keeps
 * them by publishing, its drafts in the outbox). The manifest proposes; the app may override
 * (`<str-dashboard>`'s `persist`), and the user decides, asked before anything leaves the device
 * (`@stufftr/ui`'s `keepConsent`). `extends` changes it per pointer (`null` takes one out).
 */

import { escapePointer } from '@stufftr/core/helpers/json';
import type { Envelope } from './envelope';
import type { ManifestIssue } from './loader';

/** The targets a manifest may name */
export const PERSIST_TARGETS = ['local', 'space:private', 'space:community'] as const;

/**
 * Targets of the format that may fall back where the page runs: `space:community` without a group
 * space (the user's private space while sync runs, else this device; `@stufftr/ui`'s
 * `availableKeepTarget`), with a warning
 */
export const FALLBACK_PERSIST_TARGETS: readonly string[] = ['space:community'];

/**
 * Targets refused for a page's state, by the manifest and by the app (`mergePersist`): the shared
 * settings on Nostr, for a component's own button only (Q30 on #713)
 */
export const REFUSED_PERSIST_TARGETS: readonly string[] = ['nostr'];

export type PersistTarget = (typeof PERSIST_TARGETS)[number];

/** Where the reader's state is kept: a target by JSON Pointer */
export type Persist = Readonly<Record<string, PersistTarget>>;

/** Whether `pointer` is a JSON Pointer to a value (`/a/b`; `~` only as `~0` or `~1`) */
export const isStatePointer = (pointer: string): boolean =>
  /^(\/([^~/]|~[01])*)+$/.test(pointer) && pointer !== '/';

const first = (pointer: string): string => pointer.split('/')[1] ?? '';

/** What is wrong with keeping `pointer` in `target`, as an issue code; undefined: nothing */
export function persistProblem(pointer: string, target: string): string | undefined {
  if (!isStatePointer(pointer)) return 'persist-pointer';
  if (first(pointer) === 'host') return 'persist-host';
  if (first(pointer) === 'post') return 'persist-post';
  if (REFUSED_PERSIST_TARGETS.includes(target)) return 'persist-nostr';
  if (!(PERSIST_TARGETS as readonly string[]).includes(target)) return 'persist-target';
  return undefined;
}

/**
 * The issues of an envelope's `persist`: a pointer that isn't one (`persist-pointer`), into
 * `/host` (`persist-host`) or a post's field values (`persist-post`), the shared settings on Nostr
 * (`persist-nostr`), or a target this format doesn't name (`persist-target`; `detail`: the
 * target). Presentation issues: such an entry is left out, and the state stays in the page. A
 * warning for a target that falls back (`persist-fallback`; `detail`: the target): it is kept
 */
export function persistIssues(envelope: Pick<Envelope, 'persist'>): ManifestIssue[] {
  return Object.entries(envelope.persist ?? {}).flatMap(([pointer, target]): ManifestIssue[] => {
    const path = `/persist/${escapePointer(pointer)}`;
    const code = persistProblem(pointer, target);
    if (!code) {
      return FALLBACK_PERSIST_TARGETS.includes(target)
        ? [{ severity: 'warning', code: 'persist-fallback', path, detail: target }]
        : [];
    }
    const detail = code === 'persist-target' || code === 'persist-nostr' ? target : pointer;
    return [{ severity: 'presentation', code, path, detail }];
  });
}

/** The entries of `persist` that are kept: those without an issue */
export function validPersist(persist: Readonly<Record<string, string>> | undefined): Persist {
  return Object.fromEntries(
    Object.entries(persist ?? {}).filter(([pointer, target]) => !persistProblem(pointer, target))
  ) as Persist;
}
