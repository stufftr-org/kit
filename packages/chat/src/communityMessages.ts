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
};
