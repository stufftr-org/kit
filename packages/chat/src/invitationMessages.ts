/** Text about inviting people to a more secure chat (#1039), a part of `ChatMessages` */

export interface InvitationMessages {
  missingTitle: string;
  /** People without keys for it that were found and that this app can use */
  missingText: (names: string) => string;
  /** People who did, but whose keys nobody can use any more */
  outdatedText: (names: string) => string;
  /** The invitation's own text, to who never used it */
  inviteText: string;
  /** And to who only has to open their app again */
  renewText: string;
  /** Added to both where the app has an address that opens a chat with the user */
  inviteLink: (link: string) => string;
  inviteLabel: string;
  /** Says how it is sent, under the text */
  inviteSendHint: (names: string) => string;
  /** They can't be written to privately */
  inviteOutsideHint: string;
  sendInvitation: string;
  invite: string;
  invited: string;
  shareInvitation: string;
  invitationSent: (names: string) => string;
  continueWith: (transport: string) => string;
  lessWarning: string;
}

export const DEFAULT_INVITATION_MESSAGES: InvitationMessages = {
  missingTitle: 'Not everyone can use the most secure chat yet',
  missingText: (names) => `No keys for it were found that work with this app: ${names}`,
  outdatedText: (names) =>
    `Their keys for it are too old, opening their app once renews them: ${names}`,
  inviteText: "Let's chat with better encryption: open a Nostr chat app that supports Marmot.",
  renewText:
    "Let's chat with better encryption: open your Nostr chat app with Marmot once, that renews your keys for it.",
  inviteLink: (link) => `Here is one that opens a chat with me: ${link}`,
  inviteLabel: 'Invitation',
  inviteSendHint: (names) => `Goes to ${names} as a private message (NIP-17).`,
  inviteOutsideHint: 'They can’t get private messages yet: send it to them another way.',
  sendInvitation: 'Send invitation',
  invite: 'Copy',
  invited: 'Invitation copied',
  shareInvitation: 'Share',
  invitationSent: (names) =>
    `Invitation sent to ${names}. Once they can use it, start this chat again.`,
  continueWith: (transport) => `Continue with ${transport}`,
  lessWarning:
    'Still end-to-end encrypted, but if a key leaks, older messages can be read, and relays see more about who writes to whom.',
};
