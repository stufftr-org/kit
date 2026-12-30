/**
 * Invite links: `…/invite/<naddr>#<secret>`. The part after `#` opens the invitation, which holds
 * the community's keys: it goes into no id, log or error text, and nowhere but to the client.
 */

import type { InviteBundle } from '@applesauce/concord';
import type { ConcordCommunity } from '@applesauce/concord/client';
import { JoinLeaveFactory } from '@applesauce/concord/factories';
import {
  defaultNetworkPolicy,
  filterRelays,
  getInviteBundle,
  INVITE_BUNDLE_KIND,
  isInviteBundleExpired,
  isInviteBundleRevoked,
  isValidInviteBundle,
  type ParsedInvite,
  parseInviteLink,
  validateInviteBundle,
} from '@applesauce/concord/helpers';
import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { fetchEvents } from '@stufftr/signer';

const UNREADABLE = "This invite link can't be read";
const NOT_FOUND = 'This invite was not found, or it was withdrawn';
const EXPIRED = 'This invite has expired';

const parsed = (link: string): ParsedInvite | undefined => {
  try {
    return parseInviteLink(link);
  } catch {
    return undefined; // its message may quote the link
  }
};

export const isInvite = (target: string): boolean => parsed(target) !== undefined;

/** The relays a link names, as far as they are used */
export const relaysOfInvite = (link: string): string[] =>
  filterRelays(parsed(link)?.bootstrapRelays ?? [], defaultNetworkPolicy);

/**
 * Reads what a link invites to, without joining. `isJoining`: a relay that is behind must not let
 * anybody in with an invite that was withdrawn, so the other relays get a moment too. `relays`: only
 * these are asked, e.g. those of a page's link that the reader allowed
 */
export async function readInvite(
  link: string,
  fallback: readonly string[],
  { isJoining = false, relays }: { isJoining?: boolean; relays?: readonly string[] } = {}
): Promise<Result<InviteBundle>> {
  const invite = parsed(link);
  if (!invite) return fail(UNREADABLE);
  const { linkSigner, token } = invite;
  const named = [...(relays ?? relaysOfInvite(link))];
  const events = await fetchEvents(
    { kinds: [INVITE_BUNDLE_KIND], authors: [linkSigner] },
    named.length > 0 ? named : [...fallback],
    { waitForAll: isJoining }
  );
  // The newest first: it may withdraw the invite
  const [newest] = events
    .filter((e) => e.pubkey === linkSigner && !dTagOf(e) && isValidInviteBundle(e))
    .sort((a, b) => b.created_at - a.created_at || a.id.localeCompare(b.id));
  if (!newest || isInviteBundleRevoked(newest)) return fail(NOT_FOUND);
  try {
    const bundle = validateInviteBundle(getInviteBundle(newest, token));
    if (!bundle) return fail(UNREADABLE);
    return isInviteBundleExpired(bundle, Date.now() / 1000) ? fail(EXPIRED) : ok(bundle);
  } catch {
    return fail(UNREADABLE);
  }
}

/**
 * For who was removed: the library (0.4.0) only sends the join from before again when it still knows
 * the community, and the removal counts more than that one.
 */
export async function joinAgain(community: ConcordCommunity): Promise<void> {
  const { members, material } = community.state$.value;
  if (members.has(community.pubkey) || material.owner === community.pubkey) return;
  await community.publishToPlane({ plane: 'guestbook' }, await JoinLeaveFactory.create('join'));
}

/** Why joining failed, in words that hold nothing of the link */
export const joinError = (error: unknown): string => {
  const text = error instanceof Error ? error.message : '';
  if (text.includes('expired')) return EXPIRED;
  if (text.includes('not found or revoked')) return NOT_FOUND;
  if (text.includes('dissolved')) return 'This community was closed by its owner';
  return "Couldn't join this community. Please try again.";
};
