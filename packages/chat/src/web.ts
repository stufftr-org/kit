/**
 * @stufftr/chat/web - The chat's elements: <str-chat> (one conversation),
 * <str-chat-list> and <str-chat-panel> (both together); <str-chat-rows>, <str-chat-new> and
 * <str-chat-notices>: the list's parts, for an app's own menu
 */

export type { ChatConfig } from './web/chatConfig';
export { NostrChat } from './web/chatElement';
export { type ChatMessages, DEFAULT_CHAT_MESSAGES } from './chatMessages';
export { NostrChatList } from './web/listElement';
export { StrChatNew } from './web/newElement';
export { StrChatNotices } from './web/noticesElement';
export { NostrChatPanel } from './web/panelElement';
export { StrChatRows } from './web/rowsElement';
export { StrCommunityPreview } from './web/communityPreview';
