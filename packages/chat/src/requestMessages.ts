/** Text about requests by people the user doesn't know, a part of `ChatMessages` */

export interface RequestMessages {
  /** The list's fold with them */
  requests: (count: number) => string;
  /** A request's line in the list, when it is an invitation */
  invitation: (name: string) => string;
  invitesYou: (name: string) => string;
  writesFirst: (name: string) => string;
  /** After either */
  requestHint: string;
  accept: string;
}

export const DEFAULT_REQUEST_MESSAGES: RequestMessages = {
  requests: (count) => `Requests (${count})`,
  invitation: (name) => `${name} invites you`,
  invitesYou: (name) => `${name} invites you to this chat.`,
  writesFirst: (name) => `${name} wants to chat with you.`,
  requestHint: 'You don’t follow them or chat with them yet. They aren’t told if you decline.',
  accept: 'Accept',
};
