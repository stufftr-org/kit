/** An account's private inbox: gift wraps read one at a time, for every transport */

import { DEFAULT_RELAYS, type SignedEvent } from '@stufftr/signer';
import { isExpired } from './disappearing';
import { GIFT_WRAP_KIND, isWrapFor, unwrapGift } from './giftWrap';
import { accountLogin, announceInbox, followRelays, inboxRelays } from './relays';
import { now } from './rumor';
import type { ChatStore } from './store';
import type { ChatSigner, Inbox, Rumor } from './types';

/** Gift wraps are dated up to two days back, so reading starts that much earlier */
const WRAP_BLUR = 2 * 24 * 60 * 60;

export interface InboxOptions {
  /** Where to look for people's inbox relays, and the user's inbox when they have none */
  relays?: readonly string[];
  /** Publish the user's inbox relays (kind 10050) when they have none; default true */
  publishInbox?: boolean;
  /** How far back to read (s); default 90 days */
  history?: number;
}

interface InboxContext extends InboxOptions {
  signer: ChatSigner;
  pubkey: string;
  store: Pick<ChatStore, 'isKnown' | 'markKnown'>;
  /** The transports' (`ChatTransport.lookupRelays`): only asked, never the user's inbox */
  lookupRelays: readonly string[];
  /** The number of messages waiting for the signer changed */
  onLocked: () => void;
}

interface Reader {
  kinds: readonly number[];
  handler: (rumor: Rumor) => void | Promise<void>;
}

/**
 * Reads wraps one at a time: a signer that asks the user gets one question, not fifty. When it
 * refuses, the rest waits until `unlock`.
 */
function wrapQueue(context: InboxContext, readers: ReadonlySet<Reader>) {
  const waiting = new Map<string, SignedEvent>();
  let reading = false;
  let locked = false;
  /** Reads one wrap; false when the signer refused */
  const readOne = async (wrap: SignedEvent): Promise<boolean> => {
    const result = await unwrapGift(wrap, context.signer);
    if (!result.success && result.error.code === 'signer') return false;
    waiting.delete(wrap.id);
    if (result.success) {
      const rumor = result.data;
      const interested = [...readers].filter((r) => r.kinds.includes(rumor.kind));
      await Promise.allSettled(interested.map(async (r) => r.handler(rumor)));
    }
    await context.store.markKnown(wrap.id);
    return true;
  };
  const read = async (): Promise<void> => {
    if (reading || locked) return;
    reading = true;
    // Wraps that come meanwhile are appended to the map, and read too
    for (const wrap of waiting.values()) {
      locked = !(await readOne(wrap));
      if (locked) break;
    }
    reading = false;
    if (locked) context.onLocked();
  };
  return {
    add: async (wrap: SignedEvent) => {
      if (await context.store.isKnown(wrap.id)) return;
      waiting.set(wrap.id, wrap);
      if (locked) context.onLocked();
      await read();
    },
    locked: () => (locked ? waiting.size : 0),
    unlock: async () => {
      locked = false;
      await read();
      context.onLocked();
    },
  };
}

export interface AccountInbox extends Inbox {
  /** Starts reading, once every transport said what it reads: each message is read once */
  start: () => void;
  /** Messages the signer hasn't decrypted */
  locked: () => number;
  unlock: () => Promise<void>;
  stop: () => void;
}

export function createInbox(context: InboxContext): AccountInbox {
  const { pubkey, signer } = context;
  const base = context.relays ?? DEFAULT_RELAYS;
  const asked = [...base, ...context.lookupRelays];
  const readers = new Set<Reader>();
  const queue = wrapQueue(context, readers);
  const found = new Map<string, Promise<string[]>>();
  const published = (person: string): Promise<string[]> => {
    const relays =
      found.get(person) ?? inboxRelays(person, asked, { own: person === pubkey }).catch(() => []);
    found.set(person, relays);
    return relays;
  };
  const ownRelays = async (): Promise<readonly string[]> => {
    const own = await published(pubkey);
    return own.length > 0 ? own : base;
  };
  let stopped = false;
  let unfollow: (() => void) | undefined;
  let announced = context.publishInbox === false;
  /** When reading began: later, only what came since is asked for again */
  let startedAt: number | undefined;

  const follow = async (): Promise<void> => {
    const relays = await ownRelays();
    if (stopped || unfollow) return;
    const since =
      startedAt === undefined
        ? now() - (context.history ?? 90 * 24 * 60 * 60) - WRAP_BLUR
        : startedAt - WRAP_BLUR;
    startedAt = now();
    unfollow = followRelays(
      relays,
      () => [{ kinds: [GIFT_WRAP_KIND], '#p': [pubkey], since }],
      (wrap) => {
        // An expired wrap isn't decrypted: no question to the signer for what nobody reads
        if (isWrapFor(wrap, pubkey) && !isExpired(wrap, undefined, now())) void queue.add(wrap);
      },
      accountLogin(pubkey, signer)
    );
  };
  /**
   * Reads again: a connection can die without a word (a tab in the background, a laptop that
   * slept), and the user's inbox relays may have changed
   */
  const refresh = (): void => {
    if (stopped || startedAt === undefined) return;
    unfollow?.();
    unfollow = undefined;
    void follow();
  };
  const onVisible = () => {
    if (globalThis.document?.visibilityState === 'visible') refresh();
  };
  globalThis.document?.addEventListener('visibilitychange', onVisible);
  globalThis.addEventListener?.('online', refresh);

  return {
    read: (kinds, handler) => {
      const reader = { kinds, handler };
      readers.add(reader);
      return () => {
        readers.delete(reader);
      };
    },
    relaysOf: (person) => (person === pubkey ? ownRelays() : published(person)),
    announce: async () => {
      if (announced) return;
      announced = true;
      if ((await published(pubkey)).length > 0) return;
      await announceInbox(pubkey, base, signer.signEvent).catch(() => undefined);
      found.delete(pubkey);
      refresh();
    },
    start: () => {
      if (readers.size > 0) void follow();
    },
    locked: queue.locked,
    unlock: queue.unlock,
    stop: () => {
      stopped = true;
      unfollow?.();
      globalThis.document?.removeEventListener('visibilitychange', onVisible);
      globalThis.removeEventListener?.('online', refresh);
    },
  };
}
