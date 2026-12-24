import { describe, expect, it } from 'vitest';
import type { Chat } from './chat';
import { hasPrivateSpace } from './security';
import type { ChatTransport, Conversation, SecurityLevel } from './types';

const transport = (id: string, level: SecurityLevel, readOnce = false) =>
  ({ id, level, readOnce }) as unknown as ChatTransport;
const chat = {
  transports: [
    transport('marmot', 'high', true),
    transport('nip17', 'basic'),
    transport('nip28', 'public'),
    transport('nip29', 'public'),
  ],
} as unknown as Chat;
const conversation = (transport: string, members: string[]) =>
  ({ id: `${transport}:x`, transport, target: 'x', members }) as unknown as Conversation;

describe('hasPrivateSpace (#691)', () => {
  it('by what the chat can do: end-to-end encrypted, with members', () => {
    expect(hasPrivateSpace(chat, conversation('marmot', ['a', 'b', 'c']))).toBe(true);
    expect(hasPrivateSpace(chat, conversation('nip17', ['a', 'b', 'c']))).toBe(true);
    // One-to-one
    expect(hasPrivateSpace(chat, conversation('nip17', ['a', 'b']))).toBe(true);
    // Channels and relay groups: others can read their messages
    expect(hasPrivateSpace(chat, conversation('nip28', ['a', 'b']))).toBe(false);
    expect(hasPrivateSpace(chat, conversation('nip29', ['a', 'b']))).toBe(false);
    expect(hasPrivateSpace(chat, conversation('unknown', ['a', 'b']))).toBe(false);
  });
});
