/** The gigs example: a gig's life in the app, published for real to the local relay only */
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import type { RelayEvent } from './support/localRelay';
import { seedEvent } from './support/seed';

const TIMED = 31923;

/** The gigs app at `hash`, publishing (its test mode is on by default) */
const openGigs = async (page: Page, hash: string): Promise<void> => {
  await page.addInitScript(() => localStorage.setItem('gigs:test-mode', '0'));
  await page.goto(`/examples/gigs/${hash}`);
};

const tagOf = (event: RelayEvent | undefined, name: string): string | undefined =>
  event?.tags.find(([tag]) => tag === name)?.[1];

test('A gig without performers can be edited and saved (#750)', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  await signIn(keys.a);
  const start = Math.floor(Date.now() / 1000) + 86_400;
  seedEvent(relay, keys.a, {
    kind: TIMED,
    created_at: start - 2 * 86_400,
    content: 'Doors at eight.',
    tags: [
      ['d', 'no-performers'],
      ['title', 'Gig A'],
      ['start', String(start)],
      ['start_tzid', 'Europe/Prague'],
      ['D', String(Math.floor(start / 86_400))],
      ['l', 'gigs-gig-v1', 'stufftr'],
      ['L', 'stufftr'],
    ],
  });
  await openGigs(page, `#/event/${TIMED}:${keys.a.pubkey}:no-performers`);
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  const form = page.locator('.view-inline-composer');
  await form.getByRole('textbox', { name: 'Title' }).fill('Gig B');
  await form.getByRole('button', { name: 'Publish the changes' }).click();
  const newest = () =>
    relay
      .events()
      .filter((event) => event.kind === TIMED)
      .sort((a, b) => b.created_at - a.created_at)[0];
  await expect.poll(() => tagOf(newest(), 'title')).toBe('Gig B');
  expect(newest()?.content).toBe('Doors at eight.');
  await shot('edited');
});
