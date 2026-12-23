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

/** Each change checks the user's rights when it runs, and returns an error if they are gone */
export interface CommunityManager {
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
  /** A channel all members can read; returns the conversation's id */
  addChannel: (community: string, title: string) => Promise<Result<string>>;
  /** Whether the user may remove what someone else wrote in the channel */
  mayRemove: (community: string, channel: string, author: string) => boolean;
  /** Removes someone else's message for everyone */
  remove: (
    community: string,
    channel: string,
    message: { id: string; pubkey: string }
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
