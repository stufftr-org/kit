import { getComponent, privateInputs } from '@stufftr/plugins/components';
import { describe, expect, it } from 'vitest';
import './components';

const given = (id: string, input: Record<string, unknown>) =>
  getComponent(id)?.properties?.(input, { id: 'x' });

describe('chats in a manifest (#743)', () => {
  it('are named by their id: people, links and NIP-29 groups open nothing', () => {
    const person = 'f'.repeat(64);
    for (const conversation of [
      person,
      `https://app.example/invite/naddr1abc#${person}`,
      "group'relay.example",
      "nip29:relay.example'group",
      7,
    ])
      expect(given('str-chat', { conversation })).not.toHaveProperty('conversation');
    expect(given('str-chat', { conversation: 'marmot:ab' })).toMatchObject({
      conversation: 'marmot:ab',
    });
    expect(given('str-chat', { conversation: `concord:ab:cd ${person}` })).toMatchObject({
      conversation: 'concord:ab:cd',
      thread: person,
    });
  });

  it('give out only to a private path: which chat is open is the reader’s own', () => {
    expect(getComponent('str-chat-panel')?.output).toBeUndefined();
    expect(getComponent('str-chat-panel')?.events).toBeUndefined();
    const chat = getComponent('str-chat');
    // A path a private input is bound to gives the rest of the manifest only `true`
    expect(chat && privateInputs(chat)).toEqual(['conversation']);
    expect(Object.keys(chat?.events ?? {})).toEqual(['conversation']);
    expect(chat?.output).toMatchObject({
      additionalProperties: false,
      properties: { conversation: { type: 'string' } },
    });
  });

  it('offer no "New chat" for an empty `create`', () => {
    expect(given('str-chat-panel', { create: [] })).toMatchObject({ create: 'none' });
    expect(given('str-chat-panel', { create: ['dm', 'group'] })).toMatchObject({
      create: 'dm,group',
    });
  });
});
