/**
 * Whose answers the gigs shown have: the user's own, or those of the people they follow; going,
 * maybe, or both. As the agenda's `rsvp` filter.
 */

import type { AgendaFilter, RsvpStatus } from '@stufftr/calendar';
import { useEffect, useState } from 'react';

/** Which answers */
export const GOING = {
  all: { label: 'Going and maybe', statuses: ['accepted', 'tentative'] },
  accepted: { label: 'Going', statuses: ['accepted'] },
  tentative: { label: 'Maybe', statuses: ['tentative'] },
} as const satisfies Record<string, { label: string; statuses: readonly RsvpStatus[] }>;

export type GoingId = keyof typeof GOING;

export const isGoingId = (id: string | null): id is GoingId => !!id && id in GOING;

/** Whose answers */
export const WHO = { all: 'All gigs', me: 'My answers', follows: 'People I follow' } as const;

export type WhoId = keyof typeof WHO;

export const isWhoId = (id: string | null): id is WhoId => !!id && id in WHO;

/** The gigs `who` answered so; signed out it finds none */
export const goingFilter = (
  who: Exclude<WhoId, 'all'>,
  going: GoingId,
  pubkey: string | null
): AgendaFilter => ({
  rsvp: {
    authors: !pubkey ? [] : who === 'me' ? pubkey : { $list: `3:${pubkey}:` },
    status: GOING[going].statuses,
  },
});

/** The signed-in user's pubkey, following sign-in and sign-out (nostr-bridge) */
export function usePubkey(): string | null {
  const [pubkey, setPubkey] = useState<string | null>(null);
  useEffect(() => window.NostrBridge?.onAuthChange((state) => setPubkey(state.pubkey)), []);
  return pubkey;
}
