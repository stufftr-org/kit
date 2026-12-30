// @vitest-environment happy-dom
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, expect, it } from 'vitest';
import type { WikiPage } from '../wikiPageAt';
import './index';

const page: SignedEvent = {
  id: 'e'.repeat(64),
  sig: 's',
  kind: 30818,
  pubkey: 'a'.repeat(64),
  created_at: 1,
  content: '',
  tags: [['d', 'ann']],
};

afterEach(() => document.body.replaceChildren());

/** Whether the heading has a menu, in a card of `event` that hides `hidden` */
async function hasMenu(event: SignedEvent, hidden: string[] = []): Promise<boolean> {
  const card = Object.assign(document.createElement('str-post-card'), {
    event,
    hiddenParts: new Set(hidden),
  });
  const header = document.createElement('str-wiki-header');
  header._load = async () => {
    header._page = { shown: page, events: [page] } as unknown as WikiPage;
  };
  card.append(header);
  document.body.append(card);
  await header.updateComplete;
  header._page = { shown: page, events: [page] } as unknown as WikiPage;
  await header.updateComplete;
  return !!header.shadowRoot?.querySelector('str-post-menu');
}

it("leaves its menu out where the page's card has one, which can edit the page (#1006)", async () => {
  expect(await hasMenu(page)).toBe(false);
  expect(await hasMenu(page, ['menu'])).toBe(true);
  // The card of another post, e.g. an event that shows this page
  expect(await hasMenu({ ...page, tags: [['d', 'other']] })).toBe(true);
});
