import { fail, ok } from '@stufftr/core/helpers/result';
import { describe, expect, it } from 'vitest';
import type { Chat } from '../chat';
import type { ChatMessage } from '../types';
import { type ForwardItem, forwardMessages } from './forward';

const item = (id: string): ForwardItem => ({ message: { id } as ChatMessage, text: id });
const chat = {} as Chat;

describe('forwardMessages', () => {
  it('stops at the first failure, and a retry sends only the rest', async () => {
    const forwarded: string[] = [];
    let failOn: string | undefined = 'b';
    const forward = async (_chat: Chat, message: ChatMessage) => {
      if (message.id === failOn) return fail('relay down');
      forwarded.push(message.id);
      return ok(undefined);
    };
    const items = [item('a'), item('b'), item('c')];

    const first = await forwardMessages(chat, items, 'to', undefined, forward);
    expect(first.result.success).toBe(false);
    expect([...first.sent]).toEqual(['a']);

    failOn = undefined;
    const retry = await forwardMessages(chat, items, 'to', first.sent, forward);
    expect(retry.result.success).toBe(true);
    expect(forwarded).toEqual(['a', 'b', 'c']);
  });
});
