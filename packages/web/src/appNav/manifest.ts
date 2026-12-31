/**
 * The menu of a manifest (`StrAppNav`): what is open as plain values of the manifest's state, which
 * a `StrChat` and a `StrDashboard` beside the menu show. No UI
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import type { NavPage, NavTarget } from './items';

const CHAT_LIST = 'str-chat-list';

/** The entry with the user's chats: entries of the chat list are chats */
const CHATS: NavPage = { id: 'chats', label: 'Chats', icon: '💬', entries: [CHAT_LIST] };

/** What is open, one of a chat and a manifest; `''`: not */
export interface MenuSelection {
  chat: string;
  /** Its address */
  manifest: string;
  section: string;
  /** The space it runs in, for a group's page */
  space: string;
  /** A pinned post's address or id */
  post: string;
}

export const selectedValues = (target: NavTarget, pages: readonly NavPage[]): MenuSelection => ({
  chat: target.item ?? '',
  // A group's page or its chat: one of them is open
  manifest:
    (target.src && target.item
      ? ''
      : (target.src ?? pages.find(({ id }) => id === target.page)?.src)) || '',
  section: target.section ?? '',
  space: (target.item ? '' : target.space) || '',
  post: target.post ?? '',
});

interface ListedManifest {
  src: string;
  label?: string;
  icon?: string;
  isFound?: boolean;
}

/** The entry that is open, from the same values */
function selectedOf(input: Readonly<Record<string, unknown>>): NavTarget | undefined {
  const { chat, manifest, section, space, post } = input as Partial<MenuSelection>;
  if (post) return { page: '', post };
  if (manifest)
    return { page: manifest, ...(section ? { section } : {}), ...(space ? { space } : {}) };
  return chat ? { page: CHATS.id, item: chat } : undefined;
}

/** `<str-app-nav>`'s properties for the props of a `StrAppNav` */
export function menuProperties(input: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const { chat: _chat, section: _section, manifest, space, post, ...others } = input;
  const { manifests, chats = true, create, added, ...rest } = others;
  const listed = (Array.isArray(manifests) ? manifests : []) as ListedManifest[];
  // One that was found shows in the menu while it is open. One without an address (a link brought
  // it, the app registered it) can't be added, so it doesn't; one with a space is a group's page,
  // which shows with the group
  const isListed = listed.some(({ src }) => src === manifest);
  const isNew = !isListed && !space && !!parseAddress(String(manifest));
  const all = [...listed, ...(isNew ? [{ src: String(manifest), icon: '📄', isFound: true }] : [])];
  return {
    ...rest,
    posts: post !== undefined,
    ...(Array.isArray(create)
      ? { entryProps: { [CHAT_LIST]: { create: create.join(',') || 'none' } } }
      : {}),
    added: Array.isArray(added) ? added : [],
    pages: [
      ...(chats ? [CHATS] : []),
      ...all.map(({ src, label = '', icon, isFound }) => ({
        id: src,
        src,
        label,
        ...(icon ? { icon } : {}),
        ...(isFound ? { isFound } : {}),
      })),
    ],
    selected: selectedOf(input),
  };
}
