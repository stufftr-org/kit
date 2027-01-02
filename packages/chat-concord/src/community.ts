/** Follows a community: its channels as conversations, and what is written in them */

import { type CommunityState, PERM } from '@applesauce/concord';
import type { ConcordCommunity } from '@applesauce/concord/client';
import { communityChannelPermissions, compareChannelOrder } from '@applesauce/concord/helpers';
import type { Conversation, Rumor, TransportContext } from '@stufftr/chat';
import { newestEvery } from '@stufftr/core/helpers/newestEvery';
import { isRestricted, UNSUPPORTED } from './access';
import { type ChannelReader, readChannel } from './channel';
import type { KnownChannels } from './known';
import { rightsOf } from './manage';
import { fromConcord, toConcord } from './messages';
import { type Removal, removedIn } from './moderation';
import type { KnownPictures } from './pictures';
import { isRemovedFrom, watchRemoval } from './removal';
import { type Stream, until } from './streams';

/** The user's keys may still be on their way when the first message is written */
const READY_MS = 10_000;
/** How often a community's changes are shown at most */
const SHOW_MS = 250;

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

const hasKey = ({ material }: CommunityState, channel: string): boolean =>
  material.channels.some((held) => held.id === channel);

/** One conversation per channel the user can read, in the community's own order */
export const conversationsOf = (community: ConcordCommunity, picture?: string): Conversation[] => {
  const state = community.state$.value;
  const { metadata, members, channels, material, everyone } = state;
  const readable = channels.filter(
    (c) => !c.private || (c.metadataReadable !== false && hasKey(state, c.channel_id))
  );
  /** Unknown while its rules are on their way: then it is as if there were none */
  const may = (channel: string, who: string, right: bigint): boolean => {
    const has = everyone && communityChannelPermissions(state, channel, who);
    return has === undefined || (has & right) !== 0n;
  };
  const { pubkey } = community;
  const title = metadata?.name || material.name;
  return readable.sort(compareChannelOrder).map((channel) => {
    const target = targetOf(community.communityId, channel.channel_id);
    return {
      id: idOf(target),
      transport: 'concord',
      target,
      // On the older roles nothing says who can read a private channel
      members:
        channel.private && !everyone
          ? []
          : [...members].filter((who) => may(channel.channel_id, who, PERM.VIEW_CHANNEL)).sort(),
      title: channel.name,
      relays: metadata?.relays ?? [],
      community: {
        id: community.communityId,
        ...(title ? { title } : {}),
        ...(picture ? { picture } : {}),
      },
      // `undefined` counts: the user may be back
      closed: isRemovedFrom(community, channel.channel_id, state) ? 'removed' : undefined,
      readOnly: may(channel.channel_id, pubkey, PERM.SEND_MESSAGES) ? undefined : true,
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

/** Whether, and since when, the user is in the community, by their own list */
export interface Membership {
  /** The user is joining a community just now */
  isJoining: () => boolean;
  /** ms */
  joinedAt: () => number;
  /** A moderator removed the user, who still has the keys */
  removed: (isBanned: boolean) => void;
  /** The community has new keys, without the user. `isBanned`: `undefined` when that isn't known */
  shutOut: (isBanned: true | undefined) => void;
}

export function followCommunity(
  community: ConcordCommunity,
  context: TransportContext,
  known: KnownChannels,
  pictures: KnownPictures,
  membership: Membership
): Followed {
  const { pubkey, onConversation, onHidden, onMessage } = context;
  const readers = new Map<string, ChannelReader>();
  const rights = new Map<string, { unsubscribe: () => void }>();
  const removals = new Map<string, readonly Removal[]>();

  /** Whether the relays confirmed what the community says; before, marks from the last time stay */
  let isCurrent = false;
  /** Says what moderators took away, also of what is read later */
  const hide = (conversation: string, state: CommunityState): void => {
    const { banlist } = state;
    onHidden(
      conversation,
      'banned',
      (m) => banlist.has(m.pubkey) || (!isCurrent && m.hidden === 'banned')
    );
    const removed = removals.get(conversation) ?? [];
    const isRemoved = removedIn(state, channelOf(conversation), removed);
    // Older removals are read page by page, or not anymore
    const known = new Set(removed.flatMap((r) => r.ids));
    onHidden(
      conversation,
      'moderator',
      (m) => isRemoved(m) || (m.hidden === 'moderator' && !(isCurrent && known.has(m.id)))
    );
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
    // Whether the user was removed is known a moment after the members changed
    let isDenied = false;
    const readiness$: Stream<{ ready: boolean; reason?: string }> = channel.writeReadiness$('send');
    const following = readiness$.subscribe(({ reason }) => {
      if (isDenied === (reason === 'denied')) return;
      isDenied = !isDenied;
      queueMicrotask(() => rights.has(id) && show(community.state$.value));
    });
    rights.set(id, following);
  };

  const stopReading = (id: string, reader: ChannelReader): void => {
    reader.stop();
    readers.delete(id);
    rights.get(id)?.unsubscribe();
    rights.delete(id);
  };

  let shown = '';
  /** An open panel shows what the user may do now, and what the community is like */
  const recheck = (state: CommunityState): void => {
    const { metadata, grants, banlist, roles, channelOverwrites, everyone, channels } = state;
    const now = JSON.stringify([
      rightsOf(community),
      metadata?.description,
      [...grants],
      [...banlist],
      !!everyone,
      channels.map((c) => [c.channel_id, c.private]),
      [...(channelOverwrites ?? [])].map(([id, rules]) => [
        id,
        rules.map((r) => [r.target, `${r.allow}`, `${r.deny}`]),
      ]),
      roles.map((r) => [r.role_id, r.name, r.permissions, r.deleted]),
    ]);
    if (now !== shown) context.onChange();
    shown = now;
  };

  /** Closes the channels that were deleted, or that the user can't read anymore */
  const close = (state: CommunityState, isShown: ReadonlySet<string>): void => {
    const { communityId } = community;
    const deleted = state.controlVerification?.removals;
    for (const id of known.of(communityId)) {
      const channel = state.channels.find((c) => c.channel_id === channelOf(id));
      // Only what is certain: the key is on the device from the start, the name comes later
      if (channel?.private && !isShown.has(id) && !hasKey(state, channel.channel_id))
        onConversation({ id, closed: state.banlist.has(pubkey) ? 'removed' : 'noAccess' });
      if (!deleted?.has(channelOf(id))) continue;
      known.markDeleted(communityId, id);
      onConversation({ id, closed: 'deleted' });
    }
  };

  const states: Stream<CommunityState> = community.state$;
  const show = (state: CommunityState): void => {
    const { communityId } = community;
    const conversations = conversationsOf(community, pictures.of(communityId)).filter(
      (c) => !known.isDeleted(communityId, c.id)
    );
    known.add(
      communityId,
      conversations.filter((c) => c.closed !== 'removed').map((c) => c.id)
    );
    for (const conversation of conversations) {
      onConversation(conversation);
      if (!conversation.closed) read(conversation);
      hide(conversation.id, state);
    }
    recheck(state);
    close(state, new Set(conversations.map((c) => c.id)));
    // A channel that was deleted, or that the user can't read anymore
    for (const [id, reader] of readers) {
      if (conversations.some((c) => c.id === id && !c.closed)) continue;
      stopReading(id, reader);
    }
    removal.look();
  };
  const removal = watchRemoval({
    community,
    isCertain: () => isCurrent && !membership.isJoining(),
    joinedAt: membership.joinedAt,
    removed: membership.removed,
  });
  // While a community is read, its state changes with every member; what opens or hides something shows at once
  const soon = newestEvery(SHOW_MS, show);
  let urgent: string | undefined;
  const following = states.subscribe((state) => {
    const { channels, material, banlist, members } = state;
    const now = [
      members.has(pubkey),
      ...channels.map((c) => `${c.channel_id} ${c.name}`),
      ...material.channels.map((held) => held.id),
      ...banlist,
    ].join();
    if (now === urgent) return soon.update(state);
    urgent = now;
    soon.drop();
    show(state);
  });
  const current$: Stream<boolean> = community.authoritative$;
  const confirming = current$.subscribe((is) => {
    if (is === isCurrent) return;
    isCurrent = is;
    for (const id of known.of(community.communityId)) hide(id, community.state$.value);
    removal.look();
  });
  const stopPicture = pictures.follow(community, () => show(community.state$.value));
  // The community changed its keys without the user. A ban may have come only with the new keys
  const removed = community.removed$.subscribe(() =>
    membership.shutOut(community.state$.value.banlist.has(pubkey) || undefined)
  );

  return {
    send: async (target, rumor) => {
      // Right after a start its channels may still be on their way
      const isRead = (state: CommunityState): boolean => {
        if (!readers.has(idOf(target))) show(state);
        return readers.has(idOf(target));
      };
      await until(states, isRead, READY_MS);
      const channel = community.getChannel(splitTarget(target).channel);
      const reader = readers.get(idOf(target));
      if (!channel || !reader) throw new Error("This channel can't be written in");
      const { value: state } = community.state$;
      const { channel: channelId } = splitTarget(target);
      const isPrivate = state.channels.some((c) => c.channel_id === channelId && c.private);
      if (state.everyone && isPrivate && isRestricted(state, channelId))
        throw new Error(UNSUPPORTED);
      return reader.sending(async () => {
        await until(channel.writeReadiness$('send'), ({ ready }) => ready, READY_MS);
        const id = await channel.sendEvent(toConcord(rumor));
        const sent = await channel.findRumor(id);
        return sent && fromConcord(sent);
      });
    },
    stop: () => {
      following.unsubscribe();
      soon.drop();
      confirming.unsubscribe();
      stopPicture();
      removed.unsubscribe();
      removal.stop();
      for (const [id, reader] of readers) stopReading(id, reader);
    },
  };
}
