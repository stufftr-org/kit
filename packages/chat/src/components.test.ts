import { getComponent } from '@stufftr/plugins/components';
import { describe, expect, it } from 'vitest';
import './components';

const given = (id: string, input: Record<string, unknown>) =>
  getComponent(id)?.properties?.(input, { id: 'x' });

describe('chats in a manifest (#743)', () => {
  it('are named by their id: people, links and NIP-29 groups open nothing', () => {
    const person = 'f'.repeat(64);
    for (const conversation of [person, "group'relay.example", "nip29:relay.example'group", 7])
      expect(given('str-chat', { conversation })).not.toHaveProperty('conversation');
    expect(given('str-chat', { conversation: 'marmot:ab' })).toMatchObject({
      conversation: 'marmot:ab',
    });
  });

  it('give nothing out: which chat is open is the reader’s own', () => {
    for (const id of ['str-chat', 'str-chat-panel']) {
      expect(getComponent(id)?.output).toBeUndefined();
      expect(getComponent(id)?.events).toBeUndefined();
    }
  });

  it('offer no "New chat" for an empty `create`', () => {
    expect(given('str-chat-panel', { create: [] })).toMatchObject({ create: 'none' });
    expect(given('str-chat-panel', { create: ['dm', 'group'] })).toMatchObject({
      create: 'dm,group',
    });
  });
});
