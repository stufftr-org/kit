/**
 * @stufftr/chat/browser - The chat in a browser, without UI: the page's signer, and the chats
 * kept in IndexedDB.
 */

export { keepChatInAddress } from './browser/address';
export {
  accountChat,
  addChatTransport,
  closeChat,
  forgetChat,
  guestChat,
  isGuest,
  pageChat,
  saveChat,
  setPageChat,
} from './browser/chats';
export {
  copyText,
  type ForwardItem,
  forwardMessage,
  forwardMessages,
  saveFiles,
} from './browser/forward';
export {
  type ChatHistoryOptions,
  canSaveChat,
  type HistorySync,
  historyOf,
  startChatHistory,
} from './browser/history';
export { indexedDbChatStore } from './browser/indexedDbStore';
export { type ChatMenuProps, chatMenuSource } from './browser/menuSource';
export {
  allowNotifications,
  notificationsAllowed,
  type ShowNotificationsOptions,
  showNotifications,
} from './browser/notify';
export { fileUrl, loadFile, sendFile, sendWithFiles } from './browser/sendFile';
export { browserChatSigner, canEncrypt } from './browser/signer';
export { addFilesToChat } from './browser/stagedFiles';
export { sendFileLater, sendWaitingFiles, waitingFiles } from './browser/waitingFiles';
