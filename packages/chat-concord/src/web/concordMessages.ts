/** User-facing text of Concord's sections in the chat's Details */

import type { ReadyRole } from '../managers';

export interface ConcordMessages {
  invites: string;
  newInvite: string;
  /** Asked for a new link, and its explanation */
  inviteName: string;
  inviteNameHint: string;
  create: string;
  /** A link without a name */
  invite: string;
  madeOn: (date: string) => string;
  copyLink: string;
  withdraw: string;
  withdrawConfirm: string;
  manage: string;
  edit: string;
  title: string;
  about: string;
  save: string;
  cancel: string;
  /** The community's */
  picture: string;
  pictureHint: string;
  choosePicture: string;
  removePicture: string;
  manageChannel: string;
  editChannel: string;
  topic: string;
  /** Who may read and write in a channel */
  access: string;
  changeAccess: string;
  whoReads: string;
  whoWrites: string;
  allRead: string;
  allWrite: string;
  someOnly: string;
  someReadHint: string;
  someWriteHint: string;
  /** In a private channel, instead of the choice who writes */
  privateWriters: string;
  someReadNow: string;
  someWriteNow: string;
  accessRoles: string;
  accessPeople: string;
  accessHint: string;
  searchPeople: string;
  /** Why a community can't have such channels */
  oldRoles: string;
  newChannel: string;
  channelName: string;
  /** Every member reads a new channel */
  channelHint: string;
  privateChannel: string;
  privateChannelHint: string;
  deleteChannel: string;
  deleteChannelConfirm: string;
  removeMessage: string;
  removeMessageConfirm: string;
  /** What a moderator does about a person */
  moderation: string;
  /** In a message's Details */
  author: string;
  rolesOf: string;
  /** The ready-made roles; the name is also what others see */
  roles: Record<ReadyRole, { name: string; hint: string }>;
  /** What becomes of what somebody decided, when they lose their roles: it depends on the community */
  decisionsStay: string;
  decisionsEnd: string;
  takeRole: string;
  takeRoleConfirm: string;
  /** Asked before the roles of who made these bans are taken */
  bansEnd: (names: string) => string;
  /** A role this package didn't make */
  otherRole: string;
  removePerson: string;
  removePersonConfirm: string;
  /** Added to it on Concord's older roles */
  mayStillWrite: string;
  ban: string;
  banAuthor: string;
  banConfirm: string;
  newKeys: string;
  newKeysHint: string;
  isBanned: string;
  unban: string;
  bans: string;
  working: string;
  /** The community isn't open on this page */
  notHere: string;
  failed: (reason: string) => string;
}

export const DEFAULT_CONCORD_MESSAGES: ConcordMessages = {
  invites: 'Invite links',
  newInvite: 'New invite link',
  inviteName: 'Name (optional)',
  inviteNameHint: 'Who opens the link sees it too. Everyone who has the link can join.',
  create: 'Create',
  invite: 'Invite link',
  madeOn: (date) => `Made on ${date}`,
  copyLink: 'Copy link',
  withdraw: 'Withdraw',
  withdrawConfirm: 'Withdraw this link? Nobody can join with it anymore. Who already joined stays.',
  manage: 'Manage community',
  edit: 'Edit community',
  title: 'Name',
  about: 'Description',
  save: 'Save',
  cancel: 'Cancel',
  picture: 'Picture',
  pictureHint:
    'Encrypted, then uploaded to your media servers. Everyone with an invite link can see it.',
  choosePicture: 'Choose a picture',
  removePicture: 'Remove picture',
  manageChannel: 'Manage channel',
  editChannel: 'Edit channel',
  topic: 'Topic',
  access: 'Who can read and write',
  changeAccess: 'Change',
  whoReads: 'Who can read',
  whoWrites: 'Who can write',
  allRead: 'All members can read',
  allWrite: 'Everyone who can read can write',
  someOnly: 'Only some',
  someReadHint:
    'The others see that there is a private channel, but not its name or messages. Who loses access keeps what they already read.',
  someWriteHint: 'The others can read and react, e.g. in a channel for news.',
  privateWriters:
    "Everyone who can read can write. In a private channel you can't choose who writes yet.",
  someReadNow: 'Only some members can read',
  someWriteNow: 'Only some members can write',
  accessRoles: 'Roles',
  accessPeople: 'People',
  accessHint:
    'The owner can always read and write. You can only choose who ranks below you, so not yourself.',
  searchPeople: 'Search people',
  oldRoles:
    "All members can read and write. This community uses Concord's older roles, so that can't be changed here.",
  newChannel: 'New channel',
  channelName: 'Channel name',
  channelHint: 'All members can read it and write in it.',
  privateChannel: 'Private channel',
  privateChannelHint:
    "At first only you and the owner can read it. Choose the others in the channel's Details.",
  deleteChannel: 'Delete channel',
  deleteChannelConfirm: "Delete this channel for everyone? This can't be undone.",
  removeMessage: 'Remove for everyone',
  removeMessageConfirm: 'Remove this message for everyone?',
  moderation: 'Moderation',
  author: 'Author',
  rolesOf: 'Roles',
  roles: {
    admin: {
      name: 'Admin',
      hint: 'Can do everything but remove the owner: edit the community, its channels, invite links and roles.',
    },
    moderator: {
      name: 'Moderator',
      hint: 'Removes messages, and removes and bans people. They can also give roles below their own.',
    },
  },
  decisionsStay: 'When they lose this role, roles they gave and bans they made stay.',
  decisionsEnd: 'When they lose this role, bans they made stay, but roles they gave end too.',
  takeRole: 'Take role',
  takeRoleConfirm: 'Take this role?',
  bansEnd: (names) =>
    `They banned people you can't ban yourself. These bans end with their role: ${names}`,
  otherRole: 'Made in another app. It can be changed there.',
  removePerson: 'Remove from community',
  removePersonConfirm:
    'They lose their roles and are no longer listed as a member. They can still read, and come back with an invite link. To keep them out, ban them.',
  mayStillWrite: 'They can also still write.',
  ban: 'Ban',
  banAuthor: 'Ban author',
  banConfirm: 'Everything they wrote and write is hidden for everyone, and they lose their roles.',
  newKeys: 'Give the community new keys',
  newKeysHint:
    "Then they can't read anything new. Without new keys they still can. Your invite links stop working, and so do those of others once their app sees the new keys; some apps may keep theirs. You can make new links afterwards.",
  isBanned: 'Banned from this community.',
  unban: 'Lift the ban',
  bans: 'Banned people',
  working: 'Working…',
  notHere: "This community isn't open here",
  failed: (reason) => `This didn't work: ${reason}`,
};

// Module state: the chat makes the sections' elements, so nobody could hand them their messages
let messages = DEFAULT_CONCORD_MESSAGES;

export const concordMessages = (): ConcordMessages => messages;
export const setConcordMessages = (own: Partial<ConcordMessages> = {}): void => {
  messages = { ...DEFAULT_CONCORD_MESSAGES, ...own };
};
