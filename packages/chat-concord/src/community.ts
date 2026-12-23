/** Follows a community: its channels as conversations, and what is written in them */

import type { CommunityState } from '@applesauce/concord';
import type { ConcordCommunity } from '@applesauce/concord/client';
import { compareChannelOrder } from '@applesauce/concord/helpers';
import type { Conversation, Rumor, TransportContext } from '@stufftr/chat';
import { type ChannelReader, readChannel } from './channel';
import type { KnownChannels } from './known';
import { rightsOf } from './manage';
import { fromConcord, toConcord } from './messages';
import { type Removal, removedIn } from './moderation';
import type { KnownPictures } from './pictures';
import { type Stream, until } from './streams';

/** The user's keys may still be on their way when the first message is written */
const READY_MS = 10_000;

const targetOf = (community: string, channel: string): string => `${community}:${channel}`;
const idOf = (target: string): string => `concord:${target}`;
/** The id of a channel's conversation */
export const conversationId = (community: string, channel: string): string =>
  idOf(targetOf(community, channel));
const channelOf = (conversation: string): string =>
  splitTarget(conversation.slice(idOf('').length)).channel;

export const splitTarget = (target: string): { community: string; channel: string } => {
  const [community = '', channel = ''] = target.split(':');
  return { community, channel };
};

/** One conversation per channel the user can read, in the community's own order */
export const conversationsOf = (community: ConcordCommunity, picture?: string): Conversation[] => {
  const { metadata, members, channels, material, banlist } = community.state$.value;
  const readable = channels.filter(
    (c) => !c.private || material.channels.some((held) => held.id === c.channel_id)
  );
  const title = metadata?.name || material.name;
  return readable.sort(compareChannelOrder).map((channel) => {
    const target = targetOf(community.communityId, channel.channel_id);
    return {
      id: idOf(target),
      transport: 'concord',
      target,
      // Who can read a private channel isn't known from the community's member list
      members: channel.private ? [] : [...members].sort(),
      title: channel.name,
      relays: metadata?.relays ?? [],
      community: {
        id: community.communityId,
        ...(title ? { title } : {}),
        ...(picture ? { picture } : {}),
      },
      // `undefined` counts: the user may be back
      closed: banlist.has(community.pubkey) ? 'removed' : undefined,
      // Also when it was taken away
      about: (typeof channel.topic === 'string' && channel.topic) || undefined,
    };
  });
};

export interface Followed {
  /** Publishes the message; returns it as it went out */
  send: (target: string, rumor: Rumor) => Promise<Rumor | undefined>;
  stop: () => void;
}

export function followCommunity(
  community: ConcordCommunity,
  context: TransportContext,
  known: KnownChannels,
  pictures: KnownPictures
): Followed {
  const { pubkey, onConversation, onHidden, onMessage } = context;
  const readers = new Map<string, ChannelReader>();
  const removals = new Map<string, readonly Removal[]>();

  /** Marks what the device has of what moderators took away */
  const hide = (conversation: string, state: CommunityState): void => {
    const { banlist } = state;
    if (banlist.size > 0) onHidden(conversation, 'banned', (m) => banlist.has(m.pubkey));
    const removed = removals.get(conversation);
    if (!removed) return;
    const isRemoved = removedIn(state, channelOf(conversation), removed);
    onHidden(conversation, 'moderator', (m) => !banlist.has(m.pubkey) && isRemoved(m));
  };

  const read = ({ id, target }: Conversation): void => {
    const channel = community.getChannel(splitTarget(target).channel);
    if (!channel || readers.has(id)) return;
    const reader = readChannel(channel, {
      pubkey,
      onRumor: (rumor) => onMessage({ ...fromConcord(rumor), conversation: id, state: 'sent' }),
      onRemovals: (all) => {
        removals.set(id, all);
        hide(id, community.state$.value);
      },
    });
    readers.set(id, reader);
  };

  let shown = '';
  /** An open panel shows what the user may do now, and what the community is like */
  const recheck = ({ metadata, grants, banlist, roles }: CommunityState): void => {
    const now = JSON.stringify([
      rightsOf(community),
      metadata?.description,
      [...grants],
      [...banlist],
      roles.map((r) => [r.role_id, r.name, r.permissions, r.deleted]),
    ]);
    if (now !== shown) context.onChange();
    shown = now;
  };

  const states: Stream<CommunityState> = community.state$;
  const show = (state: CommunityState): void => {
    const { communityId } = community;
    const conversations = conversationsOf(community, pictures.of(communityId)).filter(
      (c) => !known.isDeleted(communityId, c.id)
    );
    known.add(
      communityId,
      conversations.map((c) => c.id)
    );
    for (const conversation of conversations) {
      onConversation(conversation);
      if (!conversation.closed) read(conversation);
      hide(conversation.id, state);
    }
    recheck(state);
    const deleted = state.controlVerification?.removals;
    for (const id of known.of(communityId)) {
      if (!deleted?.has(channelOf(id))) continue;
      known.markDeleted(communityId, id);
      onConversation({ id, closed: 'deleted' });
    }
    // A channel that was deleted, or that the user can't read anymore
    for (const [id, reader] of readers) {
      if (conversations.some((c) => c.id === id && !c.closed)) continue;
      reader.stop();
      readers.delete(id);
    }
  };
  const following = states.subscribe(show);
  const stopPicture = pictures.follow(community, () => show(community.state$.value));
  // The community changed its keys without the user
  const removed = community.removed$.subscribe(() => {
    for (const id of known.remove(community.communityId)) onConversation({ id, closed: 'removed' });
  });

  return {
    send: async (target, rumor) => {
      const channel = community.getChannel(splitTarget(target).channel);
      const reader = readers.get(idOf(target));
      if (!channel || !reader) throw new Error("This channel can't be written in");
      return reader.sending(async () => {
        await until(channel.writeReadiness$('send'), ({ ready }) => ready, READY_MS);
        const id = await channel.sendEvent(toConcord(rumor));
        const sent = await channel.findRumor(id);
        return sent && fromConcord(sent);
      });
    },
    stop: () => {
      following.unsubscribe();
      stopPicture();
      removed.unsubscribe();
      for (const reader of readers.values()) reader.stop();
    },
  };
}
