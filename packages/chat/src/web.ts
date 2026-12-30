/**
 * @stufftr/chat/web - The chat's elements: <str-chat> (one conversation),
 * <str-chat-list> and <str-chat-panel> (both together); <str-chat-new>, <str-chat-notices> and
 * <str-chat-list-details>: the list's parts, for an app's own menu
 */

export { StrAskToJoin } from './web/askToJoinElement';
export type { ChatConfig } from './web/chatConfig';
export { NostrChat } from './web/chatElement';
export { type ChatMessages, DEFAULT_CHAT_MESSAGES } from './chatMessages';
export { NostrChatList } from './web/listElement';
export { StrChatNew } from './web/newElement';
export { StrChatNotices } from './web/noticesElement';
export { NostrChatPanel } from './web/panelElement';
export {
  DEFAULT_SHARE_INTO_CHAT_MESSAGES,
  type ShareIntoChatMessages,
  shareIntoChat,
} from './web/shareIntoChat';
export { StrChatListDetails } from './web/listDetailsElement';
export { StrCommunityPreview } from './web/communityPreview';
