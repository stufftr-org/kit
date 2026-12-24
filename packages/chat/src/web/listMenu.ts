/** The "⋯" menu of a chat in the list: it acts on the chat without opening it */

import '@stufftr/ui/web/menu-button';
import { html } from 'lit';
import { QUICK_ACTIONS, type QuickAction } from '../chatDetails';
import type { ChatMessages } from '../chatMessages';
import { type ChatSettings, isMuted } from '../settings';

export type ListAction = QuickAction | 'details';

export const listActions = (
  settings: ChatSettings,
  m: ChatMessages
): Array<{ id: ListAction; label: string }> => {
  const labels: Record<QuickAction, string> = {
    pin: settings.pinned ? m.unpin : m.pin,
    mute: isMuted(settings) ? m.unmute : m.mute,
    unread: m.markUnread,
    archive: settings.archived ? m.unarchive : m.archive,
  };
  return [
    ...QUICK_ACTIONS.map((id) => ({ id, label: labels[id] })),
    { id: 'details', label: m.showDetails },
  ];
};

export const listMenu = (
  settings: ChatSettings,
  m: ChatMessages,
  act: (action: ListAction) => void
) => html`<str-menu-button
  label=${m.chatMenu}
  .items=${listActions(settings, m)}
  @str-select=${(e: CustomEvent<{ selected: ListAction }>) => act(e.detail.selected)}
></str-menu-button>`;
