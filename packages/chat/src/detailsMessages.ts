/** Text of `<str-chat-details>`, a part of `ChatMessages` */

export interface DetailsMessages {
  /** In every ⋯ menu: its panel */
  showDetails: string;
  communityDetails: string;
  channelDetails: string;
  chatDetails: string;
  messageDetails: string;
  backInDetails: string;
  showAll: (count: number) => string;
  protocol: string;
  notifications: string;
  notificationsOn: string;
  /** In a channel: none come from it, whatever it is set to */
  mutedWithCommunity: string;
  /** Beside a picked person whose app can't use this kind of chat yet */
  notYet: string;
  /** Under them */
  notYetHint: string;
  removeFromGroup: string;
  removeFromGroupConfirm: (name: string) => string;
  /** In the input's place, in a chat that isn't a community's */
  noLongerInChat: string;
}

export const DEFAULT_DETAILS_MESSAGES: DetailsMessages = {
  showDetails: 'Details',
  communityDetails: 'Community',
  channelDetails: 'Channel',
  chatDetails: 'Chat',
  messageDetails: 'Message',
  backInDetails: 'Back',
  showAll: (count) => `Show all ${count}`,
  protocol: 'Protocol and security',
  notifications: 'Notifications',
  notificationsOn: 'On',
  mutedWithCommunity: 'Muted with the community',
  notYet: "can't be added yet",
  notYetHint:
    'Some of these people have no app for this kind of chat yet. Only the others are added.',
  removeFromGroup: 'Remove from the group',
  removeFromGroupConfirm: (name) =>
    `Remove ${name} from the group? They can't read new messages. What they already have, they keep.`,
  noLongerInChat: "You're no longer in this chat",
};
