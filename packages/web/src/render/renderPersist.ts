/**
 * @stufftr/web/render - Keeping a page's state (#713): `keepState` of `@stufftr/local` through the
 * user's choices, asked with `<str-keep-prompt>` (added to the page when there is none). `community`
 * is the group space the host names (`/host/space`); each space the page opens with its keys keeps
 * values (`ensureCommunityKeepers`).
 */

import { choiceKeeping, isCommunityTarget, type KeepStateOptions, keepState } from '@stufftr/local';
import { ensureCommunityKeepers } from '@stufftr/local/browser';
import { ensureKeepPrompt } from '@stufftr/local/web/keep';
import type { RenderRuntime } from '@stufftr/render/runtime';
import type { RenderMessages } from './renderMessages';

/** Keeps the state at `persist`'s pointers for `page`; the stop, or none when nothing is kept */
export function keepRenderState(
  runtime: RenderRuntime,
  persist: Readonly<Record<string, string>> | undefined,
  page: { key: string; name?: string } | undefined,
  m: Pick<RenderMessages, 'keptValue'>,
  onUnsaved?: KeepStateOptions['onUnsaved']
): (() => void) | undefined {
  if (!page || !persist || Object.keys(persist).length === 0) return undefined;
  // `community` goes to the group space the host names, when the page opened it
  ensureCommunityKeepers();
  return keepState(runtime, {
    persist,
    page: page.key,
    keeping: choiceKeeping(page.name ?? page.key, ensureKeepPrompt),
    label: (pointer) => m.keptValue(page.name ?? page.key, pointer),
    ...(onUnsaved ? { onUnsaved } : {}),
  });
}

/**
 * The kept pointers whose values never go to relays a page names, allowed ones neither: those
 * shared with a group, which are its members' too. The reader's own kept choices (topics picked)
 * may go to a relay the reader or the site allowed (Jan's decision on #705)
 */
export const groupKept = (persist: Readonly<Record<string, string>> | undefined): string[] =>
  Object.entries(persist ?? {}).flatMap(([pointer, target]) =>
    isCommunityTarget(target) ? [pointer] : []
  );
