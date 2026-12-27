/**
 * The menu of a manifest (`StrAppNav`): what is open as plain values of the manifest's state, which
 * a `StrChat` and a `StrDashboard` beside the menu show. No UI
 */

import type { NavPage, NavTarget } from './items';

/** The entry with the user's chats: entries of the chat list are chats */
const CHATS: NavPage = { id: 'chats', label: 'Chats', icon: '💬', entries: ['str-chat-list'] };

/** What is open, one of a chat and a manifest; `''`: not */
export interface MenuSelection {
  chat: string;
  /** Its address */
  manifest: string;
  section: string;
}

export const selectedValues = (target: NavTarget, pages: readonly NavPage[]): MenuSelection => ({
  chat: target.item ?? '',
  manifest: pages.find(({ id }) => id === target.page)?.src ?? '',
  section: target.section ?? '',
});

interface ListedManifest {
  src: string;
  label?: string;
  icon?: string;
  isFound?: boolean;
}

/** `<str-app-nav>`'s properties for the props of a `StrAppNav` */
export function menuProperties(input: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const { chat, manifest, section, manifests, chats = true, added, ...rest } = input;
  const listed = (Array.isArray(manifests) ? manifests : []) as ListedManifest[];
  // One that was found shows in the menu while it is open
  const isNew = !!manifest && !listed.some(({ src }) => src === manifest);
  const all = [...listed, ...(isNew ? [{ src: String(manifest), icon: '📄', isFound: true }] : [])];
  const page = manifest || (chat ? CHATS.id : '');
  return {
    ...rest,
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
    selected: page
      ? { page, ...(manifest ? { ...(section ? { section } : {}) } : { item: chat }) }
      : undefined,
  };
}
