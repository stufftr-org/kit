/**
 * @stufftr/web/render - Keeping a page's state (#713, Q28): `@stufftr/render`'s `keepState` with
 * `@stufftr/local`'s keepers, through the user's choices (`readKeptValue`, `writeKeptValue`): the
 * first time a value would leave this device, `<str-keep-prompt>` asks them once about all the
 * page's values (`keepPlaces`; added to the page when there is none). `community` is the group space the host names (`/host/space`): each
 * space the page opens with its keys keeps values (`@stufftr/local/browser`'s
 * `ensureCommunityKeepers`); without one, it falls back to the private space or this device.
 */

import {
  DEVICE_KEEPER,
  keepPlaces,
  readKeptValue,
  watchKeptValue,
  writeKeptValue,
} from '@stufftr/local';
import { ensureCommunityKeepers } from '@stufftr/local/browser';
import { ensureKeepPrompt } from '@stufftr/local/web/keep';
import {
  COMMUNITY_PERSIST_TARGET,
  type KeepStateOptions,
  keepState,
  type PersistKeeping,
} from '@stufftr/render/persist';
import type { RenderRuntime } from '@stufftr/render/runtime';
import type { RenderMessages } from './renderMessages';

/**
 * Keeping through the user's choices, asked with `<str-keep-prompt>`: once per page, at the first
 * change that would leave this device, about every value the page keeps (`keepPlaces`)
 */
const uiKeeping = (page: string): PersistKeeping => ({
  read: (target, key) => readKeptValue(target, key),
  agree: (values, all) => {
    if (values.some((value) => value.target !== DEVICE_KEEPER)) ensureKeepPrompt();
    return keepPlaces(values, { label: page, alongside: all });
  },
  write: (target, key, value, label, options) =>
    writeKeptValue(target, key, value, { label, ...options }),
  // Another member's change to a community value shows while the page is open
  watch: (target, key, onChange) => watchKeptValue(target, key, onChange),
});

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
    keeping: uiKeeping(page.name ?? page.key),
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
    target.split(':')[0] === COMMUNITY_PERSIST_TARGET ? [pointer] : []
  );
