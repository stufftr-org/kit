/**
 * Reading the pages of <str-app-nav>: their manifests, from the app or from relays. Loaded only
 * when a page has one, so a menu without manifests (the chat list) doesn't bring this code
 */

import { fetchManifestAt } from '@stufftr/manifest/lookup';
import { knowOwnDraft } from '@stufftr/posts/browser';
import { type PageMenu, pageMenu } from '@stufftr/render/pageMenu';
import type { NavPage } from './items';

export async function readPage(
  { manifest, src }: Pick<NavPage, 'manifest' | 'src'>,
  options: { withEntries: readonly string[]; relays?: string[] }
): Promise<PageMenu | undefined> {
  // The user's own may be a draft, known on this device only (#942)
  if (!manifest && src) await knowOwnDraft(src);
  const resolve = (ref: string) => fetchManifestAt(ref, options.relays);
  const found = manifest ?? (src ? await resolve(src) : undefined);
  return found ? pageMenu(found, { withEntries: options.withEntries, resolve }) : undefined;
}
