/**
 * Reading the pages of <str-app-nav>: their manifests, from the app or from relays. Loaded only
 * when a page has one, so a menu without manifests (the chat list) doesn't bring this code
 */

import { canonicalAddress, fetchManifestAt, onRegisteredAtChange } from '@stufftr/manifest/lookup';
import { knowOwnDraft } from '@stufftr/posts/browser';
import { type PageMenu, pageMenu } from '@stufftr/render/pageMenu';
import { onKnownPublicKeyChange } from '@stufftr/signer';
import type { NavItem } from './items';

/** The menu, as reading its pages needs it */
interface PagesReader {
  relays?: string[];
  readonly isConnected: boolean;
  /** What each page's menu was read from, by its id */
  _read: Map<string, { src?: string }>;
  _load(): Promise<void>;
}

// Module state: the menus followed now
const followed = new WeakSet<PagesReader>();

/**
 * Reads pages again that may be found only later: whose drafts are here is known once the user is
 * (#1034), and a draft may come or change by sync. Ends with the first change after the menu left
 * the page; it is followed again when it reads its pages again
 */
function followPages(menu: PagesReader): void {
  if (followed.has(menu)) return;
  followed.add(menu);
  const isOver = (): boolean => {
    if (menu.isConnected) return false;
    for (const stop of stops) stop();
    followed.delete(menu);
    return true;
  };
  const stops = [
    onKnownPublicKeyChange(() => {
      if (!isOver()) void menu._load();
    }),
    onRegisteredAtChange((address) => {
      if (isOver()) return;
      for (const [id, { src }] of menu._read) {
        if (src && canonicalAddress(src) === address) menu._read.delete(id);
      }
      void menu._load();
    }),
  ];
}

export async function readPage(
  menu: PagesReader,
  { manifest, src }: Pick<NavItem, 'manifest' | 'src'>,
  withEntries: readonly string[]
): Promise<PageMenu | undefined> {
  followPages(menu);
  // The user's own may be a draft, known on this device only (#942)
  if (!manifest && src) await knowOwnDraft(src);
  const resolve = (ref: string) => fetchManifestAt(ref, menu.relays);
  const found = manifest ?? (src ? await resolve(src) : undefined);
  return found ? pageMenu(found, { withEntries, resolve }) : undefined;
}
