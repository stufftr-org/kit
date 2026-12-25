/** marmot-ts' view of the relays, on stufftr's shared connections */

import type { NostrNetworkInterface } from '@internet-privacy/marmot-ts';
import { followRelays, type Inbox, sendTo } from '@stufftr/chat';
import { canonicalRelayUrl, isPublicRelayUrl } from '@stufftr/core/nostr/relays';
import { type FetchFilter, fetchEvents, type SignedEvent } from '@stufftr/signer';

type Filters = Parameters<NostrNetworkInterface['request']>[1];
type MarmotEvent = Awaited<ReturnType<NostrNetworkInterface['request']>>[number];

const list = (filters: Filters): FetchFilter[] =>
  (Array.isArray(filters) ? filters : [filters]) as FetchFilter[];

const asMarmot = (event: SignedEvent): MarmotEvent => event as unknown as MarmotEvent;

/** What an answer says for a relay that isn't contacted */
const LEFT_OUT = 'Not a public wss:// relay';

/** A relay as the app or the user's own list names it: `ws://` and local ones too */
const ownUrl = (url: string): string | undefined => canonicalRelayUrl(url, { own: true });

/**
 * The address to connect to for a relay of a group, whose creator or admins chose it (#780): a
 * public `wss://` one, or one of `own`; undefined for others, e.g. on the user's device or network
 */
export function groupRelay(relay: string, own: ReadonlySet<string>): string | undefined {
  const known = ownUrl(relay);
  if (known && own.has(known)) return known;
  return isPublicRelayUrl(relay) ? canonicalRelayUrl(relay) : undefined;
}

const canonicalSet = (relays: readonly string[]): Set<string> =>
  new Set(relays.flatMap((relay) => ownUrl(relay) ?? []));

/** Whether none of a group's relays may be contacted; `appRelays`: the ones the app itself lists */
export const isUnreachable = (
  relays: readonly string[] | undefined,
  appRelays: readonly string[]
): boolean => {
  const own = canonicalSet(appRelays);
  return !!relays?.length && !relays.some((relay) => groupRelay(relay, own));
};

/**
 * marmot-ts' view of the relays. The group data keeps all its relays (members share it); only
 * the ones `groupRelay` allows are contacted. `appRelays`: the ones the app itself lists
 */
export function marmotNetwork(
  inbox: Pick<Inbox, 'relaysOf'>,
  appRelays: readonly string[]
): NostrNetworkInterface {
  // Also the user's own inbox relays, once asked for: invitations of their other devices go there
  const own = canonicalSet(appRelays);
  const usable = (relays: readonly string[]): string[] => [
    ...new Set(relays.flatMap((relay) => groupRelay(relay, own) ?? [])),
  ];
  return {
    // Answers are under the relay's URL as given: marmot-ts looks them up by it
    publish: async (relays, event) => {
      const answers = relays.map(async (relay) => {
        const to = groupRelay(relay, own);
        if (!to) return [relay, { from: relay, ok: false, message: LEFT_OUT }] as const;
        const ok = await sendTo(event as unknown as SignedEvent, [to]);
        return [relay, { from: relay, ok }] as const;
      });
      return Object.fromEntries(await Promise.all(answers));
    },
    request: async (relays, filters) => {
      const from = usable(relays);
      // Without a relay nothing is asked: never the default relays instead
      if (from.length === 0) return [];
      return (await fetchEvents(list(filters), from, { waitForAll: true })).map(asMarmot);
    },
    subscription: (relays, filters) => ({
      subscribe: (observer) => ({
        unsubscribe: followRelays(
          usable(relays),
          () => list(filters),
          (event) => observer.next?.(asMarmot(event))
        ),
      }),
    }),
    getUserInboxRelays: async (pubkey) => {
      const relays = await inbox.relaysOf(pubkey);
      for (const relay of canonicalSet(relays)) own.add(relay);
      return [...(relays.length > 0 ? relays : appRelays)];
    },
  };
}
