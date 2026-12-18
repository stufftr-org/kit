/**
 * @stufftr/chat - Private chats, groups and public channels on Nostr. The main entry has no UI.
 */

export {
  type MessageAction,
  type MessageActionContext,
  messageActionsFor,
} from './actions';
export {
  type Chat,
  type ChatListener,
  type ChatOptions,
  type ConversationSummary,
  createChat,
  sortSummaries,
} from './chat';
export {
  type ChatField,
  type ChatForm,
  type ChatFormParts,
  chatFormOf,
  DEFAULT_CHAT_PLUGINS,
  formParts,
  parseChatForm,
  showsPlugin,
  TEXT_FIELD,
  VIEW_ONLY_PLUGINS,
  viewPluginsOf,
  writesMarkdown,
} from './chatForm';
export { withFiles } from './fileDrafts';
export {
  FIELD_MESSAGE,
  type FieldValue,
  fieldForm,
  fieldMessage,
  fieldValueOf,
} from './fieldMessages';
export {
  GIFT_WRAP_KIND,
  giftWrap,
  isWrapFor,
  SEAL_KIND,
  type UnwrapError,
  unwrapGift,
} from './giftWrap';
export {
  DISAPPEAR_CHOICES,
  type DisappearScope,
  type Disappearing,
  EXPIRATION_TAG,
  expirationTags,
  expiresAt,
  isExpired,
} from './disappearing';
export { createDraftSync, type DraftSync, shouldApplySyncedDraft } from './draftSync';
export { type GroupKeys, groupKeys } from './groupKeys';
export { type GroupSpace, groupSpace } from './groupSpace';
export { type ChatHistory, chatHistory, type HistoryOptions } from './history';
export type { OpenRows } from './historyLog';
export type { InboxOptions } from './inbox';
export { actionForMessage, type NavCommand, navigableEntries, stepMessage } from './keyboardNav';
export {
  type ChatFilter,
  matchesFilter,
  matchesSearch,
  withSamePeople,
  parseChatFilter,
} from './listFilter';
export {
  APP_DATA_KIND,
  deletion,
  edit,
  FILE_KIND,
  hide,
  mentionedNpubs,
  mute,
  reaction,
  repliedTo,
  reshare,
  type TextOptions,
  textMessage,
  type TypedContent,
  typedContent,
  typedMessage,
} from './messages';
export {
  type MessageView,
  type MessageViewContext,
  messageViewFor,
} from './messageViews';
export {
  type ConversationRequest,
  existingChat,
  type OpenedConversation,
  openConversation,
  parsePeople,
  toPubkey,
} from './openConversation';
export { type ChatNotification, notifyMessages, type PushDriver } from './notifications';
export { chatHistoryPart } from './ownHistory';
export {
  createPendingDelete,
  type PendingDelete,
  type PendingDeleteBatch,
} from './pendingDelete';
export { conversationName, conversationPicture, nameOf, pictureOf, profileNameOf } from './people';
export {
  advanceReadMark,
  countUnread,
  createReadSync,
  effectiveReadMark,
  isMessageRead,
  isReadMarkKey,
  maxReadMark,
  newestReadMark,
  parseReadMark,
  READ_MARK_MS,
  type ReadMark,
  type ReadMarkTarget,
  type ReadSync,
  readMark,
  readMarkFromMessage,
  readMarkKey,
  sameReadMark,
} from './readMark';
export { followRelays, INBOX_RELAYS_KIND, inboxRelays, sendTo } from './relays';
export { draftToRumor, makeRumor, parseRumor } from './rumor';
export {
  chooseTransport,
  isAtLeast,
  type SecurityPolicy,
  type TransportChoice,
  type TransportOption,
  upgradeFor,
} from './security';
export { joinSelectedText, toggleSelected } from './selection';
export {
  CHAT_PREFIX,
  type ChatSettings,
  chatSettings,
  chatSyncPart,
  defaultTransport,
  hideMessages,
  isMuted,
  MUTE_CHOICES,
  nicknames,
  setDefaultTransport,
  setNickname,
  togglePinnedMessage,
  updateChatSettings,
} from './settings';
export { type ChatStore, memoryChatStore } from './store';
export {
  byDay,
  type ReactionCount,
  type TimelineEntry,
  searchTimeline,
  timeline,
} from './timeline';
export { nip17Transport } from './transports/nip17';
export { type Nip28Options, nip28Transport } from './transports/nip28';
export { nip29Transport, parseGroup } from './transports/nip29';
export type {
  Attachment,
  ChatFile,
  ChatMessage,
  ChatSigner,
  ChatTransport,
  Conversation,
  DeviceLinks,
  DeviceRequest,
  DeviceState,
  EventTemplate,
  FileProtection,
  Inbox,
  MessageDraft,
  MessageState,
  NewConversation,
  PreparedFile,
  Result,
  Rumor,
  SecurityLevel,
  TransportCapabilities,
  TransportContext,
  TransportEvents,
  TransportId,
  TransportSession,
} from './types';
