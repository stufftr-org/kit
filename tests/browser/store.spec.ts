/** The store of published manifests, made of manifests alone (#851, docs/guide/example-store.md) */

import { expect, test } from './support/fixtures';
import { exampleManifest, seedManifest } from './support/seed';

test('A reader finds a manifest in the store, opens it and reviews it once', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const reviewed = seedManifest(relay, keys.b, exampleManifest('beerReviewV1.json'));
  for (const file of ['manifestReviewV1.json', 'manifestPageV1.json'])
    seedManifest(relay, keys.b, exampleManifest(file));
  const src = seedManifest(relay, keys.b, exampleManifest('manifestStoreV1.json'));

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
  expect(reviews().at(-1)?.tags).toContainEqual(['s', '4']);
  await page.getByRole('button', { name: 'Close' }).first().click();
  await store.getByText('Beer Review').first().click();
  // Drawn as a review, not as the beer review it is about (#1113)
  await expect(page.getByText('Good for tastings, less for bars').first()).toBeVisible();
  await shot('reviews');
});
