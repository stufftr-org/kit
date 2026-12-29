import { fail, ok } from '@stufftr/core/helpers/result';
import { describe, expect, it, vi } from 'vitest';
import type { Chat } from './chat';
import type { HistoryEntry, HistoryLog } from './historyLog';
import { messagePages } from './messagePages';
import type { ChatMessage } from './types';

const message = (id: string, more: Partial<ChatMessage> = {}): ChatMessage =>
  ({
    id,
    conversation: 'c',
    pubkey: 'me',
    created_at: 1,
    tags: [],
    state: 'sent',
    ...more,
  }) as never;
const expired = message('expired', { tags: [['expiration', '2']] });

/** A history with these pages, by who wrote them, and a chat with these messages */
const setup = (kept: Record<string, ChatMessage[]>, inChat: ChatMessage[] = []) => {
  const entries = new Map<string, HistoryEntry>(
    Object.entries(kept).map(([pubkey, value]) => [
      pubkey,
      { name: pubkey, pubkey, value, at: '1' },
    ])
  );
  const restored: string[] = [];
  const chat = {
    conversation: () => undefined,
    messages: () => inChat,
    restore: (messages: ChatMessage[]) => restored.push(...messages.map((m) => m.id)),
  } as unknown as Chat;
  const put = vi.fn(async (name: string, value: readonly ChatMessage[]) => {
    entries.set(name, { name, pubkey: 'me', value, at: '1' });
    return ok(undefined);
  });
  const pages = messagePages(chat, { entries: async () => [...entries.values()] } as HistoryLog, {
    read: ({ value }) => value as ChatMessage[],
    nameOf: ([first]) => `new ${first?.id}`,
    put: put as never,
    isMine: async ({ pubkey }) => pubkey === 'me',
  });
  const ids = (name: string) =>
    ((entries.get(name)?.value ?? []) as ChatMessage[]).map((m) => m.id);
  return { pages, put, restored, ids };
};

describe('messagePages', () => {
  it('leaves out what disappeared or was deleted, and rewrites only the user’s pages', async () => {
    const { pages, restored, ids } = setup({
      me: [message('a'), message('deleted'), expired],
      other: [message('b'), expired],
    });
    await pages.read(() => ({ reads: true, removed: ['deleted'] }));
    expect(restored).toEqual(['a', 'b']);
    expect(ids('me')).toEqual(['a']);
    expect(ids('other')).toEqual(['b', 'expired']);
  });

  it('reads nothing into the chat when the user doesn’t want it', async () => {
    const { pages, restored } = setup({ me: [message('a')] });
    await pages.read(() => ({ reads: false }));
    expect(restored).toEqual([]);
  });

  it('adds only what isn’t kept, and tries again what failed', async () => {
    const waiting = message('waiting', { state: 'sending' });
    const { pages, put } = setup({ me: [message('a')] }, [
      message('a'),
      message('b'),
      waiting,
      expired,
    ]);
    await pages.read(() => ({ reads: true }));
    put.mockResolvedValueOnce(fail('offline') as never);
    expect(await pages.save('c')).toBe(false);
    expect(await pages.save('c')).toBe(true);
    expect(await pages.save('c')).toBe(true);
    expect(put.mock.calls.map(([name]) => name)).toEqual(['new b', 'new b']);
  });

  it('takes the user’s pages out, and can add them again', async () => {
    const { pages, ids } = setup({ me: [message('a')], other: [message('b')] }, [message('a')]);
    await pages.read(() => ({ reads: true }));
    await pages.drop('c');
    expect([ids('me'), ids('other')]).toEqual([[], ['b']]);
    await pages.save('c');
    expect(ids('new a')).toEqual(['a']);
  });
});
