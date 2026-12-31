import { ok } from '@stufftr/core/helpers/result';
import { describe, expect, it } from 'vitest';
import type { Chat } from './chat';
import { groupKeys } from './groupKeys';
import { APP_DATA_KIND, typedMessage } from './messages';
import type { ChatMessage } from './types';

const ADMIN = 'a'.repeat(64);
const MEMBER = 'b'.repeat(64);
const GROUP = 'group-1';

/** One group with an admin and a member, its messages in memory; `as` is whose device it is */
function fakeChat(as: string, messages: ChatMessage[]) {
  const listeners = new Set<(change: { conversation: string }) => void>();
  let at = 100;
  const post = (pubkey: string, data: unknown, type = 'stufftr/space-keys') => {
    at += 1;
    messages.push({
      ...typedMessage({ type, data }, ''),
      kind: APP_DATA_KIND,
      id: `m${at}`,
      pubkey,
      created_at: at,
      conversation: GROUP,
    } as ChatMessage);
    for (const listener of listeners) listener({ conversation: GROUP });
  };
  const chat = {
    pubkey: as,
    conversation: () => ({ admins: [ADMIN], members: [ADMIN, MEMBER] }),
    messages: () => messages,
    send: async (_to: string, draft: { tags?: string[][] }) => {
      const data = JSON.parse(draft.tags?.find((t) => t[0] === 'stufftr-data')?.[1] ?? 'null');
      const type = draft.tags?.find((t) => t[0] === 'stufftr-type')?.[1];
      post(as, data, type);
      return ok({ id: `m${at}` });
    },
    exportSecret: async () => ok([...new Uint8Array(32).fill(7)]),
    subscribe: (listener: (change: { conversation: string }) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as Chat;
  return { chat, post };
}

const secret = (generation: number, fill: string) => ({
  generation,
  secret: fill.repeat(64),
  createdAt: generation,
  id: `${fill}${generation}`,
});

describe('an admin’s keys and a member’s made-up ones (review 6471350205)', () => {
  it('a rotation shares only trusted secrets; a member’s numbers push the next generation', async () => {
    const messages: ChatMessage[] = [];
    const { chat, post } = fakeChat(ADMIN, messages);
    const members = [ADMIN, MEMBER];
    // The admin's first key, then a member's made-up ones (one above, one far ahead)
    post(ADMIN, { secrets: [secret(1, 'a')], members });
    post(MEMBER, { secrets: [secret(2, 'e'), secret(500, 'f')], members });
    const keys = groupKeys(chat, GROUP);
    // Read with: the admin's, not a member's newer or far-ahead one
    expect(keys.ring().map((s) => s.generation)).toEqual([1]);
    const made = await keys.rotate();
    if (!made.success) throw made.error;
    // After the member's number, not after the one far ahead
    expect(made.data.generation).toBe(3);
    const last = messages.at(-1);
    const shared = JSON.parse(last?.tags.find((t) => t[0] === 'stufftr-data')?.[1] ?? '{}');
    expect(last?.pubkey).toBe(ADMIN);
    // Signed as the admin's: theirs and the new one, never the member's
    expect(shared.secrets.map((s: { generation: number }) => s.generation).sort()).toEqual([1, 3]);
    expect(JSON.stringify(shared)).not.toContain('e'.repeat(64));
    keys.stop();
  });
});

describe('who made a generation (#1091)', () => {
  it('is who shared its secret first, not who handed it on', () => {
    const members = [ADMIN, MEMBER];
    const messages: ChatMessage[] = [];
    const [admin, member] = [ADMIN, MEMBER].map((as) => fakeChat(as, messages));
    admin?.post(ADMIN, { secrets: [secret(1, 'a')], members });
    member?.post(MEMBER, { secrets: [secret(1, 'a')], members });
    const isMine = [admin, member].map((fake) => {
      const keys = groupKeys(fake?.chat as Chat, GROUP);
      keys.stop();
      return keys.isMine?.(secret(1, 'a'));
    });
    expect(isMine).toEqual([true, false]);
  });
});
