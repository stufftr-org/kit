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
 * - `space:community`: a community's space; in the format, kept on this device until its consent
 *   and conflicts are settled (#713);
 * - `nostr`: the user's settings on Nostr that all their apps share (evolustr's settings event):
 *   readable by any app they let decrypt, so harmless preferences only; written only when they ask.
 *
 * Not the host's context (`/host`, read-only) nor a post's field values (`/post…`: a post keeps
 * them by publishing, its drafts in the outbox). The manifest proposes; the app may override
 * (`<str-dashboard>`'s `persist`), and the user decides, asked before anything leaves the device
 * (`@stufftr/ui`'s `keepConsent`). `extends` changes it per pointer (`null` takes one out).
 */

import type { Envelope } from './envelope';
import type { ManifestIssue } from './loader';

/** The targets a manifest may name */
export const PERSIST_TARGETS = ['local', 'space:private', 'space:community', 'nostr'] as const;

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
  if (!(PERSIST_TARGETS as readonly string[]).includes(target)) return 'persist-target';
  return undefined;
}

/**
 * The issues of an envelope's `persist`: a pointer that isn't one (`persist-pointer`), into
 * `/host` (`persist-host`) or a post's field values (`persist-post`), or a target this format
 * doesn't name (`persist-target`; `detail`: the target). Presentation issues: such an entry is
 * left out, and the state stays in the page
 */
export function persistIssues(envelope: Pick<Envelope, 'persist'>): ManifestIssue[] {
  return Object.entries(envelope.persist ?? {}).flatMap(([pointer, target]) => {
    const code = persistProblem(pointer, target);
    if (!code) return [];
    const path = `/persist/${pointer.replace(/~/g, '~0').replace(/\//g, '~1')}`;
    const detail = code === 'persist-target' ? target : pointer;
    return [{ severity: 'presentation' as const, code, path, detail }];
  });
}

/** The entries of `persist` that are kept: those without an issue */
export function validPersist(persist: Readonly<Record<string, string>> | undefined): Persist {
  return Object.fromEntries(
    Object.entries(persist ?? {}).filter(([pointer, target]) => !persistProblem(pointer, target))
  ) as Persist;
}
