/** The chat's own part of each panel of `<str-chat-details>` */

import { ok } from '@stufftr/core/helpers/result';
import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import type { Chat } from '../chat';
import { higherTransports, lowerTransports } from '../chatDetails';
import { communityKey } from '../communities';
import { communityPicture, conversationName, conversationPicture } from '../people';
import { isWithPeople } from '../security';
import { type ChatSettings, isMuted } from '../settings';
import type { ChatTransport, Conversation } from '../types';
import { menuItems, menuItemView } from './chatMenu';
import type { DetailsTarget } from './details';
import type { StrChatDetails } from './detailsElement';
import {
  type DetailsRow,
  detailsRow,
  detailsTop,
  muteField,
  peopleSection,
  personRow,
  protocolSection,
} from './detailsParts';
import './infoElement';
import './personDetails';

/** The conversation as it is now, and what it goes over */
export interface Subject {
  chat: Chat;
  conversation: Conversation;
  transport: ChatTransport;
}

const people = (element: StrChatDetails, { chat, conversation, transport }: Subject) => {
  const canAdd =
    transport.capabilities.invite && isWithPeople(conversation) && !conversation.closed;
  return peopleSection(
    {
      chat,
      members: conversation.members,
      messages: element.messages,
      isAll: element._allPeople,
    },
    {
      person: (person) =>
        element._push({ panel: 'chat:person', conversation: conversation.id, person }),
      all: () => {
        element._allPeople = true;
      },
      add: canAdd
        ? () => {
            element._typing = 'people';
          }
        : undefined,
    }
  );
};

const ofCommunity = (element: StrChatDetails, subject: Subject): TemplateResult => {
  const { chat, conversation, transport } = subject;
  const { messages: m } = element;
  const key = communityKey(conversation) ?? conversation.id;
  const title = conversation.community?.title || m.community;
  return html`${detailsTop(title, communityPicture(conversation))} ${people(element, subject)}
    ${protocolSection(transport, m)}
    ${muteField(element._community, m, (change) => void chat.configure(key, change))}`;
};

/** What the menu's items and packages' ones lead to, in the panel */
const itemRows = (element: StrChatDetails, { chat, conversation }: Subject): DetailsRow[] => {
  const { messages: m, _settings: settings } = element;
  const after = conversation.disappearAfter ?? settings.disappearAfter ?? 0;
  return menuItems(element, chat, conversation, m).map((item) => {
    const label = item.label ?? item.id;
    return {
      label,
      value: item.id === 'disappearing' ? m.duration(after) : '',
      run: () =>
        void element._do(async () => {
          element._pushView(label, await menuItemView(item, chat, conversation, m));
          return ok(undefined);
        }),
    };
  });
};

const ofConversation = (element: StrChatDetails, subject: Subject): TemplateResult => {
  const { chat, conversation, transport } = subject;
  const { messages: m, _settings: settings } = element;
  const configure = (change: ChatSettings) => void chat.configure(conversation.id, change);
  const [lower] = lowerTransports(chat, transport.level, element);
  const [higher] = higherTransports(chat, transport.level);
  const other = higher ?? lower;
  const { community } = conversation;
  const toCommunity = () =>
    element._push({ panel: 'chat:community', conversation: conversation.id });
  const name = conversationName(conversation, chat.pubkey, m.you, {
    title: settings.title,
    nicknames: chat.nicknames(),
  });
  const rows: DetailsRow[] = [
    {
      label: m.renameChat,
      value: settings.title ?? '',
      run: () => {
        element._typing = 'name';
      },
    },
    ...(community
      ? [
          {
            label: m.community,
            value: community.title ?? '',
            run: toCommunity,
          },
        ]
      : []),
    ...itemRows(element, subject),
    {
      label: settings.archived ? m.unarchive : m.archive,
      run: () => configure({ archived: !settings.archived }),
    },
  ];
  return html`${detailsTop(name, conversationPicture(conversation, chat.pubkey), conversation.about)}
    ${people(element, subject)}
    ${protocolSection(
      transport,
      m,
      other
        ? detailsRow({
            label: higher ? m.switchUp : m.switchDown,
            run: () => element._switch(subject, other),
          })
        : nothing
    )}
    <div>
      ${muteField(settings, m, configure)}
      ${
        community && isMuted(element._community)
          ? detailsRow({ label: m.mutedWithCommunity, run: toCommunity })
          : nothing
      }
    </div>
    <div>${rows.map(detailsRow)}</div>`;
};

const ofMessage = (
  element: StrChatDetails,
  { chat, conversation, transport }: Subject,
  { entry }: DetailsTarget
) => {
  if (!entry) return nothing;
  const { messages: m } = element;
  const { pubkey: person } = entry.message;
  return html`${personRow(chat, person, m, () =>
    element._push({ panel: 'chat:person', conversation: conversation.id, person })
  )}
    <str-chat-info
      exportparts="button"
      .entry=${entry}
      .conversation=${conversation}
      .level=${transport.level}
      .messages=${m}
    ></str-chat-info>`;
};

const ofPerson = (element: StrChatDetails, { chat }: Subject, { person = '' }: DetailsTarget) =>
  html`${keyed(
    person,
    html`<str-chat-person
      .chat=${chat}
      .pubkey=${person}
      .messages=${element.messages}
      @chat-open-id=${(e: CustomEvent<string>) => {
        e.stopPropagation();
        element._tell('chat-open-id', e.detail);
        element._close();
      }}
    ></str-chat-person>`
  )}`;

export const ownDetails = (
  element: StrChatDetails,
  subject: Subject,
  target: DetailsTarget
): TemplateResult | typeof nothing => {
  switch (target.panel) {
    case 'chat:community':
      return ofCommunity(element, subject);
    case 'chat:conversation':
      return ofConversation(element, subject);
    case 'chat:message':
      return ofMessage(element, subject, target);
    case 'chat:person':
      return ofPerson(element, subject, target);
  }
};
