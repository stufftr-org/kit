/**
 * @stufftr/plugin-date - reading and publishing RSVPs
 *
 * Through the signer (`fetchEvents`, `signAndPublish`), so test mode (dry run) and the
 * user's relays apply. No DOM dependencies.
 */

import { asError, type Result } from '@stufftr/core/helpers/result';
import {
  DEFAULT_RELAYS,
  fetchEvents,
  getPublicKey,
  getPublishRelays,
  type SignedEvent,
  signAndPublish,
} from '@stufftr/signer';
import { type RsvpStatus, rsvpEvent, rsvpFilter, rsvpsByFilter } from './rsvp';

export interface RsvpRelayOptions {
  /** Relays to read from and publish to besides the user's own; default DEFAULT_RELAYS */
  relays?: string[];
}

/** The RSVPs to calendar events, by their addresses */
export const fetchRsvps = (
  addresses: string[],
  options: RsvpRelayOptions = {}
): Promise<SignedEvent[]> =>
  fetchEvents(rsvpFilter(addresses), options.relays ?? DEFAULT_RELAYS, { waitForAll: true });

/** The RSVPs of one person or several (`answersByAddress` gives one's answer to each event) */
export const fetchRsvpsBy = (
  pubkey: string | readonly string[],
  options: RsvpRelayOptions = {}
): Promise<SignedEvent[]> =>
  fetchEvents(rsvpsByFilter(pubkey), options.relays ?? DEFAULT_RELAYS, { waitForAll: true });

/** Signs (asking the signer for the user) and publishes the user's answer to an event */
export async function publishRsvp(
  address: string,
  status: RsvpStatus,
  options: RsvpRelayOptions & { note?: string } = {}
): Promise<Result<SignedEvent>> {
  try {
    const pubkey = await getPublicKey();
    const relays = await getPublishRelays(pubkey, options.relays ?? DEFAULT_RELAYS);
    const event = rsvpEvent(address, status, pubkey, { note: options.note });
    const { signedEvent, publishResults } = await signAndPublish(event, relays);
    if (publishResults.success === 0) {
      return { success: false, error: new Error('No relay accepted the RSVP') };
    }
    return { success: true, data: signedEvent };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}
