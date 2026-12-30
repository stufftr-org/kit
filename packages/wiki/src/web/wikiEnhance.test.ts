// @vitest-environment happy-dom
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { getAction, registerAction } from '@stufftr/plugins/actions';
import type { SignedEvent } from '@stufftr/signer';
import { expect, it, vi } from 'vitest';
import type { WikiPage } from '../wikiPageAt';
import './index';

const { openComposerItem } = vi.hoisted(() => ({ openComposerItem: vi.fn(async () => true) }));
vi.mock('@stufftr/web', async (original) => ({
  ...(await original<object>()),
  openComposerItem,
}));

const event: SignedEvent = {
  id: 'e'.repeat(64),
  sig: 's',
  kind: 30818,
  pubkey: 'a'.repeat(64),
  created_at: 1,
  content: 'About',
  tags: [['d', 'ann']],
};

it("is in a wiki page's menu only where the app has AI fill (#509, #1006)", () => {
  const item = getAction('wiki-enhance');
  const menu = document.createElement('div');
  expect(item?.place).toBe('event-menu');
  expect(item?.offered?.({ event, menu })).toBe(false);
  registerAction({ id: 'ai-fill', place: 'composer-menu', tagName: 'str-ai-fill' });
  expect(item?.offered?.({ event, menu })).toBe(true);
  expect(item?.offered?.({ event: { ...event, kind: 1 }, menu })).toBe(false);
});

it('opens AI fill over the form once, and closes the dialog when it is published', async () => {
  const element = document.createElement('str-wiki-enhance');
  const manifest: NostrPostManifest = { id: 'artist', version: '1', fields: [] };
  element._load = async () => {
    element._page = { shown: event, events: [event] } as unknown as WikiPage;
    element._found = { manifest } as typeof element._found;
  };
  element.event = event;
  document.body.append(element);
  await vi.waitFor(() => expect(openComposerItem).toHaveBeenCalled());
  expect(element.address).toBe(`30818:${event.pubkey}:ann`);
  const post = element.shadowRoot?.querySelector('str-post');
  expect(openComposerItem).toHaveBeenCalledWith(post, 'ai-fill', { improve: true });
  const done = vi.fn();
  element.addEventListener('str-action-done', done);
  post?.dispatchEvent(new CustomEvent('str-post-published', { detail: { events: [event] } }));
  await element.updateComplete;
  expect(done).toHaveBeenCalledOnce();
  expect(openComposerItem).toHaveBeenCalledOnce();
});
