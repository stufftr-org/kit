// @vitest-environment happy-dom

import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { afterEach, expect, it } from 'vitest';
import { keepChatInAddress, personChatLink, setChatAddress } from './address';

afterEach(() => history.replaceState(null, '', '/'));

const panel = () =>
  document.createElement('div') as HTMLDivElement & { conversation?: string; thread?: string };

it('opens the chat and the thread in the address, and follows them', async () => {
  location.hash = '#chat=town%3Ageneral&thread=abc';
  const element = panel();
  document.body.append(element);
  const stop = keepChatInAddress(element);
  expect([element.conversation, element.thread]).toEqual(['town:general', 'abc']);
  element.setAttribute('conversation', 'a&thread=b');
  element.setAttribute('thread', 'c');
  await expect.poll(() => location.hash).toBe('#chat=a%26thread%3Db&thread=c');
  element.removeAttribute('thread');
  await expect.poll(() => location.hash).toBe('#chat=a%26thread%3Db');
  dispatchEvent(new PopStateEvent('popstate'));
  expect([element.conversation, element.thread]).toEqual(['a&thread=b', undefined]);
  stop();
});

it("keeps an invite link's secret out of the address, or what the app says", async () => {
  const element = panel();
  document.body.append(element);
  const stop = keepChatInAddress(element);
  element.setAttribute('conversation', 'town:general');
  await expect.poll(() => location.hash).toBe('#chat=town%3Ageneral');
  element.setAttribute('conversation', 'https://town.example/invite/1#secret');
  await expect.poll(() => location.hash).toBe('');
  stop();
  const stopOwn = keepChatInAddress(element, { keeps: (id) => id !== 'private' });
  element.setAttribute('conversation', 'a');
  await expect.poll(() => location.hash).toBe('#chat=a');
  element.setAttribute('conversation', 'private');
  await expect.poll(() => location.hash).toBe('');
  stopOwn();
});

it('links to a chat with a person, where a page opens such links (#712)', async () => {
  const pubkey = 'a'.repeat(64);
  const npub = encodeNpub(pubkey);
  setChatAddress(undefined);
  expect(personChatLink(pubkey)).toBeUndefined();
  setChatAddress('https://app.example/?lang=en');
  expect(personChatLink(pubkey)).toBe(`https://app.example/?lang=en#chat=${npub}`);
  const stop = keepChatInAddress(panel());
  expect(personChatLink(pubkey)).toBe(`${location.origin}/#chat=${npub}`);
  stop();
});

it('puts the opened chat in place of the link to the person, so Back leaves it (#712)', async () => {
  const npub = encodeNpub('a'.repeat(64));
  history.replaceState(null, '', `/#chat=${npub}`);
  const element = panel();
  document.body.append(element);
  const stop = keepChatInAddress(element);
  expect(element.conversation).toBe(npub);
  const before = history.length;
  element.setAttribute('conversation', 'nip17:abc');
  await expect.poll(() => location.hash).toBe('#chat=nip17%3Aabc');
  expect(history.length).toBe(before);
  element.setAttribute('conversation', 'nip17:def');
  await expect.poll(() => location.hash).toBe('#chat=nip17%3Adef');
  expect(history.length).toBe(before + 1);
  stop();
});
