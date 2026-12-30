/**
 * The chats as an app's menu shows them (#718): plain data (`MenuEntry` of
 * `@stufftr/plugins/menu`), rows for chats, trees for communities with their channels and the
 * user's threads. No UI: the menu draws them.
 */

import type { MenuEntry, MenuEntryAction } from '@stufftr/plugins/menu';
import { QUICK_ACTIONS, type QuickAction } from './chatDetails';
import { chatEntryId } from './chatEntryTarget';
import type { ChatMessages } from './chatMessages';
import { type ChatListEntry, chatListEntries } from './communities';
import { withSamePeople } from './listFilter';
import { conversationName, conversationPicture, nameOf, previewText } from './people';
import { REQUESTS_ID } from './requests';
import { transportName } from './security';
import { type ChatSettings, isMuted, MUTE_CHOICES } from './settings';
import type { ConversationSummary } from './summary';
import { threadActions } from './threadActions';

export interface ChatEntriesContext {
  messages: ChatMessages;
  /** The user's pubkey */
  self: string;
  nicknames?: Readonly<Record<string, string>>;
  /** Settings of communities, by their id (`communityKey`) */
  communities?: ReadonlyMap<string, ChatSettings>;
  /** Whether a chat's last message is a file */
  isFile?: (summary: ConversationSummary) => boolean;
  /** `Chat.requests`, shown above the chats */
  requests?: readonly ConversationSummary[];
  /** Of `REQUESTS_ID` */
  requestsSettings?: ChatSettings;
}

const mutedBadge = (settings: ChatSettings) => (isMuted(settings) ? [{ text: '🔕' }] : []);

const muteAction = (settings: ChatSettings, m: ChatMessages): MenuEntryAction => ({
  id: 'mute',
  label: isMuted(settings) ? m.unmute : m.mute,
});

/** What a chat's or channel's "⋯" menu offers, in the list and in the open chat alike */
export function chatActions(settings: ChatSettings, m: ChatMessages): MenuEntryAction[] {
  const labels: Record<Exclude<QuickAction, 'mute'>, string> = {
    pin: settings.pinned ? m.unpin : m.pin,
    unread: m.markUnread,
    archive: settings.archived ? m.unarchive : m.archive,
  };
  return [
    ...QUICK_ACTIONS.map((id) =>
      id === 'mute' ? muteAction(settings, m) : { id, label: labels[id] }
    ),
    { id: 'search', label: m.searchChat },
    { id: 'details', label: m.showDetails },
  ];
}

/** The draft, or the last message */
function lastLine(summary: ConversationSummary, context: ChatEntriesContext): string {
  const { messages: m, self, isFile } = context;
  const { last, lastText, settings } = summary;
  if (settings.draft) return m.draft(previewText(settings.draft));
  const text = isFile?.(summary) ? m.file : previewText(lastText);
  return last?.pubkey === self && text ? `${m.you}: ${text}` : text;
}

const chatEntry = (
  summary: ConversationSummary,
  context: ChatEntriesContext,
  note?: string
): MenuEntry => {
  const { conversation, last, unread, settings, level } = summary;
  const { messages: m, self, nicknames } = context;
  const named = (names: Parameters<typeof conversationName>[3]) =>
    conversationName(conversation, self, m.you, names);
  return {
    id: conversation.id,
    label: named({ title: settings.title, nicknames }),
    ...(note ? { note } : {}),
    picture: conversationPicture(conversation, self) ?? '',
    detail: lastLine(summary, context),
    ...(last ? { time: last.created_at } : {}),
    about: `${transportName(conversation.transport, m)} · ${m.levels[level]}`,
    count: unread,
    ...(settings.unread && unread === 0 ? { marked: m.markedUnread } : {}),
    badges: [...(settings.pinned ? [{ text: '📌' }] : []), ...mutedBadge(settings)],
    pinned: !!settings.pinned,
    quiet: isMuted(settings),
    actions: chatActions(settings, m),
    // The own name of who has a nickname, and the whole last message
    search: `${named({})} ${summary.lastText}`,
  };
};

/** A channel, with the threads the user is in */
const channelEntry = (summary: ConversationSummary, context: ChatEntriesContext): MenuEntry => {
  const { conversation, settings, threads } = summary;
  const m = context.messages;
  return {
    ...chatEntry(summary, context),
    folded: !!settings.folded,
    children: threads.map((t) => {
      const { id: thread } = t.root.message;
      const choice = settings.threads?.[thread] ?? {};
      return {
        id: chatEntryId({ conversation: conversation.id, thread }),
        label: previewText(t.root.text) || m.thread,
        note: '💬',
        count: t.unread,
        quiet: !!choice.muted,
        badges: choice.muted ? [{ text: '🔕' }] : [],
        // The list has only threads the user is in
        actions: threadActions(choice, true, m),
      };
    }),
  };
};

const communityEntry = (
  tree: Extract<ChatListEntry, { type: 'tree' }>,
  context: ChatEntriesContext
): MenuEntry => {
  const m = context.messages;
  const settings = context.communities?.get(tree.id) ?? {};
  return {
    id: tree.id,
    label: tree.title,
    picture: tree.picture ?? '',
    group: true,
    folded: !!settings.folded,
    quiet: isMuted(settings),
    badges: mutedBadge(settings),
    actions: [muteAction(settings, m), { id: 'details', label: m.showDetails }],
    children: tree.chats.map((summary) => channelEntry(summary, context)),
  };
};

/** Muted for a time or for good, as in a chat's details, which requests don't have */
const requestsActions = (settings: ChatSettings, m: ChatMessages): MenuEntryAction[] =>
  isMuted(settings)
    ? [muteAction(settings, m)]
    : [
        ...MUTE_CHOICES.map((time) => ({
          id: `mute ${time}`,
          label: m.muteFor(m.duration(time)),
        })),
        { id: 'mute', label: m.muteForever },
      ];

/** What people the user doesn't know want, folded unless the user opened it; none: no entry */
function requestsEntry(
  requests: readonly ConversationSummary[],
  context: ChatEntriesContext
): MenuEntry[] {
  if (requests.length === 0) return [];
  const { messages: m, nicknames, requestsSettings: settings = { muted: true } } = context;
  const quiet = isMuted(settings);
  const newestFirst = [...requests].sort(
    (a, b) => (b.last?.created_at ?? 0) - (a.last?.created_at ?? 0)
  );
  return [
    {
      id: REQUESTS_ID,
      label: m.requests(requests.length),
      group: true,
      folded: settings.folded ?? true,
      quiet,
      badges: mutedBadge(settings),
      actions: requestsActions(settings, m),
      children: newestFirst.map((summary) => {
        const { actions: _, ...entry } = chatEntry(summary, context);
        const { invitedBy } = summary.conversation;
        return {
          ...entry,
          quiet,
          ...(invitedBy ? { note: m.invitation(nameOf(invitedBy, nicknames)) } : {}),
        };
      }),
    },
  ];
}

/** The entries of `list`, the newest first; a community stands where the newest of its chats does */
export function chatEntries(
  list: readonly ConversationSummary[],
  context: ChatEntriesContext
): MenuEntry[] {
  const m = context.messages;
  const newestFirst = [...list].sort(
    (a, b) => (b.last?.created_at ?? 0) - (a.last?.created_at ?? 0)
  );
  // The same people have another chat too: its transport tells them apart
  const same = withSamePeople(list);
  const chats = chatListEntries(newestFirst).map((entry) => {
    if (entry.type === 'tree') return communityEntry(entry, context);
    const { id, transport } = entry.summary.conversation;
    const note = same.has(id) ? (m.transports[transport] ?? transport) : undefined;
    return chatEntry(entry.summary, context, note);
  });
  return [...requestsEntry(context.requests ?? [], context), ...chats];
}
