// @vitest-environment happy-dom
/** Which of the packages' items a post's "⋯" menu offers, and what they say of the post (#974) */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { registerAction } from '@stufftr/plugins/actions';
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, expect, it, vi } from 'vitest';
import './postMenu';

const post: SignedEvent = {
  id: '1'.padStart(64, '0'),
  pubkey: 'a'.repeat(64),
  sig: 's',
  kind: 1,
  created_at: 10,
  content: 'hi',
  tags: [],
};
const note = vi.fn(async () => 'Kept' as string | undefined);
const stops = [
  registerAction({
    place: 'event-menu',
    id: 'keep',
    label: 'Keep it',
    tagName: 'x-keep',
    publicOnly: true,
    note,
  }),
  registerAction({
    place: 'event-header',
    id: 'x-keep-header',
    tagName: 'x-keep',
    matches: ({ id }) => id === 'kept',
  }),
];
afterEach(() => document.body.replaceChildren());

async function menuText(properties: object): Promise<string> {
  const menu = document.createElement('str-post-menu');
  Object.assign(menu, properties);
  document.body.append(menu);
  await menu.updateComplete;
  menu._onOpen();
  await new Promise((resolve) => setTimeout(resolve));
  await menu.updateComplete;
  return menu.shadowRoot?.querySelector('str-menu-button')?.textContent ?? '';
}

it('offers an item for public posts only, with what it says of the post', async () => {
  expect(await menuText({ event: post })).toMatch(/Keep it\s*Kept/);
  expect(note).toHaveBeenCalledWith(post);
  expect(await menuText({ event: { ...post, tags: [['-']] } })).not.toContain('Keep it');
  expect(await menuText({ event: { ...post, sig: '' } })).not.toContain('Keep it');
  expect(await menuText({ composer: {} })).not.toContain('Keep it');
});

it('leaves out what the header of the post already offers', async () => {
  const manifest = { id: 'kept' } as NostrPostManifest;
  expect(await menuText({ event: post, manifest })).not.toContain('Keep it');
  for (const stop of stops) stop();
});
