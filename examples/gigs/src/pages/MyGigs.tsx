/**
 * The signed-in user's gigs: the ones they added (their events), and the ones they're going to
 * (their RSVPs: Going, Maybe, or both). Agendas from today on, at the venues' times, like the
 * browse page.
 */

import type { RsvpStatus } from '@stufftr/calendar';
import { useEffect, useMemo, useState } from 'react';
import { GIG_MANIFEST } from '../lib/manifests';
import { eventLink } from '../lib/routes';
import { store } from '../lib/store';

/** Which answers "I'm going" lists */
const GOING = {
  all: { label: 'Going and maybe', statuses: ['accepted', 'tentative'] },
  accepted: { label: 'Going', statuses: ['accepted'] },
  tentative: { label: 'Maybe', statuses: ['tentative'] },
} as const satisfies Record<string, { label: string; statuses: readonly RsvpStatus[] }>;

type GoingId = keyof typeof GOING;

const isGoingId = (id: string | null): id is GoingId => !!id && id in GOING;

/** The signed-in user's pubkey, following sign-in and sign-out (nostr-bridge) */
function usePubkey(): string | null {
  const [pubkey, setPubkey] = useState<string | null>(null);
  useEffect(() => window.NostrBridge?.onAuthChange((state) => setPubkey(state.pubkey)), []);
  return pubkey;
}

export function MyGigs() {
  const pubkey = usePubkey();
  const [going, setGoing] = useState<GoingId>(() => {
    const saved = store.get('gigs:going');
    return isGoingId(saved) ? saved : 'all';
  });
  // New ones only when the user or the choice change: the agendas reload on them
  const mine = useMemo(() => (pubkey ? [{ authors: [pubkey] }] : []), [pubkey]);
  const answered = useMemo(
    () => (pubkey ? [{ rsvp: { authors: pubkey, status: GOING[going].statuses } }] : []),
    [pubkey, going]
  );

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
      <label>
        Show{' '}
        <select
          className="str-input"
          value={going}
          onChange={(e) => {
            const id = e.target.value;
            if (!isGoingId(id)) return;
            setGoing(id);
            store.set('gigs:going', id);
          }}
        >
          {Object.entries(GOING).map(([id, { label }]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="str-hint">
        Answer Going or Maybe on a gig's page (in test mode, answers aren't sent to relays, so they
        don't show here).
      </p>
      <str-calendar-agenda
        manifest={GIG_MANIFEST}
        filters={answered}
        eventHref={eventLink}
        eventZones
      />
    </>
  );
}
