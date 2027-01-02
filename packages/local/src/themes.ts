/**
 * @stufftr/local/themes - Themes on Nostr (#714): kind 36767, as `@stufftr/ui`'s `themeEvent`
 * writes and reads it. `/web/keep` connects reading to the theme editor's presets.
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { parseAddress } from '@stufftr/core/nostr/address';
import { encodeNaddr, naddrRelays } from '@stufftr/core/nostr/nip19';
import {
  DEFAULT_RELAYS,
  fetchEvents,
  fetchUserRelays,
  getPublicKey,
  publishEvent,
} from '@stufftr/signer';
import {
  type StrTheme,
  THEME_KIND,
  type ThemePreset,
  themeEventTags,
  themeFromTags,
} from '@stufftr/ui';

/**
 * The theme at `src` (`36767:<pubkey>:<d>` or its `naddr`), in its newest version, from its
 * author's relays, the ones an `naddr` names and `relays`; undefined when there is none
 */
export async function fetchTheme(
  src: string,
  relays: string[] = DEFAULT_RELAYS
): Promise<ThemePreset | undefined> {
  const address = parseAddress(src.trim());
  if (address?.kind !== THEME_KIND) return undefined;
  const { pubkey, d } = address;
  const hints = src.trim().startsWith('naddr1') ? naddrRelays(src.trim()) : [];
  const filter = { kinds: [THEME_KIND], authors: [pubkey], '#d': [d] };
  const from = await fetchUserRelays(pubkey, [...new Set([...hints, ...relays])]);
  const event = newestOf(await fetchEvents(filter, from, { waitForAll: true }));
  return event && themeFromTags(event.tags);
}

/**
 * Publishes a theme for others, public; `d` names it among the user's themes, and publishing
 * another with it replaces it. Resolves to its `naddr`, for a page's `presets`
 */
export async function publishTheme(
  theme: StrTheme,
  { d, title, relays }: { d: string; title: string; relays?: string[] }
): Promise<string | undefined> {
  const tags = themeEventTags(theme, d, title);
  const created_at = Math.floor(Date.now() / 1000);
  const pubkey = await getPublicKey();
  await publishEvent({ kind: THEME_KIND, pubkey, content: '', tags, created_at }, relays);
  return encodeNaddr(`${THEME_KIND}:${pubkey}:${d}`, relays);
}
