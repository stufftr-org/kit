/**
 * @stufftr/calendar/browser - A calendar event as an `.ics` file, for calendar apps
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import { fetchEventsAsIcs } from '../icsRelays';

/**
 * Loads the event at `address` and saves it as `<d-tag>.ics` with the browser's download. False
 * when no relay has the event: nothing is saved
 */
export async function downloadEventIcs(address: string, relays?: string[]): Promise<boolean> {
  const ics = await fetchEventsAsIcs([address], { relays });
  if (!ics.includes('BEGIN:VEVENT')) return false;
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${parseAddress(address)?.d || 'event'}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
