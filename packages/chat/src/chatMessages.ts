/** User-facing text of the chat elements, with English defaults apps override (`messages`) */

import type { MarkdownFormat } from '@stufftr/plugin-markdown';
import { type CommunityMessages, DEFAULT_COMMUNITY_MESSAGES } from './communityMessages';
import { DEFAULT_DETAILS_MESSAGES, type DetailsMessages } from './detailsMessages';
import { DEFAULT_FILE_MESSAGES, type FileMessages } from './fileMessages';
import { DEFAULT_INVITATION_MESSAGES, type InvitationMessages } from './invitationMessages';
import { DEFAULT_JOIN_MESSAGES, type JoinMessages } from './joinMessages';
import { DEFAULT_REQUEST_MESSAGES, type RequestMessages } from './requestMessages';
import type { SecurityLevel } from './types';

export interface ChatMessages
  extends DetailsMessages,
    CommunityMessages,
    FileMessages,
    InvitationMessages,
    JoinMessages,
    RequestMessages {
  signIn: string;
  signInHint: string;
  /** Signed out, at a link to a chat with this person */
  signInToWrite: (name: string) => string;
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
  show: string;
  edited: string;
  sending: string;
  sent: string;
  /** On an own message, by who shares what they read */
  readBy: (names: readonly string[]) => string;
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
  uploading: string;
  /** Picked photos are being made ready */
  addingFiles: string;
  waiting: (count: number) => string;
  sendNow: string;
  replyingTo: (name: string) => string;
  editing: string;
  cancel: string;
  /** Under a date, rating…: what it's about */
  fieldAbout: string;
  /** A question answered by emoji: its menu item and dialog */
  ask: string;
  question: string;
  yes: string;
  no: string;
  choice: (number: number) => string;
  choiceEmoji: (number: number) => string;
  addChoice: string;
  removeChoice: (number: number) => string;
  sameEmoji: string;
  /** A question answered by a form: its menu item, dialog and buttons */
  askForm: string;
  askFormAbout: string;
  formSearch: string;
  formHint: string;
  /** Why the manifest chosen can't be sent as a form */
  formDraft: string;
  noForm: string;
  formFiles: string;
  answerForm: string;
  /** An app's own form in the text box's place, and the way back to the text box */
  openForm: string;
  writeMessage: string;
  plugins: Record<string, string>;
  // Message menu
  messageMenu: string;
  react: (emoji: string) => string;
  /** Opens the picker with all emoji */
  reactMore: string;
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
  /** Public channels: not showing a message to the user */
  hide: string;
  /** Everything a person sends, in every chat */
  block: (name: string) => string;
  unblock: string;
  blocked: string;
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
  /** A link that opens a chat with somebody, or with the user */
  copyChatLink: string;
  myChatLink: string;
  showQr: string;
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
  // Security
  upgradeText: string;
  upgrade: string;
  switchDown: string;
  switchUp: string;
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
  back: string;
  // Chat list
  chats: string;
  noChats: string;
  noChatsHint: string;
  search: string;
  newChat: string;
  newChannel: string;
  people: string;
  peopleHint: string;
  newOther: string;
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
  openChannel: string;
  channelHint: string;
  locked: (count: number) => string;
  unlock: string;
  // Chats one tab at a time can use (Marmot)
  tabElsewhere: string;
  tabHere: string;
  tabFailed: (reason: string) => string;
  tabRetry: string;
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
  ...DEFAULT_COMMUNITY_MESSAGES,
  ...DEFAULT_FILE_MESSAGES,
  ...DEFAULT_INVITATION_MESSAGES,
  ...DEFAULT_JOIN_MESSAGES,
  ...DEFAULT_REQUEST_MESSAGES,
  signIn: 'Sign in',
  signInHint: 'Sign in to read and write messages.',
  signInToWrite: (name) => `Sign in to write to ${name}.`,
  loading: 'Loading…',
  starting: 'Starting the chat… Your signer may ask you.',
  failed: (reason) => `This didn't work: ${reason}`,
  noMessages: 'No messages yet',
  olderElsewhere:
    "This device gets the messages sent since it was added. Older ones come from your own sync or the chat's shared history.",
  nothingOpen: 'Choose a chat',
  deleted: 'Message deleted',
  removedByModerator: 'Removed by a moderator',
  show: 'Show',
  edited: 'edited',
  sending: 'Sending',
  sent: 'Sent',
  readBy: (names) => `Read by ${names.join(', ')}`,
  notSent: 'Not sent',
  notSentTesting: 'Not sent, test mode is on',
  retry: 'Try again',
  you: 'You',
  today: 'Today',
  yesterday: 'Yesterday',
  members: (count) => `${count} people`,
  transports: {
    concord: 'Concord',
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
  uploading: 'Uploading…',
  addingFiles: 'Adding…',
  waiting: (count) =>
    count === 1 ? '1 file waits for a connection' : `${count} files wait for a connection`,
  sendNow: 'Send now',
  replyingTo: (name) => `Reply to ${name}`,
  editing: 'Edit message',
  cancel: 'Cancel',
  fieldAbout: 'What is it about? (optional)',
  ask: 'Ask a question',
  question: 'Question',
  yes: 'Yes',
  no: 'No',
  choice: (number) => `Choice ${number}`,
  choiceEmoji: (number) => `Emoji of choice ${number}`,
  addChoice: 'Add a choice',
  removeChoice: (number) => `Remove choice ${number}`,
  sameEmoji: 'Two choices have the same emoji. Give each its own.',
  askForm: 'Send a form',
  askFormAbout:
    'Everybody here can fill in the form under your question. Their answers come as messages.',
  formSearch: 'Forms',
  formHint: 'Search a manifest, or paste its address',
  formDraft:
    'This manifest is a draft on this device. Publish it first, so that others can load it.',
  noForm: 'No form was found at this address.',
  formFiles: 'This form asks for a photo or file. Forms in a chat can’t send those yet.',
  answerForm: 'Answer',
  openForm: 'Fill in the form',
  writeMessage: 'Write a message',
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
  reactMore: 'React with another emoji',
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
  block: (name) => `Block ${name}`,
  unblock: 'Unblock',
  blocked: 'You blocked them: what they send doesn’t show, in any chat.',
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
  copyChatLink: 'Copy chat link',
  myChatLink: 'A link to start a chat with you:',
  showQr: 'QR code',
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
  upgradeText: 'Everyone here can use a more secure chat now.',
  upgrade: 'Switch',
  switchDown: 'Use a less secure chat…',
  switchUp: 'Use a more secure chat…',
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
  addPerson: 'Add people',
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
  history: 'Where this chat is kept',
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
  syncWaits: 'Your sync is locked. Unlock it to get the chats it keeps from your other devices.',
  syncOpen: 'Unlock',
  notifyOffer: 'Get notified of new messages?',
  syncOffer: 'Keep your chats on your other devices too?',
  offerTurnOn: 'Turn on',
  offerLater: 'Not now',
  leave: 'Leave chat',
  leaveConfirm: 'Leave this chat? Its messages are removed from this device.',
  back: 'Back to the chats',
  chats: 'Chats',
  noChats: 'No chats yet',
  noChatsHint: 'Start one with someone you know.',
  search: 'Search chats',
  newChat: 'New chat',
  newChannel: 'New public channel',
  people: 'People',
  peopleHint: 'Search by name, or paste an npub',
  newOther: 'Group, community or invite link',
  noPeople: 'Pick at least one person',
  removePerson: (name) => `Remove ${name}`,
  noteToSelf: 'Note to self',
  inYourChats: 'In your chats',
  groupTitle: 'Title (for groups)',
  about: 'About',
  create: 'Start',
  openChannel: 'Open a channel or group',
  channelHint: "A channel's id, or a group's address (relay'group)",
  locked: (count) =>
    count === 1 ? '1 message is still encrypted' : `${count} messages are still encrypted`,
  unlock: 'Read them',
  tabElsewhere: 'Your Marmot chats are in use in another tab. New messages show up there.',
  tabHere: 'Use here',
  tabFailed: (reason) => `Your Marmot chats couldn't start: ${reason}`,
  tabRetry: 'Try again',
  deviceNew: "Marmot chats from your other devices aren't here yet.",
  deviceAsk: 'Get them',
  deviceCompare:
    'Open your chats on another device and add this one there. It must show the same code. If you have no other device anymore, ask an admin of each chat to add you again. The code:',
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
