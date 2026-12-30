/**
 * A calendar event's items in its "⋯" menu (#1006), which run at once: "Download .ics", and
 * "Enhance with AI" (#509) where the card is `editable` and the app has AI fill
 * (`@stufftr/ai/web`): it opens the card's editor with AI fill over it. The event's author
 * publishes a new version, anyone else suggests the changes (an update comment).
 */

import { linkAddressOf } from '@stufftr/core/nostr/address';
import { type MenuAction, registerAction } from '@stufftr/plugins/actions';
import { hasComposerItem } from '@stufftr/web';
import { downloadEventIcs } from '../browser/downloadIcs';
import { isCalendarEventAddress } from '../rsvp';
import { DEFAULT_ICS_MESSAGES } from './icsMessages';

const AI_FILL = 'ai-fill';

/** The card the menu is on (`<str-post-card>`) */
interface EditableCard extends Element {
  editable: boolean;
  openEditor(item?: string, properties?: object): Promise<boolean>;
}

const cardOf = (menu: Element): EditableCard | undefined => {
  const root = menu.getRootNode();
  const host = root instanceof ShadowRoot ? root.host : undefined;
  return host?.localName === 'str-post-card' ? (host as EditableCard) : undefined;
};

const isCalendarEvent: NonNullable<MenuAction['offered']> = ({ event }) =>
  isCalendarEventAddress(linkAddressOf(event) ?? '');

registerAction<MenuAction>({
  id: 'event-enhance',
  place: 'event-menu',
  label: 'Enhance with AI',
  offered: ({ event, menu }) =>
    isCalendarEvent({ event, menu }) && !!cardOf(menu)?.editable && hasComposerItem(AI_FILL),
  run: ({ menu }) => cardOf(menu)?.openEditor(AI_FILL, { improve: true }),
});

registerAction<MenuAction>({
  id: 'event-ics',
  place: 'event-menu',
  label: DEFAULT_ICS_MESSAGES.menuItem,
  offered: isCalendarEvent,
  run: async ({ event }) => {
    const { failed, notFound } = DEFAULT_ICS_MESSAGES;
    const isSaved = await downloadEventIcs(linkAddressOf(event) ?? '');
    if (!isSaved) throw new Error(failed(notFound));
  },
});
