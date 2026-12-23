/** User-facing text of Concord's sections in the chat's Details */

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
  newChannel: string;
  channelName: string;
  /** Every member reads a new channel */
  channelHint: string;
  deleteChannel: string;
  deleteChannelConfirm: string;
  removeMessage: string;
  removeMessageConfirm: string;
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
  edit: 'Edit name and description',
  title: 'Name',
  about: 'Description',
  save: 'Save',
  cancel: 'Cancel',
  newChannel: 'New channel',
  channelName: 'Channel name',
  channelHint: 'All members can read it and write in it.',
  deleteChannel: 'Delete channel',
  deleteChannelConfirm: "Delete this channel for everyone? This can't be undone.",
  removeMessage: 'Remove for everyone',
  removeMessageConfirm: 'Remove this message for everyone?',
  notHere: "This community isn't open here",
  failed: (reason) => `This didn't work: ${reason}`,
};

// Module state: the chat makes the sections' elements, so nobody could hand them their messages
let messages = DEFAULT_CONCORD_MESSAGES;

export const concordMessages = (): ConcordMessages => messages;
export const setConcordMessages = (own: Partial<ConcordMessages> = {}): void => {
  messages = { ...DEFAULT_CONCORD_MESSAGES, ...own };
};
