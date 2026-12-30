/** Text about communities and their channels, a part of `ChatMessages` */

export interface CommunityMessages {
  leaveCommunity: string;
  leaveCommunityConfirm: (title: string) => string;
  newCommunity: string;
  community: string;
  join: string;
  joining: string;
  joinCommunity: (title: string) => string;
  openInvite: string;
  openInviteHint: string;
  /** The page was opened with an invite link, and nobody is signed in */
  inviteSignIn: string;
  noLongerIn: string;
  /** To this channel alone */
  noAccess: string;
  /** Only others write in this channel */
  readOnly: string;
  channelDeleted: string;
  deleteHere: string;
  deleteHereConfirm: string;
  deleteChannelConfirm: string;
  authorBanned: string;
  /** On a page, `StrChat`'s `community` */
  communitySignIn: string;
  communityOutside: string;
  noChannel: string;
  inviteOnPage: string;
  inviteRelaysAsk: string;
  inviteRelaysRemember: string;
  inviteUnread: string;
  closeNotice: string;
  /** What a removal says: `RemovedFrom`'s */
  removedFrom: (title: string | undefined, isBanned: boolean | undefined) => string;
}

export const DEFAULT_COMMUNITY_MESSAGES: CommunityMessages = {
  leaveCommunity: 'Leave community',
  leaveCommunityConfirm: (title) =>
    `Leave ${title}? All its channels and their messages are removed from this device.`,
  newCommunity: 'New community',
  community: 'Community',
  join: 'Join',
  joining: 'Joining…',
  joinCommunity: (title) => `Join ${title}?`,
  openInvite: 'Open an invite link',
  openInviteHint: 'You see where it leads before you join',
  inviteSignIn: 'This link invites you to a community. Sign in to see it.',
  noLongerIn: "You're no longer in this community",
  noAccess: 'You no longer have access to this channel',
  readOnly: 'Only some people can write in this channel',
  channelDeleted: 'This channel was deleted',
  deleteHere: 'Delete from this device',
  deleteHereConfirm: 'Delete the whole community with its messages from this device?',
  deleteChannelConfirm: 'Delete this channel with its messages from this device?',
  authorBanned: 'Its author was banned',
  communitySignIn: 'This page has a community. Sign in to see it.',
  communityOutside:
    'This page has a community you aren’t in, or it hasn’t loaded yet. To join, you need an invite link.',
  noChannel: 'This channel isn’t there, or you have no access to it.',
  inviteOnPage: 'This page invites you to a community.',
  inviteRelaysAsk:
    'To see which one, tick the relays to read the invite from. They can see your IP address',
  inviteRelaysRemember: 'Remember',
  inviteUnread:
    'This page invites you to a community, but the invite’s relays aren’t read on this device. You can change that in “On this device”.',
  closeNotice: 'Close',
  removedFrom: (title, isBanned) =>
    `A moderator ${isBanned ? 'banned you' : 'removed you'} from ${title || 'a community'}. It is gone from this device, with its messages. ${
      isBanned
        ? 'An invite link doesn’t let you in again, unless they lift the ban.'
        : `A new invite link can let you in again${isBanned === false ? '' : ', unless they banned you'}.`
    }`,
};
