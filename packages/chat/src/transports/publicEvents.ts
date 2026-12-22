/** What the public transports (NIP-28, NIP-29) share: signing, sending and following events */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { accountLogin, followRelays, sendTo } from '../relays';
import type { ChatMessage, Conversation, EventTemplate, TransportContext } from '../types';

export const asMessage = (event: SignedEvent, conversation: string): ChatMessage => ({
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
