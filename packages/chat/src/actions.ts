/**
 * Message actions: what an app can do with a message, without the chat knowing what it is (a
 * form, a flow step, another app). Outputs come back as messages through `reply`.
 */

import { type Action, actionsAt } from '@stufftr/plugins/actions';
import { typedContent } from './messages';
import { isAtLeast } from './security';
import type { ChatMessage, Conversation, MessageDraft, Result, SecurityLevel } from './types';

export interface MessageActionContext {
  message: ChatMessage;
  conversation: Conversation;
  level: SecurityLevel;
  /** The account's pubkey */
  pubkey: string;
  /** Sends a message into the chat, e.g. the action's result as a typed message */
  reply: (draft: MessageDraft) => Promise<Result<ChatMessage>>;
}

/**
 * An action offered in messages' menus: registered with `registerAction`
 * (`@stufftr/plugins/actions`) at the place `message-menu`
 */
export interface MessageAction extends Action {
  /** A later action with the same id replaces it */
  id: string;
  label: string;
  place: 'message-menu';
  /** Messages it applies to: a kind, a typed message's type, or a manifest's address */
  kinds?: readonly number[];
  types?: readonly string[];
  manifests?: readonly string[];
  /** The least secure chat it runs in; in others it isn't offered */
  minSecurity?: SecurityLevel;
  /**
   * Runs it. An element it returns is shown in a dialog inside the chat until the element fires
   * `close`.
   */
  run: (context: MessageActionContext) => unknown;
}

/** The actions for a message in a chat of this security level */
export function messageActionsFor(
  message: Pick<ChatMessage, 'kind' | 'tags'>,
  level: SecurityLevel
): MessageAction[] {
  const typed = typedContent(message);
  const matches = (a: MessageAction): boolean => {
    if (!a.kinds && !a.types && !a.manifests) return true;
    return (
      !!a.kinds?.includes(message.kind) ||
      (!!typed && !!a.types?.includes(typed.type)) ||
      (!!typed?.manifest && !!a.manifests?.includes(typed.manifest))
    );
  };
  return (actionsAt('message-menu') as MessageAction[]).filter(
    (a) => isAtLeast(level, a.minSecurity ?? 'public') && matches(a)
  );
}
