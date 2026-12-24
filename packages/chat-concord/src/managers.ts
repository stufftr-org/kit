/**
 * Creating and running communities, for Concord's own views in the chat: the chat itself knows
 * nothing of a community's rights. Without the library, so the views can ask before it loads.
 */

import type { Conversation } from '@stufftr/chat';
import type { Result } from '@stufftr/core/helpers/result';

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

/** Roles this package makes: a moderator removes messages and people and bans, an admin does all */
export type ReadyRole = 'admin' | 'moderator';

export interface CommunityRole {
  id: string;
  /** One of ours, which may not exist in the community yet */
  ready?: ReadyRole;
  /** Another one, e.g. made in another app: it can't be changed here */
  name?: string;
  has: boolean;
  /** The user may give and take it */
  canChange: boolean;
}

/** Somebody in a community, and what the user may do about them */
export interface CommunityPerson {
  isBanned: boolean;
  mayRemove: boolean;
  /** Ban them, or lift the ban */
  mayBan: boolean;
  /** Whose bans end when this person loses their roles, and can't be kept by the user */
  endingBans: string[];
  /** Empty when the user may not give this person roles */
  roles: CommunityRole[];
}

/** A role or a member that a channel lets in by name */
export interface ChannelGuest {
  kind: 'role' | 'member';
  id: string;
  /** Of a role: one of ours, or its name */
  ready?: ReadyRole;
  name?: string;
  reads: boolean;
  writes: boolean;
  /** Only for who ranks below the user */
  canChange: boolean;
}

export interface ChannelAccess {
  /** Only its guests read it, and the owner */
  isPrivate: boolean;
  /** Only its guests write in it, and the owner */
  isRestricted: boolean;
  mayChange: boolean;
  /** Everybody who could be let in, the roles first */
  guests: ChannelGuest[];
}

export interface ChannelAccessChange {
  isPrivate: boolean;
  isRestricted: boolean;
  /** Who isn't in here loses what they had */
  guests: ReadonlyArray<Pick<ChannelGuest, 'kind' | 'id' | 'reads' | 'writes'>>;
}

export interface PeopleManager {
  person: (community: string, pubkey: string) => CommunityPerson;
  banned: (community: string) => string[];
  /** Whoever has the link can join, so somebody banned can come back under another key */
  hasPublicLink: (community: string) => boolean;
  /** Makes the role first when the community has none like it, with this name */
  setRole: (
    community: string,
    pubkey: string,
    role: ReadyRole,
    has: boolean,
    name: string
  ) => Promise<Result<void>>;
  /** Takes their roles and membership. They can still read, and come back with an invite */
  kick: (community: string, pubkey: string) => Promise<Result<void>>;
  /**
   * What they write is hidden. With `newKeys` they can't read anything new: all others get new keys,
   * and the invite links so far are retired
   */
  ban: (community: string, pubkey: string, options: { newKeys: boolean }) => Promise<Result<void>>;
  /** It doesn't bring back their roles */
  unban: (community: string, pubkey: string) => Promise<Result<void>>;
}

/** Each change checks the user's rights when it runs, and returns an error if they are gone */
export interface CommunityManager extends PeopleManager {
  /** Founds a community with a first channel, which it returns */
  create: (title: string, about?: string) => Promise<Result<Conversation>>;
  rights: (community: string) => CommunityRights;
  /** Its name and description */
  about: (community: string) => { title: string; about: string };
  /** The user's own links that still work, the newest first. Other members' aren't known */
  invites: (community: string) => CommunityInvite[];
  /** `label`: also shown to who opens the link */
  invite: (community: string, label?: string) => Promise<Result<CommunityInvite>>;
  /** Who joined with it stays. Also for someone who may not invite anymore: it is their own link */
  withdraw: (invite: string) => Promise<Result<void>>;
  edit: (community: string, change: { title?: string; about?: string }) => Promise<Result<void>>;
  /** A new picture, or none. It is encrypted first */
  setPicture: (community: string, picture: Blob | undefined) => Promise<Result<void>>;
  /** Whether it is on Roles v2: private channels, and channels in which only some write, need them */
  hasNewRoles: (community: string) => boolean;
  /**
   * A channel all members can read, or a private one, at first only for the user and the owner;
   * returns the conversation's id
   */
  addChannel: (
    community: string,
    title: string,
    options?: { isPrivate?: boolean }
  ) => Promise<Result<string>>;
  /** Who may read and write in it; `undefined` on Concord's older roles */
  access: (community: string, channel: string) => ChannelAccess | undefined;
  setAccess: (
    community: string,
    channel: string,
    change: ChannelAccessChange
  ) => Promise<Result<void>>;
  /** Whether the user may remove what someone else wrote in the channel */
  mayRemove: (community: string, channel: string, author: string) => boolean;
  /** Removes someone else's message for everyone */
  remove: (
    community: string,
    channel: string,
    message: { id: string; pubkey: string }
  ) => Promise<Result<void>>;
  editChannel: (
    community: string,
    channel: string,
    change: { title?: string; about?: string }
  ) => Promise<Result<void>>;
  /** For everyone, and for good */
  deleteChannel: (community: string, channel: string) => Promise<Result<void>>;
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
