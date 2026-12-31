/**
 * The user's chats as the entries of an app's menu (`MenuSource` of `@stufftr/plugins/menu`):
 * follows the chat the app gives, else the one of whoever is signed in on the page
 */

import { peopleSearch } from '@stufftr/plugin-profile';
import type { MenuEntry, MenuManifest, MenuSource } from '@stufftr/plugins/menu';
import { fetchProfiles, onKnownPublicKeyChange } from '@stufftr/signer';
import type { Chat } from '../chat';
import { isQuickAction, quickChange } from '../chatDetails';
import { chatEntries } from '../chatEntries';
import { chatEntryTarget } from '../chatEntryTarget';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { communityKey } from '../communities';
import { type ChatFilter, matchesFilter, parseChatFilter } from '../listFilter';
import { chatPeople } from '../people';
import { REQUESTS_ID } from '../requests';
import { now } from '../rumor';
import type { ChatSettings } from '../settings';
import type { ConversationSummary } from '../summary';
import { threadChange } from '../threadActions';
import { onPageChatChange } from './chats';
import { openGroupSpace } from './groupSpaces';
import { chatManifestsOf, onHistorySync } from './history';
import { signedInChat } from './signedInChat';

/** What an app sets for the chats in its menu */
export interface ChatMenuProps {
  chat?: Chat;
  messages?: Partial<ChatMessages>;
  /** `nip17,unread`, or an object (`ChatFilter`) */
  filter?: string | ChatFilter;
  /** What "New chat" can start; `none` leaves out the hint that there is one */
  create?: string;
}

interface Loaded {
  summaries: readonly ConversationSummary[];
  requests: readonly ConversationSummary[];
  requestsSettings: ChatSettings;
  /** By `communityKey` */
  communities: ReadonlyMap<string, ChatSettings>;
}

const NOTHING: Loaded = {
  summaries: [],
  requests: [],
  requestsSettings: {},
  communities: new Map(),
};

async function load(chat: Chat): Promise<Loaded> {
  const [summaries, requests] = await Promise.all([chat.list(), chat.requests()]);
  const keys = new Set(summaries.flatMap((s) => communityKey(s.conversation) ?? []));
  const kept = await Promise.all(
    [...keys].map(async (key) => [key, await chat.settings(key)] as const)
  );
  const requestsSettings = await chat.settings(REQUESTS_ID);
  return { summaries, requests, requestsSettings, communities: new Map(kept) };
}

const holds = (entries: readonly MenuEntry[], id: string): boolean =>
  entries.some((entry) => entry.id === id || holds(entry.children ?? [], id));

export function chatMenuSource(): MenuSource {
  const listeners = new Set<() => void>();
  let props: ChatMenuProps = {};
  let chat: Chat | undefined;
  let isReady = false;
  let isSignedOut = false;
  let isStopped = false;
  let loaded = NOTHING;
  let entries: readonly MenuEntry[] = [];
  let manifests: readonly MenuManifest[] = [];
  let loads = 0;
  /** The load the entries are of */
  let shown = 0;
  let unfollow: (() => void) | undefined;

  const messages = (): ChatMessages => ({ ...DEFAULT_CHAT_MESSAGES, ...props.messages });

  const changed = () => {
    const { filter = '' } = props;
    const wanted = typeof filter === 'string' ? parseChatFilter(filter) : filter;
    entries = chat
      ? chatEntries(
          loaded.summaries.filter((s) => matchesFilter(s, wanted)),
          {
            messages: messages(),
            self: chat.pubkey,
            nicknames: chat.nicknames(),
            communities: loaded.communities,
            requests: loaded.requests.filter((s) => matchesFilter(s, wanted)),
            requestsSettings: loaded.requestsSettings,
            isFile: ({ last, lastText }) =>
              !!last && !lastText && (chat?.attachments(last).length ?? 0) > 0,
          }
        )
      : [];
    for (const listener of [...listeners]) listener();
  };

  /** The groups' manifests; the space of a group with one opens, so the manifest runs in it */
  const readManifests = async () => {
    const of = chat;
    const known = of && chatManifestsOf(of.pubkey);
    const found = loaded.summaries.flatMap(({ conversation: { id } }) => {
      const src = known?.manifest(id);
      return src ? [{ entry: id, src }] : [];
    });
    const next = await Promise.all(
      found.map(async (manifest): Promise<MenuManifest> => {
        const space =
          of && (await openGroupSpace(of, manifest.entry, messages().you).catch(() => undefined));
        return { ...manifest, ...(space ? { space: space.id() } : {}) };
      })
    );
    if (of !== chat || JSON.stringify(next) === JSON.stringify(manifests)) return;
    manifests = next;
    for (const listener of [...listeners]) listener();
  };

  const reload = async () => {
    const of = chat;
    if (!of) return;
    loads += 1;
    const own = loads;
    const next = await load(of);
    // A later load is done already. One that still runs is no reason to wait: more may follow it
    if (own < shown || of !== chat) return;
    shown = own;
    loaded = next;
    changed();
    void readManifests();
    const people = [...next.summaries, ...next.requests].flatMap((s) =>
      s.conversation.members.slice(0, 8)
    );
    if ((await fetchProfiles(people)).size > 0 && of === chat) changed();
  };

  const connect = async () => {
    const next = props.chat ?? (await signedInChat(() => isSignedOut));
    if (isStopped || (props.chat && props.chat !== next)) return;
    const isFirst = !isReady;
    isReady = true;
    if (next === chat) {
      if (isFirst) changed();
      return;
    }
    unfollow?.();
    chat = next;
    loaded = NOTHING;
    manifests = [];
    unfollow = chat?.subscribe(() => void reload());
    changed();
    void reload();
  };

  const stopManifests = onHistorySync(() => void readManifests());
  const stopShown = onPageChatChange(() => void connect());
  const stopFollowing = onKnownPublicKeyChange((pubkey) => {
    isSignedOut = !pubkey;
    void connect();
  });

  return {
    set: (next) => {
      const before = props;
      props = next as ChatMenuProps;
      if (!isReady || before.chat !== props.chat) void connect();
      const isSame = (['messages', 'filter', 'create'] as const).every(
        (key) => before[key] === props[key]
      );
      if (!isSame) queueMicrotask(changed);
    },
    entries: () => entries,
    manifests: () => manifests,
    empty: () => {
      const m = messages();
      if (!isReady) return [m.loading];
      if (!chat) return [m.signInHint];
      return props.create === 'none' ? [m.noChats] : [m.noChats, m.noChatsHint];
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    open: (id) => {
      const { conversation, thread } = chatEntryTarget(id);
      void chat?.markRead(conversation, thread);
    },
    act: (id, action) => {
      const of = chat;
      const { conversation, thread } = chatEntryTarget(id);
      if (!of || action === 'details' || action === 'search') return false;
      const [, time] = /^mute (\d+)$/.exec(action) ?? [];
      if (time) {
        void of.configure(id, { mutedUntil: now() + Number(time) });
        return true;
      }
      void of.settings(conversation).then((settings) => {
        if (thread) {
          const change = threadChange(action, settings.threads?.[thread] ?? {}, now());
          if (change) void of.configure(conversation, { threads: { [thread]: change } });
        } else if (isQuickAction(action)) void of.configure(id, quickChange(action, settings));
      });
      return true;
    },
    fold: (id, folded) => void chat?.configure(id, { folded }),
    starts: () => messages().newOther,
    search: () => {
      if (!chat || props.create === 'none') return undefined;
      const m = messages();
      const self = chat.pubkey;
      return peopleSearch({
        known: chatPeople(
          loaded.summaries.map((s) => s.conversation),
          self
        ),
        label: m.people,
        knownLabel: m.inYourChats,
        self,
      });
    },
    // A thread the user isn't in has no entry: its chat is marked
    markedFor: (item) => (holds(entries, item) ? item : chatEntryTarget(item).conversation),
    stop: () => {
      isStopped = true;
      stopFollowing();
      stopManifests();
      stopShown();
      unfollow?.();
      listeners.clear();
    },
  };
}
