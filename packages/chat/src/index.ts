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
  createChat,
} from './chat';
export { CHAT_CONTRACT, CHAT_STORES, type ChatData, chatRef } from './chatStores';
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
export { type ChatEntriesContext, chatActions, chatEntries } from './chatEntries';
export { type ChatEntryTarget, chatEntryId, chatEntryTarget } from './chatEntryTarget';
export { type ThreadAction, threadActions, threadChange } from './threadActions';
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
export {
  answerText,
  askedForm,
  FORM_ANSWER,
  type FormValues,
  formAnswer,
  formQuestion,
} from './forms';
export { type GroupKeys, groupKeys } from './groupKeys';
export {
  type ChatManifests,
  type ChatManifestsOptions,
  chatManifests,
  isManifestAddress,
  maySetManifest,
} from './chatManifest';
export { type GroupSpace, groupSpace } from './groupSpace';
export { type ChatHistory, chatHistory, type HistoryOptions } from './history';
export type { OpenRows } from './historyLog';
export { type SharedReads, type SharedReadsOptions, sharedReads } from './sharedReads';
export type { InboxOptions } from './inbox';
export {
  acceptJoin,
  askToJoin,
  groupOfPage,
  groupsToAddTo,
  type JoinRequest,
  type JoinState,
  joinRequest,
  joinRequestOf,
  joinStateOf,
  startGroupOfPage,
} from './joinRequests';
export { actionForMessage, type NavCommand, navigableEntries, stepMessage } from './keyboardNav';
export { chatSearch } from './chatSearch';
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
  type Answer,
  answersTo,
  type Choice,
  type Question,
  questionMessage,
  questionOf,
} from './questions';
export {
  type ConversationRequest,
  existingChat,
  type OpenedConversation,
  openConversation,
  pubkeysFromText,
  sendPrivately,
  switchTransport,
} from './openConversation';
export { type MutedPeople, type MuteList, muteList } from './muteList';
export { type ChatNotification, notifyMessages, type PushDriver } from './notifications';
export {
  createPendingDelete,
  type PendingDelete,
  type PendingDeleteBatch,
} from './pendingDelete';
export {
  type ChatPanel,
  type PanelContext,
  type PanelRow,
  type PanelSection,
  type PanelView,
  sectionsOf,
} from './panels';
export { conversationName, conversationPicture, nameOf, pictureOf, profileNameOf } from './people';
export {
  CHAT_LOOKUP_RELAYS,
  followRelays,
  INBOX_RELAYS_KIND,
  inboxRelays,
  sendTo,
} from './relays';
export { movedTo, removeFromGroup } from './removeFromGroup';
export { draftToRumor, makeRumor, parseRumor } from './rumor';
export {
  chooseTransport,
  hasPrivateSpace,
  isAtLeast,
  isOneToOne,
  isWithPeople,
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
  defaultTransport,
  hideMessages,
  isMuted,
  MUTE_CHOICES,
  nicknames,
  setDefaultTransport,
  setNickname,
  type ThreadSettings,
  togglePinnedMessage,
  updateChatSettings,
} from './settings';
export { type ChatStore, memoryChatStore } from './store';
export { type ChatListEntry, chatListEntries } from './communities';
export { type ConversationSummary, sortSummaries } from './summary';
export { type JoinedThread, joinedThreads, threadReply } from './threads';
export { THREAD_KIND, threadOf } from './threadTags';
export {
  byDay,
  type ReactionCount,
  type TimelineEntry,
  type TimelineOptions,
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
  CommunityPreview,
  HiddenReason,
  ClosedConversation,
  Conversation,
  DeviceLinks,
  RemovedFrom,
  DeviceRequest,
  DeviceState,
  TabState,
  TabUse,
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
