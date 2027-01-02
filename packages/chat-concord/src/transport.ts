/**
 * Concord: communities with channels, end-to-end encrypted with keys all members hold, over Nostr
 * relays (@applesauce/concord). Each channel is a conversation; its id is
 * `concord:<community>:<channel>`. Experimental (#539).
 */

import type { InviteBundle } from '@applesauce/concord';
import { ConcordClient, type ConcordCommunity } from '@applesauce/concord/client';
import { defaultNetworkPolicy, filterRelays, isCommunityLive } from '@applesauce/concord/helpers';
import type {
  ChatTransport,
  Conversation,
  TransportContext,
  TransportSession,
} from '@stufftr/chat';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import { DEFAULT_RELAYS } from '@stufftr/signer';
import {
  conversationId,
  conversationsOf,
  type Followed,
  followCommunity,
  type Membership,
  splitTarget,
} from './community';
import { concordFiles } from './files';
import { foundedHere } from './founding';
import type { ConcordHistory } from './history';
import { isInvite, joinAgain, joinError, readInvite, relaysOfInvite } from './invites';
import { knownChannels, type Removal } from './known';
import { manageCommunities, PUBLIC_INVITE_APP } from './manage';
import { addManager } from './managers';
import { CONCORD_TEXT_KIND } from './messages';
import { knownPictures, type PictureTools, pictureOptions } from './pictures';
import { rememberSignatures } from './signatures';
import { type ConcordStorage, memoryStorage, sealedStorage } from './storage';
import { type Stream, until } from './streams';

export interface ConcordOptions {
  /**
   * Where memberships are kept (`indexedDbConcordStorage`; default: in memory, for tests). Values
   * are encrypted before they get there.
   */
  storage?: (pubkey: string) => ConcordStorage;
  /**
   * Where the library keeps what it read from relays (`indexedDbConcordHistory`; default: in memory, so
   * every start reads and checks all of it again, which takes long for a large community)
   */
  history?: ConcordHistory;
  /** Relays of the user's own community list, and of communities that name none */
  relays?: readonly string[];
  /**
   * The app's address, if it opens `<address>/invite/…` itself: new invite links lead there. The part
   * after `#` must stay in the browser. Default: a public Concord app
   */
  inviteBase?: string;
  /** Shows and changes communities' pictures (`browserPictures`; default: they aren't shown) */
  pictures?: PictureTools;
}

/** A joined community names its channels once its relays answered */
const CHANNELS_MS = 15_000;
/** …and all of them soon after; a slow relay shouldn't keep the user waiting */
const COMPLETE_MS = 2_000;
const removalOf = ({ state$ }: ConcordCommunity, isBanned: boolean | undefined): Removal => {
  const { metadata, material } = state$.value;
  const title = metadata?.name || material.name;
  return { ...(title ? { title } : {}), ...(isBanned === undefined ? {} : { isBanned }) };
};
const NOT_JOINED = "You haven't joined this community";

export function concordTransport(options: ConcordOptions = {}): ChatTransport {
  const connect = async (context: TransportContext): Promise<TransportSession> => {
    const { signer, pubkey } = context;
    rememberSignatures();
    const kept = (options.storage ?? (() => memoryStorage()))(pubkey);
    const storage = sealedStorage(kept, signer, pubkey);
    const relays = options.relays ?? DEFAULT_RELAYS;
    const [known, pictures, founded] = await Promise.all([
      knownChannels(storage),
      knownPictures(storage, options.pictures),
      foundedHere(storage),
    ]);
    const client = new ConcordClient({
      signer,
      storage,
      relays: [...relays],
      autoUnlock: true,
      // The chat's inbox reads the gift wraps, so the signer isn't asked twice
      watchDirectInvites: false,
      ...(options.history ? { envelopeDatabaseFactory: options.history.database } : {}),
      ...pictureOptions(options.pictures, (event) => signer.signEvent(event)),
    });

    /** How many invites the user is joining with just now */
    let joins = 0;
    /** A community goes from the device, with its messages */
    const drop = (id: string, removed?: Removal): void => {
      for (const conversation of known.forget(id, removed)) context.onLeft(conversation);
      pictures.forget(id);
      if (removed) context.onChange();
    };
    /** A moderator removed the user, who didn't join again */
    const isGone = (id: string): boolean => known.removals().some((r) => r.community === id);
    /** By community: that a moderator removed the user, until it is off their list */
    const removals = new Map<string, Removal>();

    /** By instance: a newer copy of the membership replaces a community's engine */
    const followed = new Map<ConcordCommunity, Followed>();
    const follow = (community: ConcordCommunity): void => {
      const id = community.communityId;
      const membership: Membership = {
        isJoining: () => joins > 0,
        joinedAt: () =>
          Math.max(
            0,
            ...client
              .memberships()
              .entries.flatMap((e) => (e.community_id === id ? [e.added_at] : []))
          ),
        removed: (isBanned) => {
          // What it still says until it is off the list doesn't bring it back
          followed.get(community)?.stop();
          drop(id, removalOf(community, isBanned));
          // Fails when no relay takes it: then again at the next start
          client.leave(id).catch(() => {});
        },
        // The library takes it off the list, unless a newer membership is there
        shutOut: (isBanned) => void removals.set(id, removalOf(community, isBanned)),
      };
      followed.set(community, followCommunity(community, context, known, pictures, membership));
    };
    const communities$: Stream<ReadonlyArray<{ material: { community_id: string } }>> =
      client.communities$;
    const communities = communities$.subscribe((all) => {
      const running = new Set(
        all.flatMap((s) => client.getCommunity(s.material.community_id) ?? [])
      );
      for (const community of running) {
        if (followed.has(community)) continue;
        follow(community);
        void founded.finish(community);
      }
      for (const [community, { stop }] of followed) {
        if (running.has(community)) continue;
        stop();
        followed.delete(community);
      }
    });
    // The user left it, here or on another device, or was removed
    const memberships$: Stream<ReturnType<typeof client.memberships>> = client.memberships$;
    const memberships = memberships$.subscribe(({ entries, tombstones }) => {
      const isLeft = (id: string): boolean =>
        tombstones.some((t) => t.community_id === id) && !isCommunityLive(entries, tombstones, id);
      for (const id of known.left(isLeft)) {
        drop(id, removals.get(id));
        removals.delete(id);
      }
    });
    /** The first channel in the community's own order */
    const firstChannel = async (community: ConcordCommunity): Promise<Conversation | undefined> => {
      const states$: Stream<unknown> = community.state$;
      await until(states$, () => conversationsOf(community).length > 0, CHANNELS_MS);
      // They come one by one: which is the first is known once all did
      const complete$: Stream<boolean> = community.authoritative$;
      await until(complete$, (isComplete) => isComplete, COMPLETE_MS);
      return conversationsOf(community, pictures.of(community.communityId))[0];
    };
    const manager = manageCommunities({
      client,
      relays,
      inviteBase: options.inviteBase ?? PUBLIC_INVITE_APP,
      firstChannel,
      idOf: conversationId,
      founded,
    });
    const removeManager = addManager(pubkey, manager);
    // An open panel shows the links the user made on another device
    const invites$: Stream<unknown> = client.invites.entries$;
    const invites = invites$.subscribe(() => context.onChange());
    const end = (): void => {
      removeManager();
      communities.unsubscribe();
      memberships.unsubscribe();
      invites.unsubscribe();
      for (const { stop } of followed.values()) stop();
      followed.clear();
      client.dispose();
    };
    // Relays may be slow or away: the chats kept on the device show meanwhile
    let starting: Promise<void> | undefined;
    /** Once; after it failed (the signer didn't answer, say), the next use tries again */
    const start = (): Promise<void> => {
      starting ??= client.start().catch((error: unknown) => {
        starting = undefined;
        context.onChange();
        throw error;
      });
      return starting;
    };
    start().catch(() => {});

    const attempt = <T>(use: () => Promise<Result<T>>): Promise<Result<T>> =>
      use().catch((error: unknown) => fail(asError(error)));
    const withClient = <T>(use: () => Promise<Result<T>>): Promise<Result<T>> =>
      attempt(() => start().then(use));
    /** The community as the device knows it; one it doesn't know may be in the list on the relays */
    const followedOf = async (target: string): Promise<Followed | undefined> => {
      const { community: id } = splitTarget(target);
      const find = (): Followed | undefined => {
        const community = client.getCommunity(id);
        return community && followed.get(community);
      };
      const restored$: Stream<boolean> = client.restored$;
      await Promise.race([start(), until(restored$, (is) => is, CHANNELS_MS)]);
      return find() ?? start().then(find);
    };

    const channelsIn = (id: string): Conversation[] => {
      const community = client.getCommunity(id);
      // After a removal it may still run for a moment
      return community && !isGone(id) ? conversationsOf(community) : [];
    };

    /**
     * Joins; the community is there once its channels are known. The client goes on until every
     * member and message it has is read, and the join is announced: minutes in a large community
     */
    const enter = async (link: string, bundle: InviteBundle): Promise<ConcordCommunity> => {
      const id = bundle.community_id;
      const isKnown = !!client.getCommunity(id);
      // The bundle is read already, and reading it again would wait for the slowest relay
      const join = (): Promise<ConcordCommunity> =>
        filterRelays(bundle.relays, defaultNetworkPolicy).length > 0
          ? client.joinByBundle(bundle)
          : client.joinByLink(link);
      const joining = join();
      if (isKnown) {
        const community = await joining;
        await joinAgain(community);
        // Still running after a removal, as no relay took that the user is gone
        if (isGone(id)) {
          followed.get(community)?.stop();
          follow(community);
        }
        return community;
      }
      const isThere = until(communities$, () => channelsIn(id).length > 0, CHANNELS_MS);
      const early = await Promise.race([
        joining,
        isThere.then((is) => (is && client.getCommunity(id)) || joining),
      ]);
      // Until it is announced, the relays still say that who was removed before is out
      joins += 1;
      // Announced and saved once more if that failed: joining twice sends the same join
      joining
        .catch(join)
        .catch(() => context.onChange())
        .finally(() => {
          joins -= 1;
        });
      return early;
    };
    const join = async (link: string): Promise<Result<Conversation>> => {
      joins += 1;
      try {
        const invite = await readInvite(link, relays, { isJoining: true });
        if (!invite.success) return invite;
        const first = await firstChannel(await enter(link, invite.data));
        return first ? ok(first) : fail('Joined. Its channels will show once its relays answer.');
      } catch (error) {
        return fail(joinError(error));
      } finally {
        joins -= 1;
      }
    };

    return {
      create: ({ title = '', about }) => withClient(() => manager.create(title, about)),
      open: (target) =>
        withClient(async () => {
          if (isInvite(target)) return join(target);
          const all = channelsIn(splitTarget(target).community);
          const found = all.find((c) => c.target === target);
          return found ? ok(found) : fail(NOT_JOINED);
        }),
      // Not after the start, which waits for the slowest relay of the user's list
      preview: (link, allowed) =>
        attempt(async () => {
          const invite = await readInvite(link, relays, { relays: allowed });
          if (!invite.success) return invite;
          const { community_id, name, description } = invite.data;
          const [joined] = channelsIn(community_id);
          return ok({
            title: name,
            ...(description ? { about: description } : {}),
            // Who was removed can join again
            ...(joined && !joined.closed ? { joined: joined.id } : {}),
          });
        }),
      send: ({ target }, rumor) =>
        attempt(async () => {
          const at = await followedOf(target);
          return at ? ok(await at.send(target, rumor)) : fail(NOT_JOINED);
        }),
      leave: ({ target }) =>
        withClient(async () => {
          await client.leave(splitTarget(target).community);
          return ok(undefined);
        }),
      forget: async () => {
        end();
        await Promise.all([kept.clear(), options.history?.clear(pubkey)]);
      },
      removals: {
        list: known.removals,
        dismiss: (community) => {
          known.forget(community);
          context.onChange();
        },
      },
      files: concordFiles,
      stop: end,
    };
  };

  return {
    id: 'concord',
    level: 'basic',
    capabilities: {
      create: ['community'],
      invite: false,
      files: true,
      reactions: true,
      threads: true,
    },
    textKind: CONCORD_TEXT_KIND,
    tagsFor: () => [],
    opens: isInvite,
    inviteRelays: relaysOfInvite,
    connect,
  };
}
