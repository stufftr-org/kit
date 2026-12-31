/** An event suggested for somebody's calendar, and what its owner does with it (#1029) */
import type { Page } from '@playwright/test';
import { menuItem, openMenu } from './support/demo';
import { expect, test } from './support/fixtures';
import { seedEvent } from './support/seed';
import { throwawayKey, useTestSigner } from './support/testSigner';

const DAY = 24 * 60 * 60;

/** The gigs app, publishing (its test mode is on by default) */
async function openGigs(page: Page) {
  await page.addInitScript(() => localStorage.setItem('gigs:test-mode', '0'));
  await page.goto('/examples/gigs/');
}

/** The calendar's suggestions, on a page that has the calendar's elements */
async function showSuggestions(page: Page, address: string) {
  await page.evaluate((calendar) => {
    const element = document.createElement('str-calendar-suggestions');
    document.body.prepend(Object.assign(element, { address: calendar }));
  }, address);
  return page.locator('str-calendar-suggestions');
}

test('Suggesting an event for a calendar; its owner adds one and declines one (#1029)', async ({
  page,
  relay,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  const bob = throwawayKey();
  const now = Math.floor(Date.now() / 1000);
  const punk = `31924:${keys.b.pubkey}:punk`;
  const gig = (d: string, title: string, days: number, extra: string[][] = []) => {
    const start = now + days * DAY;
    seedEvent(relay, bob, {
      kind: 31923,
      created_at: now,
      content: 'Loud.',
      tags: [
        ['d', d],
        ['title', title],
        ['start', String(start)],
        ['D', String(Math.floor(start / DAY))],
        ['t', 'punk'],
        ...extra,
      ],
    });
  };
  gig('faust', 'Faust live', 3);
  gig('asked', 'Asked for by Bob', 4, [['a', punk]]);
  seedEvent(relay, keys.b, {
    kind: 31924,
    created_at: now,
    content: '',
    tags: [
      ['d', 'punk'],
      ['title', 'Punk in Prague'],
    ],
  });
  seedEvent(relay, keys.a, { kind: 3, created_at: now, content: '', tags: [['p', keys.b.pubkey]] });
  seedEvent(relay, keys.b, { kind: 3, created_at: now, content: '', tags: [['p', keys.a.pubkey]] });

  await signIn(keys.a);
  await openGigs(page);
  await page.evaluate((address) => {
    const element = document.createElement('str-calendar-event');
    document.body.prepend(Object.assign(element, { address }));
  }, `31923:${bob.pubkey}:faust`);
  const event = page.locator('str-calendar-event').first();
  await openMenu(event);
  await menuItem(page, 'Suggest for a calendar').click();
  const suggest = page.locator('str-calendar-suggest');
  await suggest.getByRole('radio', { name: 'Punk in Prague' }).check();
  await suggest.getByRole('textbox', { name: 'Why? (optional)' }).fill('Great in May');
  await shot('Suggest');
  await suggest.getByRole('button', { name: 'Suggest', exact: true }).click();
  await expect(suggest.getByText('Suggested for “Punk in Prague”.')).toBeVisible();
  const comment = relay.events().find((e) => e.kind === 1111 && e.pubkey === keys.a.pubkey);
  expect(comment?.content).toMatch(/^add:events:nostr:naddr1\S+\nGreat in May$/);

  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  await openGigs(pageB);
  const list = await showSuggestions(pageB, punk);
  const faust = list.getByRole('listitem').filter({ hasText: 'Great in May' });
  await expect(faust.getByText('Faust live')).toBeVisible();
  await shot('Suggested', pageB);
  await faust.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(list.getByText('Added to the calendar')).toBeVisible();
  await expect(faust).toHaveCount(0);
  const calendars = () =>
    relay.events().filter((e) => e.kind === 31924 && e.pubkey === keys.b.pubkey);
  expect(calendars().some((e) => JSON.stringify(e.tags).includes(':faust'))).toBe(true);

  // Bob isn't followed: folded. Declined where everybody sees it
  await list.getByText('By people the owner doesn’t follow (1)').click();
  const asked = list.getByRole('listitem').filter({ hasText: 'Asked for by its author' });
  await asked.getByRole('button', { name: 'Decline with 👎, public' }).click();
  await list.getByText('Declined (1)').click();
  await expect(asked.getByText('Asked for by Bob')).toBeVisible();
  await shot('Declined', pageB);
  expect(relay.events().some((e) => e.kind === 7 && e.content === '👎')).toBe(true);
});
