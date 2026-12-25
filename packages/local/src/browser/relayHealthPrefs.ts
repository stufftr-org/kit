/**
 * What <str-post-relay-health> remembers per user in this browser (localStorage): the last
 * check, dismissed notices (until something else goes missing) and relays the user stopped
 * checking. Missing storage (private mode) just means it asks again.
 */

import { isObject } from '@stufftr/core/helpers/json';
import { isString, listOf, readStoredJson, recordOf } from '@stufftr/core/helpers/storedJson';
import { moveLegacyKeys } from '@stufftr/signer';
import type { RelayReport } from '../relayHealth';

interface Prefs {
  lastCheck?: number;
  /** Relay → the missing events' ids when the user dismissed it */
  dismissed: Record<string, string>;
  /** Relays not checked anymore */
  muted: string[];
}

const key = (pubkey: string) => `stufftr:relay-health:${pubkey}`;

const asPrefs = (value: unknown): Prefs | undefined =>
  isObject(value)
    ? {
        ...(typeof value.lastCheck === 'number' ? { lastCheck: value.lastCheck } : {}),
        dismissed: recordOf(isString)(value.dismissed) ?? {},
        muted: listOf(isString)(value.muted) ?? [],
      }
    : undefined;

export function readPrefs(pubkey: string): Prefs {
  moveLegacyKeys();
  return readStoredJson(key(pubkey), asPrefs, { dismissed: {}, muted: [] });
}

export function savePrefs(pubkey: string, prefs: Prefs): void {
  try {
    localStorage.setItem(key(pubkey), JSON.stringify(prefs));
  } catch {
    // private mode: nothing remembered
  }
}

/** What a relay's notice is about: its missing events */
export const missingKey = (report: RelayReport): string =>
  report.missing
    .map((e) => e.id)
    .sort()
    .join(',');

/** Whether the user dismissed this very notice (the same events missing) */
export const isDismissed = (prefs: Prefs, report: RelayReport): boolean =>
  prefs.dismissed[report.relay] === missingKey(report);
