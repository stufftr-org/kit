/**
 * User-facing text of <str-post-relay-health>, with English defaults. Apps override any of it
 * through its `messages` property (e.g. translations).
 */

import type { RepublishKind } from '../relays/republish';

export interface RelayHealthMessages {
  /** A relay that dropped some of the user's events */
  dropped: (relay: string, count: number) => string;
  sendAgain: string;
  /** Opens the app's relay picker (`relay-health-other`) */
  otherRelay: string;
  /** Link to the page given in `relay-page` (e.g. a paid relay's) */
  findRelay: string;
  /** Hides the notice until something else goes missing */
  dismiss: string;
  /** Leaves the relay out of later checks */
  mute: string;
  checkNow: string;
  checking: string;
  /** Above the user's relays, with `show-status` */
  yourRelays: string;
  /** What the last check found on a relay; undefined: it wasn't checked on this page */
  relayFound: (found: 'all' | 'some' | 'noAnswer' | undefined) => string;
  /** When relays were last checked (undefined: never) */
  lastChecked: (date: Date | undefined) => string;
  sending: string;
  /** Items that go only when ticked (profile, follow list, relay list) */
  optionalHeading: string;
  kinds: Record<RepublishKind, string>;
  confirm: string;
  /** How sending went */
  sent: (sent: number, failed: number) => string;
  /** Left out because a newer version is on the relays */
  skippedNewer: (count: number) => string;
}

export const DEFAULT_RELAY_HEALTH_MESSAGES: RelayHealthMessages = {
  dropped: (relay, count) => `${relay} no longer has ${count} of your events.`,
  sendAgain: 'Send them again',
  otherRelay: 'Use another relay',
  findRelay: 'Find a relay',
  dismiss: 'Dismiss',
  mute: 'Stop checking this relay',
  checkNow: 'Check now',
  checking: 'Checking your relays…',
  yourRelays: 'Your posts are kept on (Nostr)',
  relayFound: (found) => {
    if (found === 'all') return 'has all the posts checked';
    if (found === 'some') return 'some posts are missing';
    return found === 'noAnswer' ? 'did not answer' : '';
  },
  lastChecked: (date) =>
    date ? `Relays last checked ${date.toLocaleString()}` : 'Relays not checked yet',
  sending: 'Sending…',
  optionalHeading: 'Also send these older copies? Only if you know they are your latest.',
  kinds: {
    profile: 'Profile',
    follows: 'Follow list',
    relays: 'Relay list',
    other: 'Event',
  },
  confirm: 'Send',
  sent: (sent, failed) => (failed ? `Sent ${sent}, ${failed} failed.` : `Sent ${sent} again.`),
  skippedNewer: (count) => `${count} left out: a newer version is on your relays.`,
};
