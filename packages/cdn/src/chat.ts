/**
 * @stufftr/cdn - chat: private chats, groups and public channels (<str-chat>,
 * <str-chat-list>, <str-chat-panel>), several accounts (<str-account-switcher>). Marmot (MLS)
 * loads with the first chat. As `split/chat.js` it shares its code with the other parts;
 * `stufftr-chat.js` works alone, or next to `stufftr.js`.
 */

import '@stufftr/chat-marmot/register';
import '@stufftr/chat/web';
import '@stufftr/chat/menu';
import '@stufftr/local/web/backup';
import '@stufftr/ui/web/account-switcher';
import '@stufftr/ui/web/notice';

export {
  CHAT_STORES,
  type Chat,
  type ChatTransport,
  chatEntryId,
  chatEntryTarget,
  chatRef,
  chatSearch,
  createChat,
  groupSpace,
  isMuted,
  type MessageAction,
  makeRumor,
  messageActionsFor,
  nameOf,
  notifyMessages,
  openConversation,
  pictureOf,
  pubkeysFromText,
  textMessage,
  threadReply,
  typedContent,
  typedMessage,
} from '@stufftr/chat';
export {
  accountChat,
  addChatTransport,
  addDraftFiles,
  allowNotifications,
  browserChatSigner,
  canSaveChat,
  closeChat,
  forgetChat,
  keepChatInAddress,
  leaveChat,
  notificationsAllowed,
  pageChat,
  personChatLink,
  saveChat,
  setChatAddress,
  setLeavePrompt,
  setPageChat,
  showNotifications,
  startChatHistory,
} from '@stufftr/chat/browser';
export { DEFAULT_CHAT_MESSAGES, shareIntoChat } from '@stufftr/chat/web';
// Names and pictures of the people chatted with, offline too, with limits under "On this device"
export { startOfflineCache } from '@stufftr/local/idb';
// The page's own rows and sections in the chat's details, and items in its menus
export { registerAction } from '@stufftr/plugins/actions';
export {
  createAccounts,
  fetchProfiles,
  followPageSigner,
  pageBackend,
} from '@stufftr/signer';
export { bunkerBackend, connectBunker } from '@stufftr/signer/bunker';
export { followColorScheme } from '@stufftr/ui/browser';
