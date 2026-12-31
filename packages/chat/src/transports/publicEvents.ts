/** What the public transports (NIP-28, NIP-29) share: signing, sending and following events */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { REACTION_KIND } from '../messages';
import { accountLogin, followRelays, sendTo } from '../relays';
import type { ChatMessage, Conversation, EventTemplate, TransportContext } from '../types';

const asMessage = (event: SignedEvent, conversation: string): ChatMessage => ({
  id: event.id,
  pubkey: event.pubkey,
  kind: event.kind,
  created_at: event.created_at,
  tags: event.tags as string[][],
  content: event.content,
  conversation,
  state: 'sent',
});

export async function signAndSend(
  template: EventTemplate,
  relays: readonly string[],
  context: TransportContext
): Promise<Result<SignedEvent>> {
  try {
    const { kind, created_at, tags, content } = template;
    const event = await context.signer.signEvent({ kind, created_at, tags, content });
    return (await sendTo(event, relays, accountLogin(context.pubkey, context.signer)))
      ? ok(event)
      : fail('No relay took the message');
  } catch (error) {
    return fail(error instanceof Error ? error : String(error));
  }
}

/** Follows a public conversation's messages while it's open */
export const watchMessages = (
  conversation: Conversation,
  filters: FetchFilter[],
  context: TransportContext
): (() => void) =>
  followRelays(
    conversation.relays ?? [],
    () => filters,
    (event) => context.onMessage(asMessage(event, conversation.id)),
    accountLogin(context.pubkey, context.signer)
  );

/** Together, as relays send a channel's messages one by one */
const GATHER_MS = 300;
/** The ids that one subscription names: relays limit its size */
const MOST_IDS = 500;

/**
 * Follows what is about messages (reactions, deletions) by their ids, for transports whose
 * reactions name the message only, not the conversation: `add` says which. Also about those
 * reactions, as people take them back.
 */
export function watchAbout(
  conversation: Conversation,
  kinds: readonly number[],
  context: TransportContext
): { add: (id: string) => void; stop: () => void } {
  const ids = new Set<string>();
  let stopLast = (): void => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const follow = (): void => {
    timer = undefined;
    stopLast();
    const about = [...ids].slice(-MOST_IDS);
    stopLast = watchMessages(conversation, [{ kinds: [...kinds], '#e': about }], {
      ...context,
      onMessage: (message) => {
        if (message.kind === REACTION_KIND) add(message.id);
        context.onMessage(message);
      },
    });
  };
  const add = (id: string): void => {
    if (ids.has(id)) return;
    ids.add(id);
    timer ??= setTimeout(follow, GATHER_MS);
  };
  return {
    add,
    stop: () => {
      clearTimeout(timer);
      stopLast();
    },
  };
}

/** JSON metadata (`name`, `about`, `picture`) of a channel or group */
export function readMetadata(json: string): Pick<Conversation, 'title' | 'about' | 'picture'> {
  try {
    const data = JSON.parse(json) as Record<string, unknown>;
    const text = (name: string) => (typeof data[name] === 'string' ? (data[name] as string) : '');
    return {
      ...(text('name') ? { title: text('name') } : {}),
      ...(text('about') ? { about: text('about') } : {}),
      ...(text('picture') ? { picture: text('picture') } : {}),
    };
  } catch {
    return {};
  }
}
