/** The store of published manifests, made of manifests alone (#851, docs/guide/example-store.md) */

import { expect, test } from './support/fixtures';
import { exampleManifest, seedEvent, seedManifest } from './support/seed';
import { type TestKey, throwawayKey } from './support/testSigner';

test('A reader finds a manifest in the store, opens it and reviews it once', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const beer = exampleManifest('beerReviewV1.json');
  const reviewed = seedManifest(relay, keys.b, beer);
  const versionId = () =>
    relay
      .events()
      .filter(({ tags }) => tags.some(([k, v]) => k === 'd' && reviewed.endsWith(`:${v}`)))
      .sort((a, b) => b.created_at - a.created_at)[0]?.id;
  for (const file of ['manifestReviewV1.json', 'manifestPageV1.json'])
    seedManifest(relay, keys.b, exampleManifest(file));
  const src = seedManifest(relay, keys.b, exampleManifest('manifestStoreV1.json'));

  // Reviews of an earlier version, and by an app that doesn't say of which one
  const written = (content: string, person: TestKey, tags: string[][]) =>
    seedEvent(relay, person, {
      kind: 34259,
      created_at: Math.floor(Date.now() / 1000) - 60,
      content,
      tags: [
        ['d', `manifest:${reviewed}`],
        ['a', reviewed],
        ['s', '3'],
        ['l', 'manifest-review-v1', 'stufftr'],
        ...tags,
      ],
    });
  written('Too many fields', keys.b, [
    ['e', 'a'.repeat(64)],
    ['version', String(beer.version)],
  ]);
  written('From another app', throwawayKey(), []);

  await page.goto('/examples/dashboard-demo/');
  await page.evaluate(async (address) => {
    const kit = await import(`${location.origin}/stufftr.js`);
    const store = document.createElement('str-dashboard');
    kit.registerManifestOpener((what: { address?: string }) => {
      store.dataset.opened = what.address;
    });
    store.style.cssText =
      'position:fixed;inset:0;z-index:9999;overflow:auto;padding:1rem;background:var(--str-color-surface)';
    store.id = 'store';
    store.setAttribute('src', address);
    document.body.append(store);
  }, src);
  const store = page.locator('#store');
  await expect(store.getByText('Beer Review').first()).toBeVisible();
  await shot('store');

  await store.getByText('Beer Review').first().click();
  await page.getByRole('button', { name: 'Open', exact: true }).first().click();
  await expect(store).toHaveAttribute('data-opened', reviewed);

  const reviews = () => relay.events().filter(({ kind }) => kind === 34259);
  const write = async (text: string) => {
    await page.getByRole('button', { name: 'Write a review' }).first().click();
    // Slotted into the dialog, so not found by the dialog's role
    const form = page.locator('str-compose-linked str-dialog str-post');
    await form.getByRole('textbox', { name: 'Review' }).fill(text);
    await form.getByRole('spinbutton').first().fill('4');
    await shot(`review ${text}`);
    await form.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect
      .poll(() => reviews().some(({ content }) => content === text), { timeout: 20_000 })
      .toBe(true);
  };
  await write('Good for tastings');
  await write('Good for tastings, less for bars');
  // Both name the manifest in their d tag, so the second replaces the first
  const dTags = reviews().map(({ tags }) => tags.find(([name]) => name === 'd')?.[1]);
  expect(new Set(dTags)).toEqual(new Set([`manifest:${reviewed}`]));
  const { tags = [] } = reviews().at(-1) ?? {};
  expect(tags).toContainEqual(['s', '4']);
  // Which version it is about: the event's id, and the number for people
  expect(tags).toContainEqual(['e', versionId()]);
  expect(tags).toContainEqual(['version', beer.version]);
  await page.getByRole('button', { name: 'Close' }).first().click();
  await store.getByText('Beer Review').first().click();
  // Drawn as a review, not as the beer review it is about (#1113)
  await expect(page.getByText('Good for tastings, less for bars').first()).toBeVisible();
  const list = (name: string) => page.locator('str-feed').filter({ hasText: name });
  await expect(list('All reviews').getByText('Too many fields').first()).toBeVisible();
  await expect(list('All reviews').getByText('From another app').first()).toBeVisible();
  const current = list('Reviews of this version');
  await expect(current.getByText('Good for tastings, less for bars').first()).toBeVisible();
  await expect(current.getByText('Too many fields')).toHaveCount(0);
  await expect(current.getByText('From another app')).toHaveCount(0);
  await shot('reviews');
});
