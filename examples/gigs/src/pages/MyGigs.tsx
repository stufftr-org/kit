/**
 * The signed-in user's gigs: the ones they added (their events), and the ones they're going to
 * (their RSVPs: Going, Maybe, or both). Agendas from today on, at the venues' times, like the
 * browse page.
 */

import { useMemo, useState } from 'react';
import { GoingSelect } from '../GoingSelect';
import { type GoingId, goingFilter, isGoingId, usePubkey } from '../lib/going';
import { GIG_MANIFEST } from '../lib/manifests';
import { eventLink } from '../lib/routes';
import { store } from '../lib/store';

export function MyGigs() {
  const pubkey = usePubkey();
  const [going, setGoing] = useState<GoingId>(() => {
    const saved = store.get('gigs:going');
    return isGoingId(saved) ? saved : 'all';
  });
  // New ones only when the user or the choice change: the agendas reload on them
  const mine = useMemo(() => (pubkey ? [{ authors: [pubkey] }] : []), [pubkey]);
  const answered = useMemo(() => [goingFilter('me', going, pubkey)], [pubkey, going]);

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
      <div>
        Show{' '}
        <GoingSelect
          value={going}
          onChange={(id) => {
            setGoing(id);
            store.set('gigs:going', id);
          }}
        />
      </div>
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
