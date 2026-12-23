/** Runs communities with the library (managers.ts) */

import { PERM } from '@applesauce/concord';
import type {
  ConcordClient,
  ConcordCommunity,
  ConcordInviteLink,
} from '@applesauce/concord/client';
import type { Conversation } from '@stufftr/chat';
import type { CommunityInvite, CommunityManager, CommunityRights } from './managers';
import { outranks } from './moderation';
import { managePeople } from './people';
import { attempt, NOT_ALLOWED } from './results';
import { type Stream, until } from './streams';

/** A change waits this long for the community's relays */
const CURRENT_MS = 10_000;

/** A public app that opens invite links (CORD-05 §2) */
export const PUBLIC_INVITE_APP = 'https://vectorapp.io';

interface ManagerOptions {
  client: ConcordClient;
  relays: readonly string[];
  /** Where invite links lead; the page adds `/invite/…` */
  inviteBase: string;
  /** Once its channels are known */
  firstChannel: (community: ConcordCommunity) => Promise<Conversation | undefined>;
  idOf: (community: string, channel: string) => string;
}

const inviteOf = ({ signerPubkey, url, createdAt, label }: ConcordInviteLink): CommunityInvite => ({
  id: signerPubkey,
  url,
  createdAt,
  ...(label ? { label } : {}),
});

/** By the user's roles, once they have the key that signs changes: it comes with their first role */
export const rightsOf = ({ admin, material }: ConcordCommunity): CommunityRights => {
  const canSign = !material.control_pk || !!material.control_root;
  return {
    invite: canSign && admin.canDo(PERM.CREATE_INVITE),
    edit: canSign && admin.canDo(PERM.MANAGE_METADATA),
    channels: canSign && admin.canDo(PERM.MANAGE_CHANNELS),
  };
};

export function manageCommunities(options: ManagerOptions): CommunityManager {
  const { client, relays, inviteBase, firstChannel, idOf } = options;
  const rights = (id: string): CommunityRights => {
    const community = client.getCommunity(id);
    return community ? rightsOf(community) : { invite: false, edit: false, channels: false };
  };
  /** To change something: the community once it is up to date, or an error */
  const current = async (id: string): Promise<ConcordCommunity> => {
    const community = client.getCommunity(id);
    if (!community) throw new Error("You aren't in this community");
    // The library refuses changes until it knows the community's present state
    const current$: Stream<boolean> = community.authoritative$;
    if (!(await until(current$, (isCurrent) => isCurrent, CURRENT_MS)))
      throw new Error("The community's relays haven't answered yet. Try again in a moment");
    return community;
  };
  /** …if the user still may */
  const adminFor = async (id: string, right: keyof CommunityRights) => {
    const community = await current(id);
    if (!rightsOf(community)[right]) throw new Error(NOT_ALLOWED);
    return community.admin;
  };
  const mayRemove = (id: string, channel: string, author: string): boolean => {
    const community = client.getCommunity(id);
    if (!community || author === community.pubkey) return false;
    return outranks(community.state$.value, channel)(community.pubkey, author);
  };
  return {
    create: (title, about = '') =>
      attempt(async () => {
        const made = await client.createNewCommunity(title, about, [...relays]);
        const first = await firstChannel(made);
        if (!first)
          throw new Error('The community was created. It will show once its relays answer.');
        return first;
      }),
    rights,
    about: (id) => {
      const metadata = client.getCommunity(id)?.state$.value.metadata;
      return { title: metadata?.name ?? '', about: metadata?.description ?? '' };
    },
    invites: (community) =>
      client.invites
        .forCommunity(community)
        .filter((i) => !i.revoked && !(i.expiresAt && i.expiresAt * 1000 <= Date.now()))
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(inviteOf),
    invite: (community, label) =>
      attempt(async () => {
        await adminFor(community, 'invite');
        return inviteOf(
          await client.invites.create(community, { base: inviteBase, ...(label ? { label } : {}) })
        );
      }),
    withdraw: (id) =>
      attempt(async () => {
        const link = client.invites.entries$.value.find((i) => i.signerPubkey === id);
        if (!link) throw new Error('This invite link is not known here');
        await client.invites.revoke(link);
      }),
    edit: (community, { title, about }) =>
      attempt(async () =>
        (await adminFor(community, 'edit')).editMetadata({
          ...(title === undefined ? {} : { name: title }),
          ...(about === undefined ? {} : { description: about }),
        })
      ),
    addChannel: (community, title) =>
      attempt(async () =>
        idOf(community, await (await adminFor(community, 'channels')).createChannel(title))
      ),
    ...managePeople(
      (id) => client.getCommunity(id),
      current,
      async (id) => {
        const own = client.invites.entries$.value.filter((i) => i.communityId === id && !i.revoked);
        for (const link of own) await client.invites.revoke(link);
      }
    ),
    mayRemove,
    remove: (id, channelId, message) =>
      attempt(async () => {
        const channel = (await current(id)).getChannel(channelId);
        if (!mayRemove(id, channelId, message.pubkey)) throw new Error(NOT_ALLOWED);
        if (!channel) throw new Error('This channel is gone');
        // The device may have it from long ago, but only what relays sent since the start can be removed
        if (!(await channel.findRumor(message.id)))
          throw new Error('This message is too old to remove it here');
        await channel.deleteMessage(message.id);
      }),
    setPicture: (community, picture) =>
      attempt(async () => {
        const admin = await adminFor(community, 'edit');
        await (picture
          ? admin.setCommunityImage('icon', picture)
          : admin.removeCommunityImage('icon'));
      }),
    editChannel: (community, channel, { title, about }) =>
      attempt(async () =>
        (await adminFor(community, 'channels')).editChannel(channel, {
          ...(title === undefined ? {} : { name: title }),
          ...(about === undefined ? {} : { topic: about || null }),
        })
      ),
    deleteChannel: (community, channel) =>
      attempt(async () => (await adminFor(community, 'channels')).deleteChannel(channel)),
  };
}
