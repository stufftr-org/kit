/**
 * A community on a page (`StrChat`'s `community`, Q20 to Q22 of #539): its id, or an invite link.
 * What follows `#` in a link is a secret: it stays out of ids, settings, logs and error texts.
 */

import type { Chat } from './chat';
import { communityId, communityKey } from './communities';
import type { ChatTransport, Conversation } from './types';

/** What a link shows to everyone: the part that finds the invite, without its secret */
const publicPart = (link: string): string => (link.split('#')[0] ?? '').replace(/^.*\//, '');

/** The transport whose invite link it is */
export const inviteTransport = (chat: Chat, community: string): ChatTransport | undefined =>
  chat.transports.find((t) => t.opens?.(community));

/** The channels of a community the user is in; none once they were removed */
async function channelsOf(chat: Chat, isIt: (c: Conversation) => boolean | Promise<boolean>) {
  const found: Conversation[] = [];
  for (const { conversation } of await chat.list()) {
    if (conversation.closed !== 'removed' && (await isIt(conversation))) found.push(conversation);
  }
  return found;
}

/** The channels of the page's community that the user has: of the one with this id, or joined by this link */
export function joinedChannels(chat: Chat, community: string): Promise<Conversation[]> {
  if (!inviteTransport(chat, community))
    return channelsOf(chat, (c) => communityId(c) === community);
  const link = publicPart(community);
  return channelsOf(chat, async (c) => {
    const key = communityKey(c);
    return !!key && ((await chat.settings(key)).invites?.includes(link) ?? false);
  });
}

/**
 * Remembers which community a link leads to, so that its members see it at once, without asking the
 * link's relays again
 */
export async function rememberInvite(chat: Chat, link: string, joined: Conversation) {
  const key = communityKey(joined);
  if (!key) return;
  const { invites = [] } = await chat.settings(key);
  const own = publicPart(link);
  if (!invites.includes(own)) await chat.configure(key, { invites: [...invites, own] });
}

/** The channel with this id among a community's: a conversation's target ends with it */
export const channelOf = (
  channels: readonly Conversation[],
  channel: string
): Conversation | undefined =>
  channels.find((c) => c.target === channel || c.target.endsWith(`:${channel}`));
