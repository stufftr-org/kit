/**
 * The chat's panels ("Details" in every ⋯ menu): of a community, a chat or channel, a message and a
 * person. A package registers its own rows and sections in them with `registerAction`
 * (`@stufftr/plugins/actions`), e.g. what an admin can do: the chat itself doesn't know that.
 */

import { type Action, actionsAt } from '@stufftr/plugins/actions';
import type { Chat } from './chat';
import type { ChatMessage, Conversation, Result } from './types';
import type { ChatMessages } from './web/chatMessages';

/** What a section is about */
export interface PanelContext {
  chat: Chat;
  /** The chat it is about; in a community's panel, one of its channels */
  conversation: Conversation;
  /** `chat:message` */
  message?: ChatMessage;
  /** `chat:person`: their pubkey */
  person?: string;
  messages: ChatMessages;
}

export type ChatPanel = 'chat:community' | 'chat:conversation' | 'chat:message' | 'chat:person';

interface Section extends Action {
  place: ChatPanel;
  label: string;
  /**
   * Asked again whenever the chat changes, e.g. the user got a role. Without it: always there. It
   * only hides: `run`, and what an element does, check the user's rights again and return an error
   */
  isShown?: (context: PanelContext) => boolean;
}

/** An element of the package's own, under its label. It gets `.context`, again when the chat changes */
export interface PanelView extends Section {
  tagName: string;
}

/** A row the chat draws, so all look the same; those with `isDanger` come last, in red */
export interface PanelRow extends Section {
  /** The panel shows its error */
  run: (context: PanelContext) => Promise<Result<void>>;
  isDanger?: boolean;
  /** Asked first */
  confirm?: string;
}

export type PanelSection = PanelView | PanelRow;

export const isPanelRow = (section: PanelSection): section is PanelRow => !section.tagName;

/** What packages show in a panel now, in the order they registered */
export const sectionsOf = (panel: ChatPanel, context: PanelContext): PanelSection[] =>
  (actionsAt(panel) as PanelSection[]).filter((section) => section.isShown?.(context) ?? true);
