// @vitest-environment happy-dom
import { registerManifestOpener } from '@stufftr/posts/browser';
import { afterEach, expect, it, vi } from 'vitest';
import type { Chat } from '../chat';
import type { ChatMessage } from '../types';
import './fileElement';
import type { StrChatFile } from './fileElement';

const manifest = {
  id: 'notes',
  metadata: { name: 'Notes feed' },
  body: [{ format: 'json-render@0.24', spec: { root: 'a', elements: { a: { type: 'StrFeed' } } } }],
};
let content = '';
vi.mock('../browser/sendFile', () => ({
  fileUrl: async () => ({ success: true, data: 'blob:file' }),
  loadFile: async () => ({ success: true, data: new Blob([content]) }),
}));
afterEach(() => document.body.replaceChildren());

const shown = async (text: string) => {
  content = text;
  const file = document.createElement('str-chat-file') as StrChatFile;
  const attachment = { url: 'https://files.example/1', type: 'application/json', name: 'a.json' };
  Object.assign(file, { chat: {} as Chat, message: { id: '1' } as ChatMessage, attachment });
  file.auto = true;
  document.body.append(file);
  await vi.waitFor(() => expect(file.shadowRoot?.querySelector('a')).toBeTruthy());
  const sent = file.shadowRoot?.querySelector('str-chat-manifest');
  await sent?.updateComplete;
  return sent?.shadowRoot;
};

const titleOf = (card?: ShadowRoot | null) =>
  card?.querySelector('str-post-preview')?.shadowRoot?.querySelector('.title')?.textContent;

it('shows a .json file with a manifest as a card, whose Open the app answers', async () => {
  const opened = vi.fn();
  const stop = registerManifestOpener(opened);
  const card = await shown(JSON.stringify(manifest));
  await vi.waitFor(() => expect(titleOf(card)).toBe('Notes feed'));
  card?.querySelector('button')?.click();
  expect(opened).toHaveBeenCalledWith({ manifest });
  stop();
});

it('has no Open without an app that answers, and leaves other files as they are', async () => {
  const card = await shown(JSON.stringify(manifest));
  await vi.waitFor(() => expect(titleOf(card)).toBe('Notes feed'));
  expect(card?.querySelector('button')).toBeNull();
  document.body.replaceChildren();
  expect(await shown('{"a": 1}')).toBeUndefined();
});
