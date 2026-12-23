/**
 * Concord: communities with channels, end-to-end encrypted with keys all members hold, over Nostr
 * relays (@applesauce/concord). Each channel is a conversation; its id is
 * `concord:<community>:<channel>`. Experimental, and reading only for now (#539).
 */

import {
  type ConcordChannel,
  ConcordClient,
  type ConcordCommunity,
} from '@applesauce/concord/client';
import type {
  ChatTransport,
  Conversation,
  FileProtection,
  TransportContext,
  TransportSession,
} from '@stufftr/chat';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import { DEFAULT_RELAYS } from '@stufftr/signer';
import { CONCORD_TEXT_KIND, fromConcord, READ_KINDS } from './messages';
import { type ConcordStorage, memoryStorage, sealedStorage } from './storage';

export interface ConcordOptions {
  /**
   * Where memberships are kept (`indexedDbConcordStorage`; default: in memory, for tests). Values
   * are encrypted before they get there.
   */
  storage?: (pubkey: string) => ConcordStorage;
  /** Relays of the user's own community list, and of communities that name none */
  relays?: readonly string[];
}

interface Stream<T> {
  subscribe: (next: (value: T) => void) => { unsubscribe: () => void };
}

const NOT_JOINED = "You haven't joined this community";

const noFiles: FileProtection = {
  prepare: () => Promise.reject(new Error("Files can't be sent here yet")),
  attachments: () => [],
  open: () => Promise.reject(new Error("Files can't be opened here yet")),
};

const targetOf = (community: string, channel: string): string => `${community}:${channel}`;

/** One conversation per channel the user can read */
const conversationsOf = (community: ConcordCommunity): Conversation[] => {
  const { metadata, members, channels, material } = community.state$.value;
  const readable = channels.filter(
    (c) => !c.private || material.channels.some((held) => held.id === c.channel_id)
  );
  return readable.map((channel) => {
    const target = targetOf(community.communityId, channel.channel_id);
    return {
      id: `concord:${target}`,
      transport: 'concord',
      target,
      // Who can read a private channel isn't known from the community's member list
      members: channel.private ? [] : [...members].sort(),
      title: channel.name,
      relays: metadata?.relays ?? [],
      ...(typeof channel.topic === 'string' && channel.topic ? { about: channel.topic } : {}),
    };
  });
};

/** Passes on a community's channels and what is written in them, until stopped */
function follow(community: ConcordCommunity, context: TransportContext): () => void {
  const reading = new Map<string, () => void>();

  const read = (channel: ConcordChannel, conversation: string): (() => void) => {
    const seen = new Set<string>();
    const rumors: Stream<Parameters<typeof fromConcord>[0][]> = channel.timeline$([
      { kinds: READ_KINDS },
    ]);
    const subscription = rumors.subscribe((all) => {
      for (const rumor of all) {
        if (seen.has(rumor.id)) continue;
        seen.add(rumor.id);
        context.onMessage({ ...fromConcord(rumor), conversation, state: 'sent' });
      }
    });
    return () => subscription.unsubscribe();
  };

  const state: Stream<unknown> = community.state$;
  const subscription = state.subscribe(() => {
    const conversations = conversationsOf(community);
    for (const conversation of conversations) {
      context.onConversation(conversation);
      const channel = community.getChannel(conversation.target.split(':')[1] ?? '');
      if (channel && !reading.has(conversation.id))
        reading.set(conversation.id, read(channel, conversation.id));
    }
    // A channel that was deleted, or whose key the user lost
    for (const [id, stop] of reading) {
      if (conversations.some((c) => c.id === id)) continue;
      stop();
      reading.delete(id);
    }
  });
  return () => {
    subscription.unsubscribe();
    for (const stop of reading.values()) stop();
  };
}

export function concordTransport(options: ConcordOptions = {}): ChatTransport {
  const connect = async (context: TransportContext): Promise<TransportSession> => {
    const { signer, pubkey } = context;
    const kept = (options.storage ?? (() => memoryStorage()))(pubkey);
    const client = new ConcordClient({
      signer,
      storage: sealedStorage(kept, signer, pubkey),
      relays: [...(options.relays ?? DEFAULT_RELAYS)],
      autoUnlock: true,
      // The chat's inbox reads the gift wraps, so the signer isn't asked twice
      watchDirectInvites: false,
    });

    /** By instance: a newer copy of the membership replaces a community's engine */
    const followed = new Map<ConcordCommunity, () => void>();
    const states: Stream<ReadonlyArray<{ material: { community_id: string } }>> =
      client.communities$;
    const communities = states.subscribe((all) => {
      const running = new Set(
        all.flatMap((s) => client.getCommunity(s.material.community_id) ?? [])
      );
      for (const community of running)
        if (!followed.has(community)) followed.set(community, follow(community, context));
      for (const [community, stop] of followed) {
        if (running.has(community)) continue;
        stop();
        followed.delete(community);
      }
    });
    const end = (): void => {
      communities.unsubscribe();
      for (const stop of followed.values()) stop();
      followed.clear();
      client.dispose();
    };
    // Relays may be slow or away: the chats kept on the device show meanwhile
    const started = client.start();
    started.catch(() => context.onChange());

    const withClient = <T>(use: () => Promise<Result<T>>): Promise<Result<T>> =>
      started.then(use).catch((error: unknown) => fail(asError(error)));

    return {
      create: async () => fail("Communities can't be created here yet"),
      open: (target) =>
        withClient(async () => {
          const [community = ''] = target.split(':');
          const joined = client.getCommunity(community);
          const found = joined && conversationsOf(joined).find((c) => c.target === target);
          return found ? ok(found) : fail(NOT_JOINED);
        }),
      // Waits for the chat to take the message as it was sent (#539, Q10)
      send: async () => fail("Messages can't be sent here yet"),
      leave: ({ target }) =>
        withClient(async () => {
          await client.leave(target.split(':')[0] ?? '');
          return ok(undefined);
        }),
      forget: async () => {
        end();
        await kept.clear();
      },
      files: noFiles,
      stop: end,
    };
  };

  return {
    id: 'concord',
    level: 'basic',
    capabilities: { create: [], invite: false, files: false, reactions: true },
    textKind: CONCORD_TEXT_KIND,
    tagsFor: () => [],
    connect,
  };
}
