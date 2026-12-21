/**
 * A group's keys for a private space (`@stufftr/local/private`), handed out in the group chat:
 * an admin makes a secret from the group's own (Marmot's exporter) and sends it as a message only
 * the members can read. Someone who joined later asks for the keys; an admin's app answers.
 */

import { fail, ok, type Result } from '@stufftr/local';
import {
  deriveKey,
  type GenerationSecret,
  isGenerationSecret,
  type KeyRing,
  mergeRings,
  type SpaceKeyProvider,
} from '@stufftr/local/private';
import type { Chat } from './chat';
import { APP_DATA_KIND, typedContent, typedMessage } from './messages';
import type { ChatMessage } from './types';

const KEYS = 'stufftr/space-keys';
const REQUEST = 'stufftr/space-keys-request';
const MAX_AHEAD = 100;
const EXPORT_LABEL = 'stufftr/private/v1';

/** What an admin shares: the ring, and who was in the group then */
interface SharedKeys {
  secrets: readonly GenerationSecret[];
  members: readonly string[];
  /** Messages since then (s) are kept for everyone who has the keys; an admin turned it on */
  history?: number;
}

const toHex = (bytes: Uint8Array): string =>
  [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

const sharedIn = (message: ChatMessage): SharedKeys | undefined => {
  const content = typedContent(message);
  if (message.kind !== APP_DATA_KIND || content?.type !== KEYS) return undefined;
  const { secrets, members, history } = (content.data ?? {}) as Partial<SharedKeys>;
  if (!Array.isArray(secrets) || !Array.isArray(members)) return undefined;
  return {
    secrets: secrets.filter(isGenerationSecret),
    members,
    ...(typeof history === 'number' ? { history } : {}),
  };
};

/** Whether the message only carries a space's keys, or asks for them */
export const isKeyMessage = (message: ChatMessage): boolean =>
  message.kind === APP_DATA_KIND && [KEYS, REQUEST].includes(typedContent(message)?.type ?? '');

export interface GroupKeys extends SpaceKeyProvider {
  /** Since when (s) the chat keeps a shared history; undefined: it doesn't */
  history: () => number | undefined;
  /** An admin's choice; members' apps follow it */
  setHistory: (on: boolean) => Promise<Result<void>>;
  stop: () => void;
}

// Module state: one per conversation, or two would answer each request
const running = new WeakMap<Chat, Map<string, { keys: GroupKeys; users: number }>>();

/**
 * The keys of a group chat whose members share a secret. While it runs on an admin's device it
 * answers requests, and starts a new generation when someone left. Callers of the same
 * conversation share it, until the last one stops it.
 */
export function groupKeys(chat: Chat, conversation: string): GroupKeys {
  const all = running.get(chat) ?? new Map<string, { keys: GroupKeys; users: number }>();
  running.set(chat, all);
  const entry = all.get(conversation) ?? { keys: startKeys(chat, conversation), users: 0 };
  all.set(conversation, entry);
  entry.users += 1;
  let stopped = false;
  return {
    ...entry.keys,
    stop: () => {
      if (stopped) return;
      stopped = true;
      entry.users -= 1;
      if (entry.users > 0) return;
      all.delete(conversation);
      entry.keys.stop();
    },
  };
}

function startKeys(chat: Chat, conversation: string): GroupKeys {
  const admins = () => chat.conversation(conversation)?.admins ?? [];
  const members = () => [...(chat.conversation(conversation)?.members ?? [])].sort();
  const isAdmin = () => admins().includes(chat.pubkey);
  const messages = () =>
    [...chat.messages(conversation)].sort((a, b) => a.created_at - b.created_at);
  const allShares = () =>
    messages().flatMap((m) => {
      const keys = m.state === 'failed' ? undefined : sharedIn(m);
      return keys ? [{ ...keys, message: m }] : [];
    });
  const shares = () => allShares().filter((s) => admins().includes(s.message.pubkey));
  const topOf = (secrets: KeyRing) => Math.max(0, ...secrets.map((s) => s.generation));
  /**
   * Only an admin's key is written with: anyone else could hand out one of their own. What others
   * shared (an admin who left) opens older generations.
   */
  const ring = (): KeyRing => {
    const trusted = mergeRings(...shares().map((s) => s.secrets));
    const others = allShares().flatMap((s) => s.secrets);
    return mergeRings(
      trusted,
      others.filter((s) => s.generation < topOf(trusted))
    );
  };

  const history = () => shares().at(-1)?.history;

  const share = async (secrets: KeyRing, since = history()): Promise<Result<void>> => {
    const data: SharedKeys = {
      secrets,
      members: members(),
      ...(since ? { history: since } : {}),
    };
    const sent = await chat.send(conversation, {
      ...typedMessage({ type: KEYS, data }, ''),
      kind: APP_DATA_KIND,
    });
    return sent.success ? ok(undefined) : sent;
  };

  const rotate = async (): Promise<Result<GenerationSecret>> => {
    if (!isAdmin()) return fail("Only the group's admins can change its keys");
    const exported = await chat.exportSecret(conversation, EXPORT_LABEL);
    if (!exported.success) return exported;
    const trusted = topOf(ring());
    // Also what an admin who left made, but no number someone made up to block the next ones
    const known = allShares()
      .flatMap((s) => s.secrets)
      .filter((s) => s.generation <= trusted + MAX_AHEAD);
    const id = toHex(crypto.getRandomValues(new Uint8Array(16)));
    const made: GenerationSecret = {
      generation: topOf(known) + 1,
      secret: toHex(await deriveKey(Uint8Array.from(exported.data), `space/${id}`)),
      createdAt: Math.floor(Date.now() / 1000),
      id,
    };
    const shared = await share(mergeRings(known, [made]));
    return shared.success ? ok(made) : shared;
  };

  /** Requests this device made or answered; another device of the account may ask too */
  const answered = new Set<string>();
  const request = async (): Promise<Result<void>> => {
    const sent = await chat.send(conversation, {
      ...typedMessage({ type: REQUEST, data: null }, ''),
      kind: APP_DATA_KIND,
    });
    if (!sent.success) return sent;
    answered.add(sent.data.id);
    return ok(undefined);
  };

  /** An admin's part: new keys when someone left, the keys again for who asked */
  const maintain = async (): Promise<void> => {
    const last = shares().at(-1);
    if (!isAdmin() || allShares().length === 0) return;
    const here = members();
    if (!last || last.members.some((m) => !here.includes(m))) {
      await rotate();
      return;
    }
    // Who was added later can read the shared history
    if (last.history && here.some((m) => !last.members.includes(m))) {
      await share(ring());
      return;
    }
    const isAsked = messages().some(
      (m) =>
        m.kind === APP_DATA_KIND &&
        typedContent(m)?.type === REQUEST &&
        m.created_at >= last.message.created_at &&
        !answered.has(m.id)
    );
    if (!isAsked) return;
    for (const m of messages()) answered.add(m.id);
    await share(ring());
  };
  // One after another: each step reads what the one before sent
  let working: Promise<void> = Promise.resolve();
  const work = () => {
    working = working.then(maintain).catch(() => undefined);
  };

  const listeners = new Set<() => void>();
  const state = () => JSON.stringify([ring(), history()]);
  let known = state();
  const stop = chat.subscribe((change) => {
    if (change.conversation !== conversation) return;
    const next = state();
    if (next !== known) {
      known = next;
      for (const listener of listeners) listener();
    }
    work();
  });
  work();

  return {
    ring,
    // Older generations' events count only if their authors are still members (#719)
    members,
    canRotate: isAdmin,
    rotate,
    request,
    history,
    setHistory: async (on) => {
      if (!isAdmin()) return fail("Only the group's admins can change this");
      if (ring().length === 0) {
        const made = await rotate();
        if (!made.success) return made;
      }
      return share(ring(), on ? Math.floor(Date.now() / 1000) : 0);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    stop,
  };
}
