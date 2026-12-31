/**
 * A group's keys for a private space (`@stufftr/local/private`), handed out in the group chat:
 * an admin makes a secret from the group's own (Marmot's exporter) and sends it as a message only
 * the members can read. Someone who joined later asks for the keys; an admin's app answers.
 * A group without admins (NIP-17, #720) has no group key: any member makes a random secret and
 * may change it; removing someone is a new conversation, which `moveTo` carries the space into.
 */

import { bytesToHex } from '@stufftr/core/helpers/hex';
import { fail, ok, type Result } from '@stufftr/core/helpers/result';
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
  /** The space's lasting id, kept when it moves to another conversation (#720) */
  space?: string;
}

const sharedIn = (message: ChatMessage): SharedKeys | undefined => {
  const content = typedContent(message);
  if (message.kind !== APP_DATA_KIND || content?.type !== KEYS) return undefined;
  const { secrets, members, history, space } = (content.data ?? {}) as Partial<SharedKeys>;
  if (!Array.isArray(secrets) || !Array.isArray(members)) return undefined;
  return {
    secrets: secrets.filter(isGenerationSecret),
    members,
    ...(typeof history === 'number' ? { history } : {}),
    ...(typeof space === 'string' && space ? { space } : {}),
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
  /**
   * The space's lasting id: the one its keys carry, else this conversation's; `subscribe` tells
   * when it changes (the keys of a moved group arrived)
   */
  spaceId: () => string;
  /**
   * Carries the space into another conversation (a NIP-17 group with fewer members is a new one,
   * #720): the ring and a new generation, sent there with the space's id; older generations stay
   * readable, the one who left can't read the new one
   */
  moveTo: (conversation: string) => Promise<Result<GenerationSecret>>;
  /** Gives the keys to members added since they were shared last, if the user may */
  handOut: () => Promise<Result<void>>;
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

/** Makes the first keys (an admin; any member without admins), or asks for them */
export async function startKeysOf(keys: GroupKeys): Promise<Result<unknown>> {
  if (keys.ring().length > 0) return ok(undefined);
  if (!keys.canRotate()) return keys.request();
  const made = await keys.rotate();
  // There may be older keys, from before this device was in the chat
  return made.success ? keys.request() : made;
}

const sortedMessages = (chat: Chat, conversation: string): ChatMessage[] =>
  [...chat.messages(conversation)].sort((a, b) => a.created_at - b.created_at);

/** The keys anyone shared in a conversation, oldest first */
const sharesIn = (chat: Chat, conversation: string) =>
  sortedMessages(chat, conversation).flatMap((message) => {
    const keys = message.state === 'failed' ? undefined : sharedIn(message);
    return keys ? [{ ...keys, message }] : [];
  });

/** Those an admin shared (any member, in a group without admins) */
const trustedShares = (chat: Chat, conversation: string) => {
  const { admins = [], members = [] } = chat.conversation(conversation) ?? {};
  const trusted = admins.length === 0 ? members : admins;
  return sharesIn(chat, conversation).filter((s) => trusted.includes(s.message.pubkey));
};

/**
 * Whether this device sees that a space moved here from the conversation `from` (review on
 * #705): it is in that conversation too, and `ring` has a secret shared there, which `moveTo`
 * hands on. Anyone can name a conversation; only its members have its secrets
 */
export const movedFrom = (chat: Chat, from: string, ring: KeyRing): boolean =>
  trustedShares(chat, from).some((share) =>
    share.secrets.some((secret) => ring.some((known) => known.secret === secret.secret))
  );

function startKeys(chat: Chat, conversation: string): GroupKeys {
  const admins = () => chat.conversation(conversation)?.admins ?? [];
  const members = () => [...(chat.conversation(conversation)?.members ?? [])].sort();
  const isAdmin = () => admins().includes(chat.pubkey);
  // A group without admins (NIP-17, #720): every member hands out and changes the keys
  const noAdmins = () => admins().length === 0;
  const mayManage = () => (noAdmins() ? members().includes(chat.pubkey) : isAdmin());
  const messages = () => sortedMessages(chat, conversation);
  const allShares = () => sharesIn(chat, conversation);
  const shares = () => trustedShares(chat, conversation);
  const topOf = (secrets: KeyRing) => Math.max(0, ...secrets.map((s) => s.generation));
  /**
   * What is handed out (review 6471350205): only what an admin shared (every member, without
   * admins). A member's own secrets are never signed again as an admin's
   */
  const sharedRing = (): KeyRing => mergeRings(...shares().map((s) => s.secrets));
  /**
   * What this member reads with. Only an admin's key is written with: anyone else could hand out
   * one of their own. What others shared (an admin who left) opens older generations, here only
   */
  const ring = (): KeyRing => {
    const fromTrusted = sharedRing();
    const others = allShares().flatMap((s) => s.secrets);
    return mergeRings(
      fromTrusted,
      others.filter((s) => s.generation < topOf(fromTrusted))
    );
  };
  /** Whoever shared a secret first made it; later ones hand it on */
  const isMine = ({ secret }: GenerationSecret): boolean =>
    allShares().find((s) => s.secrets.some((other) => other.secret === secret))?.message.pubkey ===
    chat.pubkey;
  const spaceId = () =>
    shares()
      .filter((s) => s.space)
      .at(-1)?.space ?? conversation;

  const history = () => shares().at(-1)?.history;

  const share = async (
    secrets: KeyRing,
    since = history(),
    to = conversation
  ): Promise<Result<void>> => {
    const data: SharedKeys = {
      secrets,
      members: [...(chat.conversation(to)?.members ?? [])].sort(),
      ...(since ? { history: since } : {}),
      space: spaceId(),
    };
    const sent = await chat.send(to, {
      ...typedMessage({ type: KEYS, data }, ''),
      kind: APP_DATA_KIND,
    });
    return sent.success ? ok(undefined) : sent;
  };

  /**
   * A new generation's secret: from the group's own (Marmot's exporter), or random where the
   * members share none (NIP-17: not from their npubs, which anyone could read)
   */
  const newSecret = async (id: string): Promise<Result<string>> => {
    if (noAdmins()) return ok(bytesToHex(crypto.getRandomValues(new Uint8Array(32))));
    const exported = await chat.exportSecret(conversation, EXPORT_LABEL);
    if (!exported.success) return exported;
    return ok(bytesToHex(await deriveKey(Uint8Array.from(exported.data), `space/${id}`)));
  };

  /**
   * What is shared and a new generation after it, as `to` gets them. Others' generation numbers
   * may push the new one's, but no number someone made up to block the next ones (`MAX_AHEAD`),
   * and their secrets aren't shared
   */
  const nextRing = async (): Promise<Result<{ ring: KeyRing; made: GenerationSecret }>> => {
    const top = topOf(ring());
    const numbers = allShares()
      .flatMap((s) => s.secrets)
      .filter((s) => s.generation <= top + MAX_AHEAD);
    const id = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
    const secret = await newSecret(id);
    if (!secret.success) return secret;
    const made: GenerationSecret = {
      generation: topOf(numbers) + 1,
      secret: secret.data,
      createdAt: Math.floor(Date.now() / 1000),
      id,
    };
    return ok({ ring: mergeRings(sharedRing(), [made]), made });
  };

  /**
   * Starts a new generation. Two members starting one at once make the same generation; the one
   * made first is written with (`currentSecret`), so every member ends with the same
   */
  const rotate = async (): Promise<Result<GenerationSecret>> => {
    if (!mayManage()) return fail("Only the group's admins can change its keys");
    const next = await nextRing();
    if (!next.success) return next;
    const shared = await share(next.data.ring);
    return shared.success ? ok(next.data.made) : shared;
  };

  const moveTo = async (to: string): Promise<Result<GenerationSecret>> => {
    if (!mayManage()) return fail("Only the group's admins can change its keys");
    const next = await nextRing();
    if (!next.success) return next;
    const shared = await share(next.data.ring, history(), to);
    return shared.success ? ok(next.data.made) : shared;
  };

  const handOut = async (): Promise<Result<void>> => {
    const last = shares().at(-1);
    const isMissing = !!last && members().some((m) => !last.members.includes(m));
    return mayManage() && isMissing ? share(sharedRing()) : ok(undefined);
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
    if (!mayManage()) return;
    const isAsked = messages().some(
      (m) =>
        m.kind === APP_DATA_KIND &&
        typedContent(m)?.type === REQUEST &&
        m.created_at >= (last?.message.created_at ?? 0) &&
        !answered.has(m.id)
    );
    if (allShares().length === 0) {
      // A member wants the first keys, which only an admin makes
      if (isAsked && isAdmin()) await rotate();
      return;
    }
    // Without admins, the member who shared last answers, so not every member does
    const answers = !noAdmins() || last?.message.pubkey === chat.pubkey;
    const here = members();
    if (!last || last.members.some((m) => !here.includes(m))) {
      await rotate();
      return;
    }
    // Who was added later can read the shared history
    if (last.history && here.some((m) => !last.members.includes(m))) {
      await handOut();
      return;
    }
    if (!isAsked || !answers) return;
    for (const m of messages()) answered.add(m.id);
    await share(sharedRing());
  };
  // One after another: each step reads what the one before sent
  let working: Promise<void> = Promise.resolve();
  const work = () => {
    working = working.then(maintain).catch(() => undefined);
  };

  const listeners = new Set<() => void>();
  const state = () => JSON.stringify([ring(), history(), spaceId()]);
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
    isMine,
    canRotate: mayManage,
    spaceId,
    moveTo,
    handOut,
    rotate,
    request,
    history,
    setHistory: async (on) => {
      if (!mayManage()) return fail("Only the group's admins can change this");
      if (ring().length === 0) {
        const made = await rotate();
        if (!made.success) return made;
      }
      return share(sharedRing(), on ? Math.floor(Date.now() / 1000) : 0);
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
