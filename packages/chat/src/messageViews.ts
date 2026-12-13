/**
 * Views of typed messages: an app's own element for its data, e.g. an offer or a form's answers.
 * Registered with `registerView` (`@stufftr/plugins/views`) and a `{ message: type }` target.
 */

import { viewForMessage } from '@stufftr/plugins/views';
import { typedContent } from './messages';
import type { ChatMessage, Conversation, MessageDraft, Result, SecurityLevel } from './types';

export interface MessageViewContext {
  message: ChatMessage;
  data: unknown;
  conversation: Conversation;
  level: SecurityLevel;
  pubkey: string;
  reply: (draft: MessageDraft) => Promise<Result<ChatMessage>>;
}

/** Makes the element that shows a message, e.g. an `HTMLElement` */
export type MessageView = (context: MessageViewContext) => unknown;

/**
 * The view of a typed message, registered as a view with a `message` target:
 * `registerView({ id: 'my-app/offer', target: { message: 'my-app/offer' }, render })`
 */
export const messageViewFor = (message: Pick<ChatMessage, 'tags'>): MessageView | undefined =>
  viewForMessage(typedContent(message)?.type ?? '')?.render as MessageView | undefined;
