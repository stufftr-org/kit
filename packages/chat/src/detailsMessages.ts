/** Text of `<str-chat-details>`, a part of `ChatMessages` */

import {
  DEFAULT_STORAGE_DETAILS_MESSAGES,
  type StorageDetailsMessages,
} from '@stufftr/local/web/storage-details';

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
  /** A group's own page (#868) */
  chatManifest: string;
  chatManifestAbout: string;
  chatManifestHint: string;
  chatManifestNone: string;
  chatManifestDraft: (name: string) => string;
  chatManifestGive: string;
  chatManifestOnlyGroup: string;
  chatManifestChanged: string;
  chatManifestUpdate: string;
  chatManifestNames: (names: string) => string;
  chatManifestRemove: string;
  /** What the search for it finds */
  chatManifestSearch: string;
  /** Where the group goes on as a new chat (NIP-17) */
  groupMoveConfirm: (name: string) => string;
  /** The message to the others in it; `group`: its title, if it had one */
  groupMoved: (name: string, group: string | undefined) => string;
  /** In the place of the earlier one's input, and above it once the user writes there anyway */
  groupMovedNote: (name: string) => string;
  openMoved: string;
  /** What is written in the earlier chat reaches the person taken out too */
  movedStillReads: (name: string) => string;
  writeAnyway: string;
  /** In the input's place, in a chat that isn't a community's */
  noLongerInChat: string;
  /** What the members share beside the messages (`<str-chat-storage>`) */
  sharedStorage: string;
  sharedStorageAbout: string;
  /** Why the code isn't the one from before */
  sharedStorageKeys: string;
  sharedStorageNone: string;
  sharedStorageOpening: string;
  /** No relay takes the data; `full`: it is over the relay's limit */
  sharedStorageRefused: (full: boolean) => string;
  storageDetails: StorageDetailsMessages;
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
  chatManifest: 'Manifest of the group',
  chatManifestAbout:
    'Everyone in the group gets this manifest in their menu, with the chat in it. A published manifest is public; a draft of yours can be given to this group only.',
  chatManifestHint: 'Find a manifest by its name, or paste its address',
  chatManifestNone: 'The group has no manifest.',
  chatManifestDraft: (name) =>
    `“${name}” is a draft, which only you have. To use it in public too, publish it first.`,
  chatManifestGive: 'Give it to this group only',
  chatManifestOnlyGroup: 'Only this group has it',
  chatManifestChanged: 'Your draft of it has changes the group doesn’t have.',
  chatManifestUpdate: 'Give the group the changes',
  chatManifestNames: (names) =>
    `It names other drafts of yours, which the group can’t open: ${names}. Publish them first.`,
  chatManifestRemove: 'Remove the manifest',
  chatManifestSearch: 'Manifests',
  groupMoveConfirm: (name) =>
    `Remove ${name} from the group? It goes on as a new chat of the others. ${name} isn’t told, and keeps this one.`,
  groupMoved: (name, group) => `${group || 'The group'} goes on here, without ${name}.`,
  groupMovedNote: (name) => `This group goes on in a new chat, without ${name}.`,
  openMoved: 'Open it',
  movedStillReads: (name) => `What is written here still reaches ${name}.`,
  writeAnyway: 'Write here anyway',
  noLongerInChat: "You're no longer in this chat",
  sharedStorage: 'Shared storage',
  sharedStorageAbout:
    'Private posts, a shared history and read marks are on the members’ devices. Relays pass them on, encrypted.',
  sharedStorageKeys:
    'When someone is removed, the group gets new keys and with them a new code. What was there before stays readable.',
  sharedStorageNone: 'Nothing is shared in this chat yet.',
  sharedStorageOpening: 'Opening the shared storage…',
  sharedStorageRefused: (full) =>
    full
      ? 'The members don’t get your changes: the relay between you takes no more data. Everything is still on this device.'
      : 'The members don’t get your changes: the relay between you refuses the data. Everything is still on this device.',
  storageDetails: {
    ...DEFAULT_STORAGE_DETAILS_MESSAGES,
    storage: 'Code',
    storageHint:
      'Members with the same code share one storage. The code is safe to show: it opens nothing.',
    relays: 'Passed between the members by (Evolu)',
    noRelays: 'No relay: the members get nothing from this device.',
  },
};
