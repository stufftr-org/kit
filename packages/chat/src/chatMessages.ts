/** User-facing text of the chat elements, with English defaults apps override (`messages`) */

import type { MarkdownFormat } from '@stufftr/plugin-markdown';
import { DEFAULT_DETAILS_MESSAGES, type DetailsMessages } from './detailsMessages';
import type { SecurityLevel } from './types';

export interface ChatMessages extends DetailsMessages {
  signIn: string;
  signInHint: string;
  loading: string;
  /** While a new chat is being made */
  starting: string;
  failed: (reason: string) => string;
  noMessages: string;
  /** Under it, in a chat that can be read once (Marmot) */
  olderElsewhere: string;
  nothingOpen: string;
  deleted: string;
  removedByModerator: string;
  authorBanned: string;
  show: string;
  noLongerIn: string;
  channelDeleted: string;
  deleteHere: string;
  deleteHereConfirm: string;
  deleteChannelConfirm: string;
  edited: string;
  sending: string;
  sent: string;
  notSent: string;
  /** Instead of `notSent` while test mode is on */
  notSentTesting: string;
  retry: string;
  you: string;
  today: string;
  yesterday: string;
  /** `you, A and B` of a group without a title */
  members: (count: number) => string;
  // The transport and how well it protects
  transports: Record<string, string>;
  levels: Record<SecurityLevel, string>;
  levelHints: Record<SecurityLevel, string>;
  experimental: string;
  defaultTransport: string;
  automatic: string;
  // Writing
  placeholder: string;
  send: string;
  attach: string;
  /** The + menu item that shows the format bar, and the bar's name */
  formatting: string;
  hideFormatting: string;
  /** Names of the format bar's buttons, where they differ from plugin-markdown's */
  formats: Partial<Record<MarkdownFormat, string>>;
  file: string;
  /** Files left out for their size (each up to the media field's `maxSize`) */
  tooLarge: (names: readonly string[]) => string;
  removeFile: (name: string) => string;
  uploading: string;
  waiting: (count: number) => string;
  sendNow: string;
  replyingTo: (name: string) => string;
  editing: string;
  cancel: string;
  /** Under a date, rating…: what it's about */
  fieldAbout: string;
  plugins: Record<string, string>;
  // Message menu
  messageMenu: string;
  react: (emoji: string) => string;
  reply: string;
  replyInThread: string;
  thread: string;
  threadMenu: string;
  joinThread: string;
  leaveThread: string;
  backToChannel: string;
  replies: (count: number) => string;
  edit: string;
  delete: string;
  deleteForMe: string;
  deletedForMe: (count: number) => string;
  undo: string;
  pinMessage: string;
  unpinMessage: string;
  pinnedMessage: string;
  pinnedCount: (index: number, total: number) => string;
  /** Public channels: not showing a message, or a person's, to the user */
  hide: string;
  hidePerson: (name: string) => string;
  copy: string;
  select: string;
  selectMessage: string;
  selectedCount: (count: number) => string;
  copySelected: string;
  forward: string;
  forwardTo: (name: string) => string;
  /** Before forwarding to a chat that protects less */
  forwardLess: string;
  /** Some of several messages went: choosing the chat again sends the rest */
  forwardedSome: (sent: number, total: number, reason: string) => string;
  save: string;
  // A message's details
  from: string;
  sentAt: string;
  sentWith: string;
  reactions: string;
  link: string;
  copyLink: string;
  copyNpub: string;
  copied: string;
  /** The clipboard refused (e.g. an insecure page) */
  copyFailed: string;
  personDetails: string;
  openProfile: string;
  chatsWithPerson: string;
  kind: string;
  shareAgain: string;
  sharedAgain: (name: string) => string;
  load: (what: string) => string;
  loadHint: string;
  details: string;
  download: (name: string) => string;
  // Security choice
  missingTitle: string;
  missingText: (names: string) => string;
  invite: string;
  inviteText: string;
  invited: string;
  continueWith: (transport: string) => string;
  lessWarning: string;
  upgradeText: string;
  upgrade: string;
  switchDown: string;
  // Chat menu
  chatMenu: string;
  /** The "⋯" menu of a community or channel in the list */
  optionsFor: (name: string) => string;
  mute: string;
  muteFor: (duration: string) => string;
  muteForever: string;
  mutedUntil: (when: string) => string;
  unmute: string;
  pin: string;
  unpin: string;
  archive: string;
  unarchive: string;
  renameChat: string;
  chatName: string;
  chatNameHint: string;
  nickname: string;
  saveName: string;
  addPerson: string;
  add: string;
  markUnread: string;
  searchChat: string;
  nothingFound: string;
  allMedia: string;
  noMedia: string;
  disappearing: string;
  /** `5 minutes`, `1 day`… or `Off` */
  duration: (seconds: number) => string;
  disappearsAt: (when: string) => string;
  disappearChat: (duration: string) => string;
  disappearOwn: (duration: string) => string;
  disappearOff: string;
  disappearOffOwn: string;
  disappearPublic: string;
  disappearKept: string;
  history: string;
  /** A chat's private posts (`<str-chat-posts>`) */
  posts: string;
  postsAbout: string;
  /** In a one-to-one chat */
  postsAboutTwo: string;
  postsOpening: string;
  postsOpeningTwo: string;
  postsNotOpen: string;
  postsNotOpenTwo: string;
  historyShared: string;
  historyNotShared: string;
  historyShare: string;
  historyStop: string;
  historyAdmins: string;
  historyOwn: string;
  historyDevice: string;
  syncWaits: string;
  syncOpen: string;
  /** The chat list offers notifications of new messages (the app shows them) */
  notifyOffer: string;
  /** The chat list offers sync (the app has it, and it's off) */
  syncOffer: string;
  offerTurnOn: string;
  offerLater: string;
  leave: string;
  leaveConfirm: string;
  leaveCommunity: string;
  leaveCommunityConfirm: (title: string) => string;
  back: string;
  // Chat list
  chats: string;
  noChats: string;
  noChatsHint: string;
  search: string;
  newChat: string;
  newChannel: string;
  newCommunity: string;
  people: string;
  peopleHint: string;
  /** The same box, with what else it finds: `['Manifests']` */
  findHint: (others: readonly string[]) => string;
  notPeople: string;
  /** Starting a chat with nobody picked */
  noPeople: string;
  removePerson: (name: string) => string;
  /** The user themselves in New chat's people: a chat only they read */
  noteToSelf: string;
  /** Marks a suggested person the user already chats with */
  inYourChats: string;
  groupTitle: string;
  about: string;
  create: string;
  community: string;
  join: string;
  joining: string;
  joinCommunity: (title: string) => string;
  openInvite: string;
  openInviteHint: string;
  openChannel: string;
  channelHint: string;
  locked: (count: number) => string;
  unlock: string;
  // Adding a device to Marmot chats
  deviceNew: string;
  deviceAsk: string;
  deviceCompare: string;
  deviceAsks: string;
  deviceAdd: string;
  deviceRefuse: string;
  notNow: string;
  unread: (count: number) => string;
  markedUnread: string;
  draft: (text: string) => string;
  notificationTitle: (name: string, account?: string) => string;
}

export const DEFAULT_CHAT_MESSAGES: ChatMessages = {
  ...DEFAULT_DETAILS_MESSAGES,
  signIn: 'Sign in',
  signInHint: 'Sign in to read and write messages.',
  loading: 'Loading…',
  starting: 'Starting the chat… Your signer may ask you.',
  failed: (reason) => `This didn't work: ${reason}`,
  noMessages: 'No messages yet',
  olderElsewhere:
    "On a new device, older messages come from your own sync or the chat's shared history.",
  nothingOpen: 'Choose a chat',
  deleted: 'Message deleted',
  removedByModerator: 'Removed by a moderator',
  authorBanned: 'Its author was banned',
  show: 'Show',
  noLongerIn: "You're no longer in this community",
  channelDeleted: 'This channel was deleted',
  deleteHere: 'Delete from this device',
  deleteHereConfirm: 'Delete the whole community with its messages from this device?',
  deleteChannelConfirm: 'Delete this channel with its messages from this device?',
  edited: 'edited',
  sending: 'Sending',
  sent: 'Sent',
  notSent: 'Not sent',
  notSentTesting: 'Not sent, test mode is on',
  retry: 'Try again',
  you: 'You',
  today: 'Today',
  yesterday: 'Yesterday',
  members: (count) => `${count} people`,
  transports: {
    marmot: 'Marmot',
    nip17: 'NIP-17',
    nip28: 'Public channel',
    nip29: 'Relay group',
  },
  levels: { high: 'Encrypted, high security', basic: 'Encrypted', public: 'Public' },
  levelHints: {
    high: 'End-to-end encrypted. Older messages stay safe if a key leaks later.',
    basic: 'End-to-end encrypted. If a key leaks, older messages can be read too.',
    public: 'Anyone can read this chat.',
  },
  experimental: 'experimental',
  defaultTransport: 'New private chats use',
  automatic: 'The most secure one everyone can use',
  placeholder: 'Message',
  send: 'Send',
  attach: 'Attach',
  formatting: 'Formatting',
  hideFormatting: 'Hide formatting',
  formats: {},
  file: 'Photo or file',
  tooLarge: (names) => `Too large to send: ${names.join(', ')}`,
  removeFile: (name) => `Remove ${name}`,
  uploading: 'Uploading…',
  waiting: (count) =>
    count === 1 ? '1 file waits for a connection' : `${count} files wait for a connection`,
  sendNow: 'Send now',
  replyingTo: (name) => `Reply to ${name}`,
  editing: 'Edit message',
  cancel: 'Cancel',
  fieldAbout: 'What is it about? (optional)',
  plugins: {
    geo: 'Location',
    media: 'Photo or file',
    date: 'Date',
    stars: 'Rating',
    venue: 'Place',
    reference: 'Post or page',
    hashtag: 'Hashtags',
    payment: 'Payment',
  },
  messageMenu: 'Message options',
  react: (emoji) => `React with ${emoji}`,
  reply: 'Reply',
  replyInThread: 'Reply in thread',
  thread: 'Thread',
  threadMenu: 'Thread options',
  joinThread: 'Join thread',
  leaveThread: 'Leave thread',
  backToChannel: 'Back to the channel',
  replies: (count) => `${count} ${count === 1 ? 'reply' : 'replies'} in the thread`,
  edit: 'Edit',
  delete: 'Delete',
  deleteForMe: 'Delete for me',
  deletedForMe: (count) =>
    count === 1 ? 'Message deleted for you' : `${count} messages deleted for you`,
  undo: 'Undo',
  pinMessage: 'Pin message',
  unpinMessage: 'Unpin message',
  pinnedMessage: 'Pinned',
  pinnedCount: (index, total) => `Pinned ${index}/${total}`,
  hide: 'Hide for me',
  hidePerson: (name) => `Hide ${name}`,
  copy: 'Copy text',
  select: 'Select',
  selectMessage: 'Select message',
  selectedCount: (count) => `${count} selected`,
  copySelected: 'Copy',
  forward: 'Forward',
  forwardTo: (name) => `Forward to ${name}`,
  forwardLess: 'This chat protects messages less than the one it comes from. Forward it anyway?',
  forwardedSome: (sent, total, reason) =>
    `Forwarded ${sent} of ${total}, then this didn't work: ${reason}. Choose the chat again to send the rest.`,
  save: 'Save file',
  from: 'From',
  sentAt: 'Sent',
  sentWith: 'Sent with',
  reactions: 'Reactions',
  link: 'Link',
  copyLink: 'Copy link',
  copyNpub: 'Copy npub',
  copied: 'Copied',
  copyFailed: "Couldn't copy",
  personDetails: 'Person',
  openProfile: 'Open profile',
  chatsWithPerson: 'Chats',
  kind: 'Kind',
  shareAgain: 'Share again',
  sharedAgain: (name) => `First sent by ${name}`,
  load: (what) => `Show ${what}`,
  loadHint: 'Loads it from another server, which then sees your IP address.',
  details: 'details',
  download: (name) => `Download ${name}`,
  missingTitle: 'Not everyone can use the most secure chat yet',
  missingText: (names) => `Their app doesn't support it yet: ${names}`,
  invite: 'Copy an invitation',
  inviteText: "Let's chat with better encryption: open a Nostr chat app that supports Marmot.",
  invited: 'Invitation copied',
  continueWith: (transport) => `Continue with ${transport}`,
  lessWarning:
    'Still end-to-end encrypted, but if a key leaks, older messages can be read, and relays see more about who writes to whom.',
  upgradeText: 'Everyone here can use a more secure chat now.',
  upgrade: 'Switch',
  switchDown: 'Use a less secure chat…',
  chatMenu: 'Chat options',
  optionsFor: (name) => `Options for ${name}`,
  mute: 'Mute',
  muteFor: (duration) => `Mute for ${duration}`,
  muteForever: 'Mute until I turn it back on',
  mutedUntil: (when) => `Muted until ${when}`,
  unmute: 'Unmute',
  pin: 'Pin',
  unpin: 'Unpin',
  archive: 'Archive',
  unarchive: 'Move out of the archive',
  renameChat: 'Rename chat',
  chatName: 'Chat name (only for you)',
  chatNameHint: 'Leave empty to use the default name',
  nickname: 'Nickname (only for you)',
  saveName: 'Save',
  addPerson: 'Add a person',
  add: 'Add',
  markUnread: 'Mark as unread',
  searchChat: 'Search messages',
  nothingFound: 'Nothing found',
  allMedia: 'All media',
  noMedia: 'No photos or files yet',
  disappearing: 'Disappearing messages',
  duration: (seconds) => {
    const units: Array<[number, string]> = [
      [7 * 24 * 60 * 60, 'week'],
      [24 * 60 * 60, 'day'],
      [60 * 60, 'hour'],
      [60, 'minute'],
    ];
    if (!seconds) return 'Off';
    const [size, unit] = units.find(([size]) => seconds % size === 0) ?? [1, 'second'];
    const count = seconds / size;
    return `${count} ${unit}${count === 1 ? '' : 's'}`;
  },
  disappearsAt: (when) => `Disappears ${when}`,
  disappearChat: (duration) =>
    `Messages here disappear for everyone ${duration} after they were sent, older ones too.`,
  disappearOwn: (duration) =>
    `Messages you send here disappear ${duration} after you send them. Everyone chooses for their own messages.`,
  disappearOff: 'Messages here stay. A timer applies to everyone, older messages too.',
  disappearOffOwn: 'Messages you send here stay. Everyone chooses for their own messages.',
  disappearPublic: 'This chat is public: relays and readers may keep messages anyway.',
  disappearKept: "Apps that don't support it may keep them, and anyone can take a screenshot.",
  history: 'Message history',
  posts: 'Private posts',
  postsAbout: 'Posts only the members of this group can read.',
  postsAboutTwo: 'Posts only the two of you can read.',
  postsOpening: 'Opening the group…',
  postsOpeningTwo: 'Opening your private posts…',
  postsNotOpen:
    "This group isn't open on this device yet. Wait a moment, or reopen the app, then try again.",
  postsNotOpenTwo:
    "This chat's private posts aren't open on this device yet. Wait a moment, or reopen the app, then try again.",
  historyShared:
    'This chat keeps a shared history, encrypted for its members. They can read it on new devices, and so can people added later.',
  historyNotShared: 'This chat keeps no shared history. People added later see only new messages.',
  historyShare: 'Keep a shared history from now on',
  historyStop: 'Stop the shared history',
  historyAdmins: "Only the chat's admins can change this.",
  historyOwn:
    'Your copy is in your own sync too: it is on your other devices, and comes back when you sign in again.',
  historyDevice:
    'Your copy is only in this browser. Turn sync on under "On this device" to keep it there too.',
  syncWaits: 'Your private chats are in your sync. Unlock it to have them here.',
  syncOpen: 'Unlock',
  notifyOffer: 'Get notified of new messages?',
  syncOffer: 'Keep your chats on your other devices too?',
  offerTurnOn: 'Turn on',
  offerLater: 'Not now',
  leave: 'Leave chat',
  leaveConfirm: 'Leave this chat? Its messages are removed from this device.',
  leaveCommunity: 'Leave community',
  leaveCommunityConfirm: (title) =>
    `Leave ${title}? All its channels and their messages are removed from this device.`,
  back: 'Back to the chats',
  chats: 'Chats',
  noChats: 'No chats yet',
  noChatsHint: 'Start one with someone you know.',
  search: 'Search chats',
  newChat: 'New chat',
  newChannel: 'New public channel',
  newCommunity: 'New community',
  people: 'People',
  peopleHint: 'Search by name, or paste an npub',
  findHint: (others) => `People, ${others.join(', ')}: search by name, or paste an npub`,
  notPeople: 'This is not a Nostr account',
  noPeople: 'Pick at least one person',
  removePerson: (name) => `Remove ${name}`,
  noteToSelf: 'Note to self',
  inYourChats: 'In your chats',
  groupTitle: 'Title (for groups)',
  about: 'About',
  create: 'Start',
  community: 'Community',
  join: 'Join',
  joining: 'Joining…',
  joinCommunity: (title) => `Join ${title}?`,
  openInvite: 'Open an invite link',
  openInviteHint: 'You see where it leads before you join',
  openChannel: 'Open a channel or group',
  channelHint: "A channel's id, or a group's address (relay'group)",
  locked: (count) =>
    count === 1 ? '1 message is still encrypted' : `${count} messages are still encrypted`,
  unlock: 'Read them',
  deviceNew: "Marmot chats from your other devices aren't here yet.",
  deviceAsk: 'Get them',
  deviceCompare:
    'Open your chats on another device and add this one there. It must show the same code:',
  deviceAsks:
    'A new device wants your Marmot chats. Add it only if it is yours and shows this code now:',
  deviceAdd: 'Add it',
  deviceRefuse: "It's not mine",
  notNow: 'Not now',
  unread: (count) => `${count} unread`,
  markedUnread: 'Marked as unread',
  draft: (text) => `Draft: ${text}`,
  notificationTitle: (name, account) => (account ? `${name} (to ${account})` : name),
};
