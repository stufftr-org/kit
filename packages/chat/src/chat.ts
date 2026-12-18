/**
 * The chat of one account: its transports, conversations and messages as one list. No UI and no
 * DOM: `/web`, React or an app's own UI build on it.
 */

import { fail, memorySettings, ok, type Result, type SettingsStore } from '@stufftr/local';
import { type Disappearing, expirationTags, isExpired } from './disappearing';
import { createInbox, type InboxOptions } from './inbox';
import { isShownMessage } from './messages';
import { countUnread, createReadMarkTracker, type ReadMark } from './readMark';
import { draftToRumor, now } from './rumor';
import {
  chooseTransport,
  type SecurityPolicy,
  type TransportChoice,
  type TransportOption,
} from './security';
import {
  type ChatSettings,
  chatSettings,
  clearChatSettings,
  defaultTransport,
  nicknames,
  setDefaultTransport,
  setNickname,
  updateChatSettings,
} from './settings';
import { type ChatStore, memoryChatStore } from './store';
import { MS_TAG, timeline } from './timeline';
import type {
  Attachment,
  ChatFile,
  ChatMessage,
  ChatSigner,
  ChatTransport,
  Conversation,
  DeviceLinks,
  MessageDraft,
  NewConversation,
  PreparedFile,
  SecurityLevel,
  TransportId,
  TransportSession,
} from './types';

export interface ChatOptions {
  signer: ChatSigner;
  transports: readonly ChatTransport[];
  /** Where messages are kept (default: in memory) */
  store?: ChatStore;
  /** Read markers, drafts and choices (default: in memory) */
  settings?: SettingsStore;
  inbox?: InboxOptions;
  /** Transports wait for it before they publish what makes this device known (`TransportContext`) */
  ready?: Promise<unknown>;
}

/** A row of the chat list */
export interface ConversationSummary {
  conversation: Conversation;
  level: SecurityLevel;
  settings: ChatSettings;
  last?: ChatMessage;
  /** The last message's text as shown (edited, or empty when deleted) */
  lastText: string;
  unread: number;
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
  leave: (id: string) => Promise<Result<void>>;
  /** How the chat's messages disappear, and whether the user may change it */
  disappearing: (id: string) => Promise<Disappearing | undefined>;
  /** Messages disappear this long after they were sent (s); 0 turns it off */
  setDisappearing: (id: string, seconds: number) => Promise<Result<void>>;
  markRead: (id: string) => Promise<void>;
  /** Private last-seen mark for this chat (synced across the user's devices, never shared) */
  readUpTo: (id: string) => Promise<ReadMark | undefined>;
  settings: (id: string) => Promise<ChatSettings>;
  configure: (id: string, change: ChatSettings) => Promise<void>;
  /** Personal nicknames for contacts (pubkey -> name), synced with `chatSyncPart` */
  nicknames: () => Readonly<Record<string, string>>;
  setNickname: (target: string, name: string) => Promise<void>;
  /** Messages the signer hasn't decrypted yet (the user said no, or wasn't asked) */
  locked: () => number;
  unlock: () => Promise<void>;
  /** Adding the account's devices to chats that are on each device (Marmot) */
  readonly devices: DeviceLinks | undefined;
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

/** Pinned first, then the newest; archived ones last */
export const sortSummaries = (list: readonly ConversationSummary[]): ConversationSummary[] =>
  [...list].sort(
    (a, b) =>
      Number(a.settings.archived ?? false) - Number(b.settings.archived ?? false) ||
      Number(b.settings.pinned ?? false) - Number(a.settings.pinned ?? false) ||
      (b.last?.created_at ?? 0) - (a.last?.created_at ?? 0)
  );

/** How often messages whose time is up are removed (ms) */
const SWEEP_MS = 30_000;

export async function createChat(options: ChatOptions): Promise<Chat> {
  const { signer, transports } = options;
  const store = options.store ?? memoryChatStore();
  const settings = options.settings ?? memorySettings();
  const pubkey = await signer.getPublicKey();
  const conversations = new Map((await store.conversations()).map((c) => [c.id, c]));
  const messages = new Map<string, Map<string, ChatMessage>>();
  const listeners = new Set<ChatListener>();
  const sessions = new Map<TransportId, TransportSession>();

  const notify: ChatListener = (change) => {
    for (const listener of listeners) listener(change);
  };
  const keep = (message: ChatMessage): boolean => {
    const of = messages.get(message.conversation) ?? new Map<string, ChatMessage>();
    const isNew = !of.has(message.id);
    of.set(message.id, message);
    messages.set(message.conversation, of);
    return isNew;
  };
  for (const message of await store.messages()) keep(message);

  const addConversation = (conversation: Conversation): void => {
    const before = conversations.get(conversation.id);
    // A message names no title: what is known about the chat stays
    const next = { ...before, ...conversation };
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
    const isNew = keep(message);
    void store.putMessage(message);
    notify({ conversation: message.conversation, ...(isNew ? { message } : {}) });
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

  const deliver = async (id: string, message: ChatMessage): Promise<Result<ChatMessage>> => {
    const at = of(id);
    if (!at) return fail(NOT_FOUND);
    addMessage({ ...message, state: 'sending' });
    const { conversation: _c, state: _s, ...rumor } = message;
    const sent = await at.session.send(at.conversation, rumor);
    const result: ChatMessage = { ...message, state: sent.success ? 'sent' : 'failed' };
    addMessage(result);
    if (sent.success) {
      const explicit = isShownMessage(result.kind)
        ? { at: Math.min(result.created_at, now()), id: result.id }
        : undefined;
      await markRead(id, explicit);
    }
    return sent.success ? ok(result) : sent;
  };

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
        onChange: () => notify({}),
      });
      sessions.set(transport.id, session);
    })
  );
  inbox.start();
  const failures = connected.flatMap((c) => (c.status === 'rejected' ? [c.reason as Error] : []));
  if (transports.length > 0 && failures.length === transports.length) throw failures[0];

  const summary = async (conversation: Conversation): Promise<ConversationSummary> => {
    const all = [...(messages.get(conversation.id)?.values() ?? [])];
    const own = await chatSettings(settings, pubkey, conversation.id);
    const hidden = new Set(own.hiddenMessages ?? []);
    const entries = timeline(all, pubkey).filter((e) => !hidden.has(e.message.id));
    const last = entries.at(-1);
    const mark = await readMarks.get(conversation.id, own.readAt);
    return {
      conversation,
      level: transportOf(conversation.transport)?.level ?? 'public',
      settings: own,
      ...(last ? { last: last.message } : {}),
      lastText: last?.text ?? '',
      unread: countUnread(entries, pubkey, mark),
    };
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
  // One after another: each change reads the settings first
  let configured: Promise<unknown> = Promise.resolve();
  let writingSettings = 0;
  /** Settings changed (maybe on another device) while this one wrote: read once the write ends */
  let changedMeanwhile = false;
  let knownNicknames: Record<string, string> = await nicknames(settings, pubkey);
  const writeSettings = async <T>(write: () => Promise<T>): Promise<T> => {
    writingSettings += 1;
    try {
      return await write();
    } finally {
      writingSettings -= 1;
      if (writingSettings === 0 && changedMeanwhile) {
        changedMeanwhile = false;
        settingsChanged();
      }
    }
  };
  const runSettings = async <T>(write: () => Promise<T>): Promise<T> => {
    const next = configured.then(() => writeSettings(write));
    configured = next.catch(() => undefined);
    return next;
  };
  const readMarks = createReadMarkTracker({ store: settings, pubkey, now, write: runSettings });
  const settingsChanged = () => {
    void Promise.all([
      nicknames(settings, pubkey).then((next) => {
        knownNicknames = next;
      }),
      readMarks.reconcile(),
    ]).then(() => notify({}));
  };
  const unsubSettings = settings.subscribe(() => {
    if (writingSettings === 0) settingsChanged();
    else changedMeanwhile = true;
  });
  const configure = async (id: string, change: ChatSettings): Promise<void> => {
    await runSettings(() => updateChatSettings(settings, pubkey, id, change));
    notify({ conversation: id });
  };
  const markRead = async (id: string, explicit?: ReadMark): Promise<void> => {
    const all = [...(messages.get(id)?.values() ?? [])];
    const changed = await readMarks.mark(id, all, explicit);
    if ((await chatSettings(settings, pubkey, id)).unread) await configure(id, { unread: false });
    else if (changed) notify({ conversation: id });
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
    unsubSettings();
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
          .filter((t) => t.level !== 'public' && sessions.has(t.id))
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
          ? (await chatSettings(settings, pubkey, id)).disappearAfter
          : undefined;
      const tags = [
        ...transport.tagsFor(conversation, pubkey, kind),
        ...(draft.tags ?? []),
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
    leave: async (id) => {
      const at = of(id);
      const left = (await at?.session.leave?.(at.conversation)) ?? ok(undefined);
      if (!left.success) return left;
      conversations.delete(id);
      messages.delete(id);
      await store.removeConversation(id);
      notify({});
      return left;
    },
    disappearing: async (id) => {
      const at = of(id);
      const scope = at?.transport.capabilities.disappearing;
      if (!at || !scope) return undefined;
      if (scope === 'message') {
        const after = (await chatSettings(settings, pubkey, id)).disappearAfter;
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
        await configure(id, { disappearAfter: seconds });
        return ok(undefined);
      }
      const set = await at.session.setDisappearing?.(at.conversation, seconds);
      return set ?? fail("Messages here can't disappear");
    },
    markRead: (id) => markRead(id),
    readUpTo: async (id) => readMarks.get(id, (await chatSettings(settings, pubkey, id)).readAt),
    settings: (id) => chatSettings(settings, pubkey, id),
    configure,
    nicknames: () => knownNicknames,
    setNickname: async (target, name) => {
      knownNicknames = await writeSettings(() => setNickname(settings, pubkey, target, name));
      notify({});
    },
    locked: inbox.locked,
    unlock: inbox.unlock,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    devices: [...sessions.values()].find((session) => session.devices)?.devices,
    restore: (restored) => {
      const added = restored.filter((m) => !messages.get(m.conversation)?.has(m.id) && !expired(m));
      for (const message of added) {
        keep(message);
        void store.putMessage(message);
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
      return ok(undefined);
    },
    unpack: async (device) =>
      (await [...sessions.values()].find((s) => s.unpack)?.unpack?.(device)) ??
      fail('No chats here are kept on each device'),
    stop,
  };
}
