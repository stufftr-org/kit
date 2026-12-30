/**
 * The chat of one account: its transports, conversations and messages as one list. No UI and no
 * DOM: `/web`, React or an app's own UI build on it.
 */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import {
  createOutbox,
  memorySettings,
  memoryStorage,
  type Outbox,
  type SettingsStore,
} from '@stufftr/local';
import { mayRemove } from './chatDetails';
import { communityKey } from './communities';
import { CLOSED, createDelivery } from './delivery';
import { type Disappearing, expirationTags, isExpired } from './disappearing';
import { type ChatDrafts, chatDrafts } from './drafts';
import { createInbox, type InboxOptions } from './inbox';
import { createKeptMessages } from './keptMessages';
import { keptSettings } from './keptSettings';
import { rereadStore } from './rereadStore';
import { draftToRumor, now } from './rumor';
import {
  chooseTransport,
  type SecurityPolicy,
  startsWithPeople,
  type TransportChoice,
  type TransportOption,
} from './security';
import {
  type ChatSettings,
  clearChatSettings,
  defaultTransport,
  setDefaultTransport,
} from './settings';
import { type ChatStore, memoryChatStore } from './store';
import { type ConversationSummary, sortSummaries, summarize } from './summary';
import { threadOf } from './threadTags';
import { MS_TAG } from './timeline';
import type {
  Attachment,
  ChatFile,
  ChatMessage,
  ChatSigner,
  ChatTransport,
  ClosedConversation,
  CommunityPreview,
  Conversation,
  DeviceLinks,
  MessageDraft,
  NewConversation,
  PreparedFile,
  Removals,
  TabUse,
  TransportId,
  TransportSession,
} from './types';

export interface ChatOptions {
  signer: ChatSigner;
  transports: readonly ChatTransport[];
  /** Where messages are kept (default: in memory) */
  store?: ChatStore;
  /** Read markers and choices (default: in memory) */
  settings?: SettingsStore;
  /** Where drafts are kept, as posts' are (default: in memory) */
  outbox?: Outbox;
  inbox?: InboxOptions;
  /** Transports wait for it before they publish what makes this device known (`TransportContext`) */
  ready?: Promise<unknown>;
}

/** What changed: one conversation, or (undefined) the whole list */
export type ChatListener = (change: { conversation?: string; message?: ChatMessage }) => void;

export interface Chat {
  readonly pubkey: string;
  readonly signer: ChatSigner;
  readonly transports: readonly ChatTransport[];
  /** Every conversation, pinned ones first, then by the last message */
  list: () => Promise<ConversationSummary[]>;
  conversation: (id: string) => Conversation | undefined;
  messages: (id: string) => readonly ChatMessage[];
  /** How a private chat with these people would be sent; the user may have to decide */
  choose: (members: readonly string[], policy?: SecurityPolicy) => Promise<TransportChoice>;
  /** The user's default for new private chats: `auto` (the most secure) or a transport */
  defaultTransport: () => Promise<TransportId | 'auto'>;
  setDefaultTransport: (transport: TransportId | 'auto') => Promise<void>;
  create: (transport: TransportId, input: NewConversation) => Promise<Result<Conversation>>;
  /** Opens a conversation by its transport and target, e.g. a public channel */
  open: (
    transport: TransportId,
    target: string,
    relays?: readonly string[]
  ) => Promise<Result<Conversation>>;
  /** What an invite link leads to, before the user joins (`open`); `relays`: read only from these */
  preview: (
    transport: TransportId,
    target: string,
    relays?: readonly string[]
  ) => Promise<Result<CommunityPreview>>;
  /** Reads a public conversation while it's shown */
  watch: (id: string) => () => void;
  send: (id: string, draft: MessageDraft) => Promise<Result<ChatMessage>>;
  /** Sends a message that failed again */
  retry: (id: string, message: ChatMessage) => Promise<Result<ChatMessage>>;
  /** Encrypts a file (in private chats) for uploading; `toMessage(url)` is then its message */
  prepareFile: (id: string, file: ChatFile) => Promise<Result<PreparedFile>>;
  attachments: (message: ChatMessage) => readonly Attachment[];
  /** A message's file, decrypted from what its URL returned */
  openFile: (message: ChatMessage, data: Uint8Array) => Promise<Result<Uint8Array>>;
  /** A secret the chat's current members share (Marmot), e.g. for a private store's key */
  exportSecret: (id: string, label: string) => Promise<Result<Uint8Array>>;
  invite: (id: string, pubkey: string) => Promise<Result<void>>;
  /** Those of these people `invite` can add now: the others' apps can't use this kind of chat yet */
  canInvite: (id: string, pubkeys: readonly string[]) => Promise<readonly string[]>;
  /** Takes a person out of a group, for its admins */
  remove: (id: string, pubkey: string) => Promise<Result<void>>;
  /** Whether others can add the user to a private group now; does what is missing for it */
  canBeAdded: () => Promise<boolean>;
  leave: (id: string) => Promise<Result<void>>;
  /**
   * Deletes a `closed` chat from this device: a deleted channel alone; when the user was removed
   * from its community, with the other channels that are closed
   */
  deleteClosed: (id: string) => Promise<void>;
  /** How the chat's messages disappear, and whether the user may change it */
  disappearing: (id: string) => Promise<Disappearing | undefined>;
  /** Messages disappear this long after they were sent (s); 0 turns it off */
  setDisappearing: (id: string, seconds: number) => Promise<Result<void>>;
  /** With `thread` (its first message's id): only that thread's replies */
  markRead: (id: string, thread?: string) => Promise<void>;
  settings: (id: string) => Promise<ChatSettings>;
  configure: (id: string, change: ChatSettings) => Promise<void>;
  /** A draft as the outbox keeps it, a thread's with `thread` */
  draftItem: ChatDrafts['item'];
  /** Personal nicknames for contacts (pubkey -> name), on all the user's devices unless they chose otherwise */
  nicknames: () => Readonly<Record<string, string>>;
  setNickname: (target: string, name: string) => Promise<void>;
  /** Messages the signer hasn't decrypted yet (the user said no, or wasn't asked) */
  locked: () => number;
  unlock: () => Promise<void>;
  /** Adding the account's devices to chats that are on each device (Marmot) */
  readonly devices: DeviceLinks | undefined;
  /** Whether this tab or another one uses a transport's chats; undefined: each tab can */
  tab: (transport: TransportId) => TabUse | undefined;
  /** Communities a moderator removed the user from, until they close the notice */
  readonly removals: Removals;
  /** Adds messages kept elsewhere (a shared history, the user's sync), without notifying */
  restore: (messages: readonly ChatMessage[]) => void;
  /**
   * Removes the account's chats from this device, and this device from them; then it's stopped.
   * With `save`, the device's keys go there instead, for `unpack` on one other device; when that
   * fails, everything stays here.
   */
  forget: (save?: (device: string) => Promise<boolean>) => Promise<Result<void>>;
  /** Takes over the keys of a device that was saved */
  unpack: (device: string) => Promise<Result<void>>;
  subscribe: (listener: ChatListener) => () => void;
  stop: () => void;
}

/** How often messages whose time is up are removed (ms) */
const SWEEP_MS = 30_000;

export async function createChat(options: ChatOptions): Promise<Chat> {
  const { signer, transports } = options;
  const store = options.store ?? memoryChatStore();
  const settings = options.settings ?? memorySettings();
  const pubkey = await signer.getPublicKey();
  const drafts = chatDrafts(options.outbox ?? createOutbox(memoryStorage()), pubkey);
  const conversations = new Map((await store.conversations()).map((c) => [c.id, c]));
  const listeners = new Set<ChatListener>();
  const sessions = new Map<TransportId, TransportSession>();

  const notify: ChatListener = (change) => {
    for (const listener of listeners) listener(change);
  };
  const own = await keptSettings({
    store: settings,
    pubkey,
    drafts,
    changed: (conversation) => notify(conversation ? { conversation } : {}),
  });
  const { all: messages, keep, hidden, forget } = createKeptMessages(store);
  for (const message of await store.messages()) {
    const { kept } = keep(message);
    if (kept !== message) void store.putMessage(kept);
  }

  const addConversation = (conversation: Conversation | ClosedConversation): void => {
    const before = conversations.get(conversation.id);
    // Never on this device, or the user deleted it: there is nothing left to read
    if (!before && conversation.closed) return;
    // A message names no title: what is known about the chat stays
    const next = { ...before, ...conversation } as Conversation;
    if (JSON.stringify(before) === JSON.stringify(next)) return;
    conversations.set(next.id, next);
    void store.putConversation(next);
    notify({ conversation: next.id });
    if (next.disappearAfter !== before?.disappearAfter) sweep();
  };
  const expired = (message: ChatMessage): boolean =>
    isExpired(message, conversations.get(message.conversation), now());
  const addMessage = (message: ChatMessage): void => {
    if (expired(message)) return;
    const { kept, isNew } = keep(message);
    void store.putMessage(kept);
    notify({ conversation: message.conversation, ...(isNew ? { message: kept } : {}) });
  };

  const drop = async (id: string): Promise<void> => {
    conversations.delete(id);
    forget(id);
    await store.removeConversation(id);
    notify({});
  };

  const transportOf = (id: TransportId) => transports.find((t) => t.id === id);
  const of = (id: string) => {
    const conversation = conversations.get(id);
    const session = conversation && sessions.get(conversation.transport);
    const transport = conversation && transportOf(conversation.transport);
    return conversation && session && transport ? { conversation, session, transport } : undefined;
  };
  const NOT_FOUND = 'This chat is not open';

  type Open = NonNullable<ReturnType<typeof of>>;
  const attempt = async <T>(id: string, run: (at: Open) => Promise<T>): Promise<Result<T>> => {
    const at = of(id);
    if (!at) return fail(NOT_FOUND);
    return run(at).then(ok, (error: unknown) =>
      fail(error instanceof Error ? error : String(error))
    );
  };

  const { deliver, current } = createDelivery({
    open: (id) => {
      const at = of(id);
      if (!at) return fail(NOT_FOUND);
      const { closed } = at.conversation;
      return closed ? fail(CLOSED[closed]) : ok(at);
    },
    add: addMessage,
    remove: ({ conversation, id }) => {
      messages.get(conversation)?.delete(id);
      void store.removeMessage(conversation, id);
    },
  });

  const inbox = createInbox({
    ...options.inbox,
    signer,
    pubkey,
    store,
    onLocked: () => notify({}),
  });
  const connected = await Promise.allSettled(
    transports.map(async (transport) => {
      const session = await transport.connect({
        signer,
        pubkey,
        inbox,
        markKnown: store.markKnown,
        ...(options.ready ? { ready: options.ready } : {}),
        onMessage: addMessage,
        onConversation: addConversation,
        onHidden: (...which) => hidden(...which).forEach(addMessage),
        onLeft: (id) => void drop(id),
        onChange: () => notify({}),
        reread: () =>
          rereadStore(store, transport.id, { conversations, addConversation, keep, drop, notify }),
      });
      sessions.set(transport.id, session);
    })
  );
  inbox.start();
  const failures = connected.flatMap((c) => (c.status === 'rejected' ? [c.reason as Error] : []));
  if (transports.length > 0 && failures.length === transports.length) throw failures[0];

  const summary = async (conversation: Conversation): Promise<ConversationSummary> => {
    const transport = transportOf(conversation.transport);
    return summarize({
      conversation,
      level: transport?.level ?? 'public',
      hasThreads: !!transport?.capabilities.threads,
      messages: [...(messages.get(conversation.id)?.values() ?? [])],
      settings: await own.read(conversation.id),
      pubkey,
    });
  };

  const started = async (
    transport: TransportId,
    run: (session: TransportSession) => Promise<Result<Conversation>>
  ): Promise<Result<Conversation>> => {
    const session = sessions.get(transport);
    if (!session) return fail(`The ${transport} transport isn't available`);
    const result = await run(session);
    if (result.success) addConversation(result.data);
    return result;
  };
  /** Removes the messages whose time is up, here and in the store (hoisted: chats may change it first) */
  function sweep(): void {
    for (const [id, of] of messages) {
      const gone = [...of.values()].filter(expired);
      for (const message of gone) {
        of.delete(message.id);
        void store.removeMessage(id, message.id);
      }
      if (gone.length > 0) notify({ conversation: id });
    }
  }
  sweep();
  const sweeping = setInterval(sweep, SWEEP_MS);

  const stop = (): void => {
    clearInterval(sweeping);
    own.stop();
    for (const session of sessions.values()) session.stop();
    inbox.stop();
    listeners.clear();
  };

  return {
    pubkey,
    signer,
    transports,
    list: async () => sortSummaries(await Promise.all([...conversations.values()].map(summary))),
    conversation: (id) => conversations.get(id),
    messages: (id) => [...(messages.get(id)?.values() ?? [])],
    choose: async (members, policy) => {
      const options = await Promise.all(
        transports
          .filter((t) => startsWithPeople(t) && sessions.has(t.id))
          .map(async (t): Promise<TransportOption> => {
            const reached = (await sessions.get(t.id)?.reaches?.(members)) ?? members;
            const missing = members.filter((m) => !reached.includes(m));
            return { id: t.id, level: t.level, missing };
          })
      );
      const preferred = policy?.preferred ?? (await defaultTransport(settings, pubkey));
      return chooseTransport(options, { ...policy, preferred });
    },
    defaultTransport: () => defaultTransport(settings, pubkey),
    setDefaultTransport: async (transport) => {
      await setDefaultTransport(settings, pubkey, transport);
      notify({});
    },
    create: (transport, input) => started(transport, (session) => session.create(input)),
    open: (transport, target, relays) =>
      started(transport, (session) => session.open(target, relays)),
    preview: async (transport, target, relays) =>
      (await sessions.get(transport)?.preview?.(target, relays)) ?? ok({ title: '' }),
    watch: (id) => {
      const at = of(id);
      return at?.session.watch?.(at.conversation) ?? (() => {});
    },
    send: async (id, draft) => {
      const at = of(id);
      if (!at) return fail(NOT_FOUND);
      const { conversation, transport } = at;
      const kind = draft.kind ?? transport.textKind;
      const after =
        transport.capabilities.disappearing === 'message'
          ? (await own.read(id)).disappearAfter
          : undefined;
      const tags = [
        ...transport.tagsFor(conversation, pubkey, kind),
        ...current(draft.tags ?? []),
        ...expirationTags(after, now()),
        [MS_TAG, String(Date.now() % 1000)],
      ];
      const rumor = draftToRumor({ ...draft, tags }, pubkey, transport.textKind);
      return deliver(id, { ...rumor, conversation: id });
    },
    retry: deliver,
    prepareFile: (id, file) =>
      attempt(id, ({ session, conversation }) => session.files.prepare(conversation, file)),
    attachments: (message) => of(message.conversation)?.session.files.attachments(message) ?? [],
    openFile: (message, data) =>
      attempt(message.conversation, ({ session, conversation }) =>
        session.files.open(conversation, message, data)
      ),
    exportSecret: async (id, label) => {
      const at = of(id);
      return (
        (await at?.session.exportSecret?.(at.conversation, label)) ??
        fail("This chat's members share no secret")
      );
    },
    invite: async (id, member) => {
      const at = of(id);
      return (await at?.session.invite?.(at.conversation, member)) ?? fail("Can't add people here");
    },
    canInvite: async (id, people) => (await of(id)?.session.reaches?.(people)) ?? people,
    remove: async (id, member) => {
      const at = of(id);
      const mayRemoveHere = at && mayRemove({ ...at, pubkey }, member);
      const removed = mayRemoveHere && (await at.session.remove?.(at.conversation, member));
      return removed || fail("You can't remove this person");
    },
    canBeAdded: async () => {
      const ready = [...sessions.values()].map((s) => s.canBeAdded?.().catch(() => false) ?? false);
      return (await Promise.all(ready)).includes(true);
    },
    leave: async (id) => {
      const at = of(id);
      const left = (await at?.session.leave?.(at.conversation)) ?? ok(undefined);
      if (!left.success) return left;
      await drop(id);
      return left;
    },
    deleteClosed: async (id) => {
      const closed = conversations.get(id);
      const key = closed?.closed === 'removed' && communityKey(closed);
      const gone = [...conversations.values()].filter(
        (c) => c.closed && (c.id === id || (key && communityKey(c) === key))
      );
      for (const c of gone) {
        await sessions.get(c.transport)?.deleteClosed?.(c);
        await drop(c.id);
      }
    },
    disappearing: async (id) => {
      const at = of(id);
      const scope = at?.transport.capabilities.disappearing;
      if (!at || !scope) return undefined;
      if (scope === 'message') {
        const after = (await own.read(id)).disappearAfter;
        return { ...(after ? { after } : {}), scope, canChange: true };
      }
      const { disappearAfter: after, admins } = at.conversation;
      return { ...(after ? { after } : {}), scope, canChange: admins?.includes(pubkey) ?? false };
    },
    setDisappearing: async (id, seconds) => {
      const at = of(id);
      const scope = at?.transport.capabilities.disappearing;
      if (!at || !scope) return fail("Messages here can't disappear");
      if (scope === 'message') {
        await own.configure(id, { disappearAfter: seconds });
        return ok(undefined);
      }
      const set = await at.session.setDisappearing?.(at.conversation, seconds);
      return set ?? fail("Messages here can't disappear");
    },
    markRead: (id, thread) => {
      const read = [...(messages.get(id)?.values() ?? [])].filter((m) => threadOf(m) === thread);
      const readAt = Math.min(Math.max(0, ...read.map((m) => m.created_at)), now());
      return own.configure(
        id,
        thread ? { threads: { [thread]: { readAt } } } : { readAt, unread: false }
      );
    },
    settings: own.read,
    configure: own.configure,
    draftItem: drafts.item,
    nicknames: own.nicknames,
    setNickname: own.setNickname,
    locked: inbox.locked,
    unlock: inbox.unlock,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    tab: (transport) => sessions.get(transport)?.tab,
    devices: [...sessions.values()].find((session) => session.devices)?.devices,
    removals: {
      list: () => [...sessions.values()].flatMap((s) => s.removals?.list() ?? []),
      dismiss: (community) => {
        for (const session of sessions.values()) session.removals?.dismiss(community);
      },
    },
    restore: (restored) => {
      const added = restored.filter((m) => !messages.get(m.conversation)?.has(m.id) && !expired(m));
      for (const message of added) {
        void store.putMessage(keep(message).kept);
      }
      for (const id of new Set(added.map((m) => m.conversation))) notify({ conversation: id });
    },
    forget: async (save) => {
      inbox.stop();
      const all = [...sessions.values()];
      if (save) {
        const device = await all
          .find((s) => s.pack)
          ?.pack?.()
          .catch(() => undefined);
        if (device === undefined || !(await save(device).catch(() => false))) {
          stop();
          return fail("Your chats couldn't be saved. They are still in this browser.");
        }
      }
      await Promise.allSettled(all.map(async (s) => s.forget?.(!!save)));
      stop();
      await store.clear();
      await clearChatSettings(settings, pubkey);
      await drafts.clear();
      return ok(undefined);
    },
    unpack: async (device) =>
      (await [...sessions.values()].find((s) => s.unpack)?.unpack?.(device)) ??
      fail('No chats here are kept on each device'),
    stop,
  };
}
