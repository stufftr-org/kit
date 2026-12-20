/**
 * @stufftr/web/render - Keeping a page's state (#713, Q28): `@stufftr/render`'s `keepState` with
 * `@stufftr/ui`'s keepers, through the user's choices (`readKeptValue`, `writeKeptValue`): the
 * first time a value would leave this device, `<str-keep-prompt>` asks them (added to the page
 * when there is none). `space:community` is the group space the host names (`/host/space`): each
 * space the page opens with its keys keeps values (`@stufftr/local/browser`'s
 * `ensureCommunityKeepers`); without one, it falls back to the private space or this device.
 */

import { ensureCommunityKeepers } from '@stufftr/local/browser';
import { keepState, type PersistKeeping } from '@stufftr/render/persist';
import type { RenderRuntime } from '@stufftr/render/runtime';
import { LOCAL_KEEPER, readKeptValue, writeKeptValue } from '@stufftr/ui';
import { ensureKeepPrompt } from '@stufftr/ui/web/keep-prompt';
import type { RenderMessages } from './renderMessages';

/** Keeping through the user's choices, asked with `<str-keep-prompt>` */
const uiKeeping: PersistKeeping = {
  read: (target, key) => readKeptValue(target, key),
  write: (target, key, value, label) => {
    if (target !== LOCAL_KEEPER) ensureKeepPrompt();
    return writeKeptValue(target, key, value, { label });
  },
};

/** Keeps the state at `persist`'s pointers for `page`; the stop, or none when nothing is kept */
export function keepRenderState(
  runtime: RenderRuntime,
  persist: Readonly<Record<string, string>> | undefined,
  page: { key: string; name?: string } | undefined,
  m: Pick<RenderMessages, 'keptValue'>
): (() => void) | undefined {
  if (!page || !persist || Object.keys(persist).length === 0) return undefined;
  // `space:community` goes to the group space the host names, when the page opened it
  ensureCommunityKeepers();
  return keepState(runtime, {
    persist,
    page: page.key,
    keeping: uiKeeping,
    label: (pointer) => m.keptValue(page.name ?? page.key, pointer),
  });
}
