/**
 * The signed-in user's gigs: the ones they added (their events), and the ones they're going to
 * (their RSVPs; the agenda's filter bar changes which, and whose). Agendas from today on, at the
 * venues' times, like the browse page.
 */

import { useEffect, useMemo, useState } from 'react';
import { BAR_MESSAGES } from '../lib/filter';
import { GIG_MANIFEST } from '../lib/manifests';
import { eventLink } from '../lib/routes';

/** The signed-in user's pubkey, following sign-in and sign-out (nostr-bridge) */
function usePubkey(): string | null {
  const [pubkey, setPubkey] = useState<string | null>(null);
  useEffect(() => window.NostrBridge?.onAuthChange((state) => setPubkey(state.pubkey)), []);
  return pubkey;
}

export function MyGigs() {
  const pubkey = usePubkey();
  // New ones only when the user changes: the agendas reload on them
  const mine = useMemo(() => (pubkey ? [{ authors: [pubkey] }] : []), [pubkey]);
  const answered = useMemo(() => (pubkey ? [{ rsvp: { authors: pubkey } }] : []), [pubkey]);

  if (!pubkey) {
    return (
      <>
        <h2>My gigs</h2>
        <p className="str-hint">Sign in to see the gigs you added and the ones you're going to.</p>
        <button
          type="button"
          className="str-button str-filled"
          onClick={() => window.NostrBridge?.login().catch(console.error)}
        >
          Sign in
        </button>
      </>
    );
  }
  return (
    <>
      <h2>My gigs</h2>
      <h3>Added by me</h3>
      <str-calendar-agenda
        manifest={GIG_MANIFEST}
        filters={mine}
        eventHref={eventLink}
        eventZones
        editable
      />
      <h3>I'm going</h3>
      <p className="str-hint">
        Answer Going or Maybe on a gig's page (in test mode, answers aren't sent to relays, so they
        don't show here).
      </p>
      <str-calendar-agenda
        manifest={GIG_MANIFEST}
        // Going, maybe or both, and whose: the agenda's own filter bar
        filters={answered}
        filterBar
        filterMessages={BAR_MESSAGES}
        eventHref={eventLink}
        eventZones
      />
    </>
  );
}
