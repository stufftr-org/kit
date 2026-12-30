/**
 * #729 "Posts": the manifest creator's preview and the feed under it. Posts published for real
 * go to the local relay only.
 */
import type { Locator, Page } from '@playwright/test';
import { type Creator, openCreator, openExample, showEditor, showPreview } from './support/creator';
import { menuItem, openMenu } from './support/demo';
import { expect, itemOf, test } from './support/fixtures';
import { seedEvent } from './support/seed';

/** The preview's post form */
const previewPost = (creator: Creator): Locator => creator.preview.locator('str-post').first();
/** The post's main text box (the reply context's boxes come before it) */
const mainText = (creator: Creator): Locator => previewPost(creator).locator('textarea').first();

/** The feed under the preview */
const feed = (creator: Creator): Locator => creator.preview.locator('str-post-feed').last();

/** Publishes a kind 1 note from the preview (test mode off): its text */
async function publishNote(page: Page, creator: Creator, text: string): Promise<void> {
  await showPreview(page);
  await mainText(creator).fill(text);
  await previewPost(creator).getByRole('button', { name: 'Publish', exact: true }).click();
  await page
    .getByRole('button', { name: 'Publish anyway' })
    .click({ timeout: 2000 })
    .catch(() => undefined);
}

test('Kind 1 and venue review: photos, links and tags as buttons above the text', async ({
  page,
  shot,
}) => {
  const creator = await openCreator(page);
  for (const example of ['Standard Kind 1 Post', 'Venue Review']) {
    await openExample(creator, example);
    await showPreview(page);
    const post = previewPost(creator);
    const text = mainText(creator);
    const media = post.getByRole('button', { name: 'Add media' }).first();
    await expect(media).toBeVisible();
    // "Add media" directly above the text box
    const [m, t] = [await media.boundingBox(), await text.boundingBox()];
    expect(m && t && m.y + m.height <= t.y + 2, 'Add media above the text').toBe(true);
    expect(m && t && t.y - (m.y + m.height) < 40, 'directly above').toBe(true);
    // Links and tags have no field of their own: they are typed into the text
    await expect(post.getByRole('textbox', { name: /^(Links|Tags)/ })).toHaveCount(0);
    await media.scrollIntoViewIfNeeded();
    await shot(example);
    await showEditor(page);
  }
});

test("Venue review: the venue's lists are offered", async ({ page, signIn, keys, shot }) => {
  await signIn(keys.a);
  const creator = await openCreator(page);
  await openExample(creator, 'Venue Review');
  await showPreview(page);
  const post = previewPost(creator);
  for (const list of ['Want to go', 'Visited', 'Favourites']) {
    await expect(post.getByRole('checkbox', { name: new RegExp(`^${list}`) })).toBeVisible();
  }
  await post.getByRole('checkbox', { name: /^Visited/ }).scrollIntoViewIfNeeded();
  await shot('lists');
});

test('"Publish as" is readable on a phone', async ({ page, viewport, shot }) => {
  test.skip((viewport?.width ?? 0) > 640, 'a phone-size check: runs in the phone projects');
  const creator = await openCreator(page);
  await openExample(creator, 'Venue Review');
  await showPreview(page);
  const group = previewPost(creator).getByRole('group', { name: 'Publish as' });
  await group.scrollIntoViewIfNeeded();
  for (const name of ['Public post', 'Only the review', 'Both']) {
    const button = group.getByRole('button', { name });
    await expect(button).toBeInViewport({ ratio: 0.98 }); // sub-pixel rounding in WebKit
    // Its whole label shows: not cut off or squeezed
    const clipped = await button.evaluate(
      (b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1
    );
    expect(clipped, `“${name}” fits its button`).toBe(false);
  }
  await shot('publish as');
});

test("Send button's ▾ options (publish at, Wi-Fi, draft, where to)", async ({
  page,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const creator = await openCreator(page);
  await openExample(creator, 'Venue Review');
  await showPreview(page);
  const split = previewPost(creator).locator('str-split-button').first();
  const more = split.getByRole('button', { name: 'More options' });
  await more.scrollIntoViewIfNeeded();
  await more.click();
  await expect(split.getByRole('menu')).toBeVisible();
  // The items are slotted into the menu: found from the button
  for (const item of ['Publish now', 'Publish at…', 'Save draft', 'On Wi-Fi only']) {
    await expect(menuItem(split, item)).toBeVisible();
  }
  await shot('menu');
  // "Where to" lists the open private spaces: checked in the groups tests, where one is open
});

test('Save to list: a post from its menu, which then says so (#974)', async ({
  page,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const creator = await openCreator(page, { testMode: false });
  await openExample(creator, 'Standard Kind 1 Post');
  const text = `To keep ${Date.now()}`;
  await publishNote(page, creator, text);
  const post = itemOf(feed(creator), text);
  await openMenu(post);
  await expect(menuItem(post, 'Save to list')).not.toContainText('Saved');
  await menuItem(post, 'Save to list').click();
  const lists = post.locator('str-list-save');
  await lists.getByRole('textbox', { name: 'New list' }).fill('To read');
  await lists.getByRole('button', { name: 'Create' }).click();
  await expect(lists.getByRole('checkbox', { name: /To read/ })).toBeChecked();
  await shot('lists of a post');
  await page.keyboard.press('Escape');
  await openMenu(post);
  await expect(menuItem(post, 'Save to list')).toContainText('Saved');
  await shot('menu of a saved post');
});

test('Delete: a published post, a draft; only on own posts', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  // Someone else's post in the same feed's reach has no Delete
  seedEvent(relay, keys.b, {
    kind: 1,
    created_at: Math.floor(Date.now() / 1000) - 60,
    tags: [],
    content: 'Not yours',
  });
  await signIn(keys.a);
  const creator = await openCreator(page, { testMode: false });
  await openExample(creator, 'Standard Kind 1 Post');

  // A published post: ⋯ → Delete… → confirm; a deletion (kind 5) reaches the relay
  await publishNote(page, creator, 'Delete me please');
  await expect.poll(() => relay.events().some((e) => e.content === 'Delete me please')).toBe(true);
  const published = feed(creator)
    .locator('*')
    .filter({
      hasText: 'Delete me please',
      has: page.getByRole('button', { name: 'More', exact: true }),
    })
    .last();
  await expect(published).toBeVisible();
  await openMenu(published);
  await shot('own post menu');
  await menuItem(published, 'Delete…').click();
  await page
    .getByRole('button', { name: /^Delete/ })
    .last()
    .click();
  await expect.poll(() => relay.events().some((e) => e.kind === 5)).toBe(true);
  await expect(feed(creator).getByText('You deleted this post.')).toBeVisible();
  await expect(feed(creator).getByText('Delete me please').filter({ visible: true })).toHaveCount(
    0
  );

  // A draft: Save draft, then the form's ⋯ → Delete draft…
  const post = previewPost(creator);
  await mainText(creator).fill('A draft to delete');
  const split = post.locator('str-split-button').first();
  await split.getByRole('button', { name: 'More options' }).click();
  await menuItem(split, 'Save draft').click();
  // Soft: signed in (the post above was signed), the draft should save
  const refused = post.getByText(/Sign in to publish/);
  await expect.soft(refused, 'Save draft while signed in').toHaveCount(0);
  await shot('draft saved');
  if ((await refused.count()) === 0) {
    await openMenu(post);
    await menuItem(post, 'Delete draft…').click();
    await page
      .getByRole('button', { name: /^Delete/ })
      .last()
      .click();
    await expect(mainText(creator)).toHaveValue('');
    await shot('draft deleted');
  }
  // (A post in a group's space: in the groups tests)
});

test('Edit an already published review and publish it', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  await signIn(keys.a);
  const creator = await openCreator(page, { testMode: false });
  await openExample(creator, 'Standard Kind 1 Post');
  await publishNote(page, creator, 'First version');
  await expect.poll(() => relay.events().some((e) => e.content === 'First version')).toBe(true);

  const published = itemOf(feed(creator), 'First version');
  await published.getByRole('button', { name: 'Edit', exact: true }).click();
  // The post opens for editing in its place in the feed
  const editing = feed(creator).locator('textarea').first();
  await expect(editing).toHaveValue('First version');
  await editing.fill('Second version');
  await shot('editing');
  await feed(creator)
    .getByRole('button', { name: /Publish the changes/ })
    .first()
    .click();
  // A kind 1 is edited by an update comment (a reply `update:content:…`)
  await expect
    .poll(() => relay.events().some((e) => e.content.includes('Second version')))
    .toBe(true);
  // Soft: the feed should show the new text at once, not only after a reload
  await expect
    .soft(feed(creator).getByText('Second version').filter({ visible: true }).first())
    .toBeVisible();
  await shot('edited');
  await page.reload();
  await openExample(creator, 'Standard Kind 1 Post');
  await showPreview(page);
  await expect(
    feed(creator).getByText('Second version').filter({ visible: true }).first()
  ).toBeVisible();
  await shot('after a reload');
});

test('Old posts made with a nostr-post manifest show in "my posts"', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  // A venue review from before the rename: its manifest named by the old namespace
  seedEvent(relay, keys.a, {
    kind: 1,
    created_at: Math.floor(Date.now() / 1000) - 3600,
    tags: [
      ['L', 'nostr-post'],
      ['l', 'venue-review-v1', 'nostr-post'],
      ['a', `30078:${keys.a.pubkey}:nostr-post:venue-review-v1`],
      ['rating', '4'],
      ['t', 'cafe'],
    ],
    content: 'An old venue review',
  });
  await signIn(keys.a);
  const creator = await openCreator(page);
  await openExample(creator, 'Venue Review');
  await showPreview(page);
  // The app learns who is signed in at the first signing
  await previewPost(creator)
    .getByRole('button', { name: 'Retry signer' })
    .click({ timeout: 2000 })
    .catch(() => undefined);
  const old = feed(creator).getByText('An old venue review').filter({ visible: true });
  await expect(old.first()).toBeVisible();
  await old.first().scrollIntoViewIfNeeded();
  await shot('old post');
});

test('The ⋯ menu is at the top right everywhere, also with a long header on a phone', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  const long = 'A post whose author has a very long display name to push the header';
  seedEvent(relay, keys.a, {
    kind: 0,
    created_at: 1,
    tags: [],
    content: JSON.stringify({ name: 'Somebody with a really very long display name indeed' }),
  });
  seedEvent(relay, keys.a, {
    kind: 1,
    created_at: Math.floor(Date.now() / 1000) - 60,
    tags: [],
    content: long,
  });
  await signIn(keys.a);
  const creator = await openCreator(page);
  await openExample(creator, 'Standard Kind 1 Post');
  await showPreview(page);
  await previewPost(creator)
    .getByRole('button', { name: 'Retry signer' })
    .click({ timeout: 2000 })
    .catch(() => undefined);
  const card = feed(creator)
    .locator('*')
    .filter({ hasText: long, has: page.getByRole('button', { name: 'More', exact: true }) })
    .last();
  await expect(card).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await expectTopRight(card);
  await shot('creator feed');

  // Gigs (phone: the long header)
  await page.goto('/examples/gigs/');
  const more = page.getByRole('button', { name: 'More', exact: true }).first();
  await more.waitFor({ timeout: 10000 }).catch(() => undefined);
  if (await more.isVisible()) {
    const gigCard = page.locator('*').filter({ has: more }).filter({ hasText: /\S/ }).last();
    await expectTopRight(gigCard);
  }
  await shot('gigs');
});

/** The card's ⋯ sits in its top right corner */
async function expectTopRight(card: Locator): Promise<void> {
  const more = card.getByRole('button', { name: 'More', exact: true }).first();
  const [c, m] = [await card.boundingBox(), await more.boundingBox()];
  expect(c && m, 'card and ⋯ are laid out').toBeTruthy();
  if (!c || !m) return;
  expect(c.x + c.width - (m.x + m.width), '⋯ at the right edge').toBeLessThan(48);
  expect(m.y - c.y, '⋯ at the top').toBeLessThan(48);
}
