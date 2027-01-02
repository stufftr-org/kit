/**
 * @stufftr/calendar - What an import remembers for the user
 *
 * - Their links to calendar files, their actions ("Techno": publish, add to a calendar, Maybe) and
 *   the entries they skipped: in their private space when they keep one, else on this device. A
 *   calendar's link is a secret (who has it reads the calendar): never a group's, never relays'.
 * - What the file said of each entry when it was published (`ImportCopy`): on this device only.
 */

import { isObject } from '@stufftr/core/helpers/json';
import type { Result } from '@stufftr/core/helpers/result';
import { webUrl } from '@stufftr/core/helpers/url';
import { addressParts } from '@stufftr/core/nostr/address';
import { CALENDAR_KIND } from '@stufftr/list';
import { DEVICE_KEEPER, readKept, readKeptValue, writeKept, writeKeptValue } from '@stufftr/local';
import type { ImportCopy } from './importEntries';
import { RSVP_STATUSES, type RsvpStatus } from './rsvp';

/** A link to a calendar's `.ics` file */
export interface ImportLink {
  id: string;
  name: string;
  url: string;
}

/** What is done with the entries ticked, saved under a name */
export interface ImportAction {
  id: string;
  name: string;
  /** Calendars (`31924:…`) they are added to */
  calendars: string[];
  /** The user's answer to them */
  answer?: RsvpStatus;
}

export interface ImportSettings {
  links: ImportLink[];
  actions: ImportAction[];
  /** UIDs of the entries skipped */
  skipped: string[];
}

export const IMPORT_SETTINGS_KEY = 'stufftr-calendar-import';
const PRIVATE = 'private';

const copiesKey = (pubkey: string): string => `${IMPORT_SETTINGS_KEY}-copies:${pubkey}`;

/**
 * A calendar's link as kept: `webcal:` is `https:` for calendar apps, and a calendar offered
 * without `https:` isn't taken, as its link would travel readable
 */
export const importUrl = (text: string): string | undefined => {
  const url = webUrl(text.trim().replace(/^webcals?:/i, 'https:'));
  return url && /^https:/i.test(url) ? url : undefined;
};

/** A link to keep from what the user typed; undefined when it is none */
export function importLink(name: string, text: string): Omit<ImportLink, 'id'> | undefined {
  const url = importUrl(text);
  return url ? { name: name.trim() || new URL(url).hostname, url } : undefined;
}

/** Whether an address is a calendar's */
export const isCalendarAddress = (address: string): boolean =>
  addressParts(address)?.kind === CALENDAR_KIND;

/** An id for a link or an action */
export const newImportId = (): string => Math.random().toString(36).slice(2, 10);

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isObject) : [];

/** Settings as kept (also by another version), without what isn't valid */
export function parseImportSettings(value: unknown): ImportSettings {
  const from = isObject(value) ? value : {};
  return {
    links: records(from.links).flatMap(({ id, name, url }) => {
      const valid = typeof url === 'string' ? importUrl(url) : undefined;
      return typeof id === 'string' && typeof name === 'string' && valid
        ? [{ id, name, url: valid }]
        : [];
    }),
    actions: records(from.actions).flatMap(({ id, name, calendars, answer }) => {
      if (typeof id !== 'string' || typeof name !== 'string') return [];
      const status = RSVP_STATUSES.find((known) => known === answer);
      const addresses = strings(calendars).filter(isCalendarAddress);
      return [{ id, name, calendars: addresses, ...(status ? { answer: status } : {}) }];
    }),
    skipped: strings(from.skipped),
  };
}

export async function readImportSettings(): Promise<ImportSettings> {
  const kept = await readKeptValue(PRIVATE, IMPORT_SETTINGS_KEY);
  return parseImportSettings(kept.success ? kept.data : undefined);
}

/** Changes the settings as they are now, so what another page or device added stays */
export async function changeImportSettings(
  change: (settings: ImportSettings) => ImportSettings,
  label: string
): Promise<Result<ImportSettings>> {
  // Unreadable isn't empty: writing over it would lose the links and actions kept
  const kept = await readKeptValue(PRIVATE, IMPORT_SETTINGS_KEY);
  if (!kept.success) return kept;
  const next = change(parseImportSettings(kept.data));
  const written = await writeKeptValue(PRIVATE, IMPORT_SETTINGS_KEY, next, { label });
  return written.success ? { success: true, data: next } : written;
}

/** What the file said of the entries `pubkey` published, by UID */
export async function readImportCopies(pubkey: string): Promise<Record<string, ImportCopy>> {
  const kept = await readKept(DEVICE_KEEPER, copiesKey(pubkey));
  if (!kept.success || !isObject(kept.data)) return {};
  return Object.fromEntries(
    Object.entries(kept.data).filter((entry): entry is [string, ImportCopy] => isObject(entry[1]))
  );
}

export async function saveImportCopies(
  pubkey: string,
  copies: Readonly<Record<string, ImportCopy>>
): Promise<Result<void>> {
  return writeKept(DEVICE_KEEPER, copiesKey(pubkey), {
    ...(await readImportCopies(pubkey)),
    ...copies,
  });
}
