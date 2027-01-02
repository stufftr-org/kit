/**
 * @stufftr/chat - The chat's model: transports carry messages of conversations.
 *
 * A message is always a Nostr event without a signature of its own (a "rumor"): private
 * transports send it encrypted, public ones sign it. So one timeline, one set of plugins and one
 * list of chats serve every transport.
 */

import type { Result } from '@stufftr/core/helpers/result';
import type { SignedEvent } from '@stufftr/signer';

export type { Result } from '@stufftr/core/helpers/result';

/** The transports of this repo; an app may add its own under another id */
export type TransportId = 'marmot' | 'nip17' | 'nip28' | 'nip29' | (string & {});

/**
 * How well a chat is protected: `high` (Marmot: end-to-end encrypted, old messages stay safe if
 * a key leaks), `basic` (NIP-17: end-to-end encrypted), `public` (anyone can read).
 */
export type SecurityLevel = 'public' | 'basic' | 'high';

/** Signs and encrypts as one account. `browserChatSigner` uses the page's signer (NIP-07). */
export interface ChatSigner {
  getPublicKey: () => Promise<string>;
  signEvent: (event: EventTemplate) => Promise<SignedEvent>;
  nip44: {
    encrypt: (pubkey: string, plaintext: string) => Promise<string>;
    decrypt: (pubkey: string, ciphertext: string) => Promise<string>;
  };
}

export interface EventTemplate {
  kind: number;
  created_at: number;
  tags: string[][];
  content: string;
}

/** An event as private transports carry it: an id and an author, no signature */
export interface Rumor extends EventTemplate {
  id: string;
  pubkey: string;
}

export interface Conversation {
  /** `<transport>:<target>`, the same on every device */
  id: string;
  transport: TransportId;
  /** What the transport knows it by: members, a group's or channel's id, `relay'group` */
  target: string;
  /** Hex pubkeys, the user's own included; empty when a public channel doesn't list them */
  members: readonly string[];
  title?: string;
  about?: string;
  picture?: string;
  relays?: readonly string[];
  /** Pubkeys that may manage members and settings, where the transport has them */
  admins?: readonly string[];
  /** The chat's timer for everyone: messages disappear this long after they were sent (s) */
  disappearAfter?: number;
  /**
   * The community this is a channel of. People join and leave it by themselves, so whoever its
   * members are, it isn't "the chat with these people" (`isWithPeople`).
   */
  community?: { id: string; title?: string; picture?: string };
  /**
   * The user was removed from the chat or its community, lost access to this channel alone
   * (`noAccess`), or the channel was deleted: nothing can be written, what is on the device stays readable. `undefined` (set, not left out: what is known stays) once it's open again.
   */
  closed?: 'removed' | 'noAccess' | 'deleted' | undefined;
  /** Somebody the user doesn't know invited them, and they haven't joined yet: who (`Chat.accept`) */
  invitedBy?: string | undefined;
  /** When they did (s) */
  invitedAt?: number | undefined;
  /** The user may read and react, but only others write, e.g. in a channel for news */
  readOnly?: boolean | undefined;
}

/** All a transport may still know of a conversation nobody can write in anymore */
export type ClosedConversation = Pick<Conversation, 'id'> & {
  closed: NonNullable<Conversation['closed']>;
};

export type MessageState = 'sending' | 'sent' | 'failed';

/** An event in a conversation: a message, or a reaction, edit or deletion of one */
export type HiddenReason = 'moderator' | 'banned';

export interface ChatMessage extends Rumor {
  conversation: string;
  /** The user's own message until it's sent */
  state?: MessageState;
  /**
   * Someone else took it away (`onHidden`): it stays on this device, collapsed with the reason until
   * the user wants to see it. `onHidden` again for that reason undoes it.
   */
  hidden?: HiddenReason;
}

/** What a message is made of; `messages.ts` makes them */
export interface MessageDraft {
  kind?: number;
  content: string;
  tags?: string[][];
}

export interface NewConversation {
  /** The other people; the user is added */
  members?: readonly string[];
  title?: string;
  about?: string;
  relays?: readonly string[];
}

export interface TransportCapabilities {
  /**
   * Can start chats with two people, with more, or a public channel; `community`: `create` founds
   * one with this title, and returns its first channel
   */
  create: ReadonlyArray<'dm' | 'group' | 'channel' | 'community'>;
  /** Members can be added after the chat started */
  invite: boolean;
  /**
   * An admin can take members out (`Conversation.admins`); `newChat`: any member can, and the
   * group goes on as another conversation (`removeFromGroup`)
   */
  remove?: boolean | 'newChat';
  files: boolean;
  reactions: boolean;
  /**
   * Disappearing messages: by a timer of the chat, for everyone (`chat`, `setDisappearing`), or by
   * each message's expiry (`message`, NIP-40); none: not at all
   */
  disappearing?: 'chat' | 'message';
  /** Replies can be in a thread under their message (NIP-22, kind 1111) */
  threads?: boolean;
}

/** What a connected transport tells the chat */
export interface TransportEvents {
  onMessage: (message: ChatMessage) => void;
  /** A new or changed conversation. A closed one is only taken where the device has it */
  onConversation: (conversation: Conversation | ClosedConversation) => void;
  /**
   * Someone else took messages away: those on the device it says yes to are marked `hidden`. A
   * transport needn't have them anymore, e.g. all by a banned person.
   */
  onHidden: (
    conversation: string,
    reason: HiddenReason,
    isHidden: (message: ChatMessage) => boolean
  ) => void;
  /**
   * The user left it (here or on another device) or a moderator removed them (`removals`), e.g. each
   * channel of a community: it is deleted from the device with its messages
   */
  onLeft: (conversation: string) => void;
  /** Something else did, e.g. a device asks to be added */
  onChange: () => void;
}

/** A device of the account that asks for its chats */
export interface DeviceRequest {
  /** Shown on both devices, for the user to compare */
  code: string;
  /** When it asked (s) */
  at: number;
}

export interface DeviceState {
  /** Other devices of the account have chats this one may lack */
  isNew: boolean;
  /** This device asked for them: the code to compare on another one */
  code?: string;
  requests: readonly DeviceRequest[];
}

/** For transports whose chats are on each device (Marmot): adding a device to them */
export interface DeviceLinks {
  state: () => Promise<DeviceState>;
  /** Asks the account's other devices for their chats; returns the code to compare there */
  ask: () => Promise<Result<string>>;
  /** Doesn't ask, or not anymore */
  dismiss: () => Promise<void>;
  /** The user compared the codes (`add`), or it isn't their device */
  answer: (code: string, add: boolean) => Promise<Result<void>>;
}

export interface TransportContext extends TransportEvents {
  /**
   * Whether the user is asked before a chat somebody invites them to is joined: `accepted` when they
   * know this person or said yes, undefined while they are asked (`Conversation.invitedBy`)
   */
  answerTo: (conversation: string, from: string) => Promise<'accepted' | 'declined' | undefined>;
  signer: ChatSigner;
  /** The account's pubkey (hex) */
  pubkey: string;
  inbox: Inbox;
  /** The gift wrap is the user's own: it needs no reading */
  markKnown: (id: string) => Promise<void>;
  /**
   * What makes this device known to others (Marmot's key packages) waits for it: its keys may come
   * back from the user's sync
   */
  ready?: Promise<unknown>;
  /** Reads what the device keeps of its conversations again: another tab had them until now */
  reread: () => Promise<void>;
}

/**
 * The account's private inbox (NIP-59 gift wraps), read once for every transport, so the signer
 * isn't asked twice for the same message
 */
export interface Inbox {
  /** Gets the rumors of these kinds; returns the function that stops */
  read: (kinds: readonly number[], handler: (rumor: Rumor) => void | Promise<void>) => () => void;
  /** Where a person (also the user) reads private messages */
  relaysOf: (pubkey: string) => Promise<readonly string[]>;
  /** Publishes the user's inbox relays (kind 10050) if they have none */
  announce: () => Promise<void>;
}

/** A file to send */
export interface ChatFile {
  data: Uint8Array;
  name: string;
  /** Its media type, e.g. `image/jpeg` */
  type: string;
  /** `WxH` of a photo or video */
  dim?: string;
}

/** A file a message carries */
export interface Attachment {
  url: string;
  type: string;
  name?: string;
  dim?: string;
}

/** A file ready to upload, and the message that carries it once it's at `url` */
export interface PreparedFile {
  /** What the server gets: encrypted in private chats */
  data: Uint8Array;
  type: string;
  toMessage: (url: string) => MessageDraft;
}

/** How a transport protects files */
export interface FileProtection {
  prepare: (conversation: Conversation, file: ChatFile) => Promise<PreparedFile>;
  attachments: (message: Rumor) => readonly Attachment[];
  /** The file from what the server returned; throws when it was changed */
  open: (conversation: Conversation, message: Rumor, data: Uint8Array) => Promise<Uint8Array>;
}

/** What an invite link leads to */
export interface CommunityPreview {
  title: string;
  picture?: string;
  about?: string;
  /** The user is in it already: the conversation to open, its id */
  joined?: string;
}

/** A community a moderator removed the user from. It is gone from the device, with its messages */
export interface RemovedFrom {
  /** The community's id */
  community: string;
  title?: string;
  /** Banned: an invite link doesn't let them in again. Left out when that isn't known */
  isBanned?: boolean;
}

/** The notices about them, each until the user closes it or joins again */
export interface Removals {
  list: () => readonly RemovedFrom[];
  dismiss: (community: string) => void;
}

/**
 * Where chats that one tab at a time can use (Marmot) are in use. `failed`: they couldn't start
 * here, and why
 */
export type TabState =
  { state: 'starting' | 'here' | 'elsewhere' } | { state: 'failed'; reason: string };

export interface TabUse {
  state: () => TabState;
  /** Uses them in this tab; the other one finishes what it sends and lets go. Again after `failed` */
  takeOver: () => void;
}

/** A transport working for one account */
export interface TransportSession {
  create: (input: NewConversation) => Promise<Result<Conversation>>;
  /** The conversation at `target`: an existing group or channel, or the people of a DM */
  open: (target: string, relays?: readonly string[]) => Promise<Result<Conversation>>;
  /**
   * What an invite link (`opens`) leads to, read from `relays` only when given. It joins nothing, and
   * tells nobody that it was read
   */
  preview?: (target: string, relays?: readonly string[]) => Promise<Result<CommunityPreview>>;
  /**
   * Returns the message as it went out when the transport changed it (Concord sets its time, so its
   * id is another one); the chat puts it in place of its own. Until then the transport keeps back
   * what comes from relays of it, or it would show twice.
   */
  send: (conversation: Conversation, rumor: Rumor) => Promise<Result<Rumor | undefined>>;
  /** Reads a conversation the transport doesn't follow by itself (public ones) */
  watch?: (conversation: Conversation) => () => void;
  invite?: (conversation: Conversation, pubkey: string) => Promise<Result<void>>;
  /** Takes a person out, with all their devices: they can't read what comes after */
  remove?: (conversation: Conversation, pubkey: string) => Promise<Result<void>>;
  /** Whether others can add the user to a group now, on this device; does what is missing for it */
  canBeAdded?: () => Promise<boolean>;
  leave?: (conversation: Conversation) => Promise<Result<void>>;
  /** Joins a chat the user is invited to (`Conversation.invitedBy`), or throws the invitation away */
  accept?: (conversation: Conversation) => Promise<Result<void>>;
  decline?: (conversation: Conversation) => Promise<Result<void>>;
  /** The user deletes a `closed` conversation: what the transport itself keeps of it goes too */
  deleteClosed?: (conversation: Conversation) => Promise<void>;
  /** Sets the chat's timer (`disappearing: 'chat'`); 0 turns it off */
  setDisappearing?: (conversation: Conversation, seconds: number) => Promise<Result<void>>;
  /** Which of the pubkeys it can write to privately */
  reaches?: (pubkeys: readonly string[]) => Promise<readonly string[]>;
  /** Which of those it can't write to used it before: their keys are too old, their app renews them */
  outdated?: (pubkeys: readonly string[]) => Promise<readonly string[]>;
  devices?: DeviceLinks;
  removals?: Removals;
  /** One tab at a time runs its conversations */
  tab?: TabUse;
  /**
   * Takes this device out of its chats (unless `stay`: its keys were saved) and deletes their keys,
   * without the signer
   */
  forget?: (stay?: boolean) => Promise<void>;
  /** Stops, and returns this device's groups and keys as text, for one other device to take over */
  pack?: () => Promise<string | undefined>;
  /** Takes over what `pack` returned */
  unpack?: (device: string) => Promise<Result<void>>;
  files: FileProtection;
  /**
   * A secret every member can derive now, and no one else (Marmot: the MLS exporter). It changes
   * when the members change.
   */
  exportSecret?: (conversation: Conversation, label: string) => Promise<Result<Uint8Array>>;
  stop: () => void;
}

export interface ChatTransport {
  id: TransportId;
  level: SecurityLevel;
  capabilities: TransportCapabilities;
  /** Anyone can write to the user: a stranger's first messages are a request (`Chat.requests`) */
  fromAnyone?: boolean;
  /** Its messages can be read once: later they are only where they were kept */
  readOnce?: boolean;
  /** The kind of its text messages */
  textKind: number;
  /** The tags its events of a conversation carry (recipients, the channel or group) */
  tagsFor: (conversation: Conversation, pubkey: string, kind: number) => string[][];
  /**
   * Whether `target` is an invite link of this transport. Opening it joins, which needs the user's
   * click: `openConversation` returns `notJoined` for it.
   */
  opens?: (target: string) => boolean;
  /** The relays an invite link names, where `preview` reads it */
  inviteRelays?: (target: string) => readonly string[];
  /** Where people who use it may have their relay and inbox lists only: asked for inboxes too */
  lookupRelays?: readonly string[];
  connect: (context: TransportContext) => Promise<TransportSession>;
}
