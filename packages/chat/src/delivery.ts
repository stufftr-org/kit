/**
 * Sending a message: it shows at once, and stays as "failed" when no one took it. A transport may
 * change it on the way (Concord sets its time, so its id is another one). The chat then keeps the
 * message as it went out, and what the user already did with it (a reaction, an edit) waits for
 * the id others know.
 */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import { isDryRun } from '@stufftr/signer';
import { makeRumor } from './rumor';
import type {
  ChatMessage,
  ClosedConversation,
  Conversation,
  Rumor,
  TransportSession,
} from './types';

/** Why nothing can be sent to a closed chat */
export const CLOSED_ERRORS: Record<ClosedConversation['closed'], string> = {
  removed: "You're no longer in this chat",
  noAccess: 'You no longer have access to this channel',
  deleted: 'This channel was deleted',
};

interface DeliveryOptions {
  open: (id: string) => Result<{ conversation: Conversation; session: TransportSession }>;
  add: (message: ChatMessage) => void;
  remove: (message: ChatMessage) => void;
}

export interface Delivery {
  deliver: (id: string, message: ChatMessage) => Promise<Result<ChatMessage>>;
  /** The tags with the ids that messages have by now */
  current: (tags: readonly string[][]) => string[][];
}

const asRumor = ({ conversation: _c, state: _s, hidden: _h, ...rumor }: ChatMessage): Rumor =>
  rumor;

export function createDelivery({ open, add, remove }: DeliveryOptions): Delivery {
  /** The messages on their way, by the id they have here */
  const underway = new Map<string, Promise<unknown>>();
  const renamed = new Map<string, string>();

  const latest = (id: string): string => {
    const next = renamed.get(id);
    return next ? latest(next) : id;
  };
  const current = (tags: readonly string[][]): string[][] =>
    tags.map((tag) => tag.map((value, i) => (i === 1 ? latest(value) : value)));

  /** The message once those it refers to have their final ids */
  const settled = async (message: ChatMessage): Promise<ChatMessage> => {
    await Promise.all(message.tags.flatMap(([, value = '']) => underway.get(value) ?? []));
    const tags = current(message.tags);
    if (JSON.stringify(tags) === JSON.stringify(message.tags)) return message;
    return { ...message, ...makeRumor({ ...asRumor(message), tags }, message.pubkey) };
  };

  /** Puts `next` in the place of the message shown under another id */
  const replace = (shown: ChatMessage, next: ChatMessage): void => {
    if (shown.id !== next.id) {
      renamed.set(shown.id, next.id);
      const sending = underway.get(shown.id);
      if (sending) underway.set(next.id, sending);
      remove(shown);
    }
    add(next);
  };

  const run = async (id: string, message: ChatMessage): Promise<Result<ChatMessage>> => {
    const at = open(id);
    if (!at.success) return at;
    if (isDryRun()) {
      add({ ...message, state: 'failed' });
      return fail('Test mode is on: messages are not sent');
    }
    add({ ...message, state: 'sending' });
    const final = await settled(message);
    if (final !== message) replace(message, { ...final, state: 'sending' });
    const sent = await at.data.session.send(at.data.conversation, asRumor(final));
    const result: ChatMessage = {
      ...final,
      ...(sent.success ? sent.data : undefined),
      state: sent.success ? 'sent' : 'failed',
    };
    replace(final, result);
    return sent.success ? ok(result) : sent;
  };

  return {
    current,
    deliver: (id, message) => {
      const sending = run(id, message);
      underway.set(message.id, sending);
      return sending.finally(() => {
        for (const [key, value] of underway) if (value === sending) underway.delete(key);
      });
    },
  };
}
