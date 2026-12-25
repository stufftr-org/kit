// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import { keepChatInAddress } from './address';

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
