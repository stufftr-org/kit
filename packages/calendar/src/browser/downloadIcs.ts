/**
 * @stufftr/calendar/browser - A calendar event as an `.ics` file, for calendar apps
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import { saveFile } from '@stufftr/ui';
import { fetchEventsAsIcs } from '../icsRelays';

/**
 * Loads the event at `address` and saves it as `<d-tag>.ics` with the browser's download. False
 * when no relay has the event: nothing is saved
 */
export async function downloadEventIcs(address: string, relays?: string[]): Promise<boolean> {
  const ics = await fetchEventsAsIcs([address], { relays });
  if (!ics.includes('BEGIN:VEVENT')) return false;
  const name = `${parseAddress(address)?.d || 'event'}.ics`;
  saveFile(new Blob([ics], { type: 'text/calendar' }), name);
  return true;
}
