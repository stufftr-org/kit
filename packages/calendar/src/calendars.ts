/**
 * @stufftr/plugin-date - Calendars (NIP-52 kind 31924)
 *
 * A calendar is a named list of calendar events (`a` tags), anyone's events. Creating and
 * editing them is @stufftr/list's (`CALENDAR_LISTS`); this module reads a
 * calendar's events, e.g. for an agenda. Events load by address, so all-day events of
 * clients that write no `D` day tags are found too. No DOM dependencies.
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { CALENDAR_KIND, currentLists, type ListRelayOptions } from '@stufftr/list';
import { getFieldTargets } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import { DEFAULT_RELAYS, type FetchFilter, fetchEvents } from '@stufftr/signer';
import { isCalendarEventAddress } from './rsvp';

/** Whether a manifest publishes calendar events (kind 31922 or 31923) */
export const publishesCalendarEvents = (manifest: NostrPostManifest): boolean =>
  manifest.fields.some((field) =>
    getFieldTargets(field).some(
      (target) => target.kind === ALL_DAY_EVENT_KIND || target.kind === TIMED_EVENT_KIND
    )
  );

/** Relay filters for events by address: one per kind and author, with their d-tags */
export const calendarEventFilters = (addresses: string[]): FetchFilter[] => {
  const groups = new Map<string, { kind: number; pubkey: string; dTags: string[] }>();
  for (const address of addresses) {
    const parts = parseAddress(address);
    if (!parts) continue;
    const { kind, pubkey, d: dTag } = parts;
    const key = `${kind}:${pubkey}`;
    const group = groups.get(key) ?? { kind, pubkey, dTags: [] };
    if (!group.dTags.includes(dTag)) group.dTags.push(dTag);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ kind, pubkey, dTags }) => ({
    kinds: [kind],
    authors: [pubkey],
    '#d': dTags,
  }));
};

/**
 * The calendar event addresses in the calendar at `address` (`31924:<pubkey>:<d-tag>` or its
 * `naddr1…`), its newest version; empty when it isn't found or was deleted
 */
export async function fetchCalendarItems(
  address: string,
  options: ListRelayOptions = {}
): Promise<string[]> {
  const parts = parseAddress(address);
  if (parts?.kind !== CALENDAR_KIND) return [];
  const { pubkey, d: dTag } = parts;
  // Tags and lists hold `kind:pubkey:d`, whichever form was given (#705 review)
  const plain = formatAddress(parts);
  const events = await fetchEvents(
    [
      { kinds: [CALENDAR_KIND], authors: [pubkey], '#d': [dTag] },
      { kinds: [5], authors: [pubkey], '#a': [plain] },
    ],
    options.relays ?? DEFAULT_RELAYS,
    { waitForAll: true, complete: true }
  );
  const calendar = currentLists(events).find((list) => list.address === plain);
  return (calendar?.items ?? [])
    .filter((item) => item.tag === 'a' && isCalendarEventAddress(item.value))
    .map((item) => item.value);
}
