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
};
