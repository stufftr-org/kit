/**
 * Creating and running communities, for Concord's own views in the chat: the chat itself knows
 * nothing of a community's rights.
 */

import { PERM } from '@applesauce/concord';
import type {
  ConcordClient,
  ConcordCommunity,
  ConcordInviteLink,
} from '@applesauce/concord/client';
import type { Conversation } from '@stufftr/chat';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';

/** A public app that opens invite links (CORD-05 §2) */
export const PUBLIC_INVITE_APP = 'https://vectorapp.io';

export interface CommunityRights {
  /** Make invite links */
  invite: boolean;
  /** Change its name and description */
  edit: boolean;
  /** Add, change and delete channels */
  channels: boolean;
}

/** An invite link the user made */
export interface CommunityInvite {
  id: string;
  /** Who has it can join: only to show and copy, never for an id, log or error text */
  url: string;
  createdAt: number;
  label?: string;
}

export interface CommunityManager {
  /** Founds a community with a first channel, which it returns */
  create: (title: string, about?: string) => Promise<Result<Conversation>>;
  rights: (community: string) => CommunityRights;
  /** The user's own links that still work, the newest first. Other members' aren't known */
  invites: (community: string) => CommunityInvite[];
  /** `label`: also shown to who opens the link */
  invite: (community: string, label?: string) => Promise<Result<CommunityInvite>>;
  /** Who joined with it stays */
  withdraw: (invite: string) => Promise<Result<void>>;
  edit: (community: string, change: { title?: string; about?: string }) => Promise<Result<void>>;
  /** A channel all members can read; returns the conversation's id */
  addChannel: (community: string, title: string) => Promise<Result<string>>;
  /** For everyone, and for good */
  deleteChannel: (community: string, channel: string) => Promise<Result<void>>;
}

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

const attempt = <T>(run: () => Promise<T>): Promise<Result<T>> =>
  run().then(ok, (error: unknown) => fail(asError(error)));

export function manageCommunities(options: ManagerOptions): CommunityManager {
  const { client, relays, inviteBase, firstChannel, idOf } = options;
  const adminOf = (community: string) => {
    const admin = client.getCommunity(community)?.admin;
    if (!admin) throw new Error("You aren't in this community");
    return admin;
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
    rights: (community) => {
      const admin = client.getCommunity(community)?.admin;
      return {
        invite: !!admin?.canDo(PERM.CREATE_INVITE),
        edit: !!admin?.canDo(PERM.MANAGE_METADATA),
        channels: !!admin?.canDo(PERM.MANAGE_CHANNELS),
      };
    },
    invites: (community) =>
      client.invites
        .forCommunity(community)
        .filter((i) => !i.revoked && !(i.expiresAt && i.expiresAt * 1000 <= Date.now()))
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(inviteOf),
    invite: (community, label) =>
      attempt(async () =>
        inviteOf(
          await client.invites.create(community, { base: inviteBase, ...(label ? { label } : {}) })
        )
      ),
    withdraw: (id) =>
      attempt(async () => {
        const link = client.invites.entries$.value.find((i) => i.signerPubkey === id);
        if (!link) throw new Error('This invite link is not known here');
        await client.invites.revoke(link);
      }),
    edit: (community, { title, about }) =>
      attempt(() =>
        adminOf(community).editMetadata({
          ...(title === undefined ? {} : { name: title }),
          ...(about === undefined ? {} : { description: about }),
        })
      ),
    addChannel: (community, title) =>
      attempt(async () => idOf(community, await adminOf(community).createChannel(title))),
    deleteChannel: (community, channel) => attempt(() => adminOf(community).deleteChannel(channel)),
  };
}

// Module state: by account, while its chat is open
const managers = new Map<string, CommunityManager>();

/** The communities of an account's open chat */
export const managerOf = (pubkey: string): CommunityManager | undefined => managers.get(pubkey);

/** Returns how to take it away again */
export const addManager = (pubkey: string, manager: CommunityManager): (() => void) => {
  managers.set(pubkey, manager);
  return () => {
    if (managers.get(pubkey) === manager) managers.delete(pubkey);
  };
};
