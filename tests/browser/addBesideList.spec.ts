/** "Add" beside the lists of an entity page: the lists show what it published (#1114) */

import { expect, test } from './support/fixtures';
import { exampleManifest, seedEvent, seedManifest } from './support/seed';

test('A review added on a beer page shows in its list and numbers, its next version in its place', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  seedEvent(relay, keys.b, {
    kind: 30818,
    created_at: Math.floor(Date.now() / 1000) - 600,
    content: 'A pale lager.',
    tags: [
      ['d', 'test-lager-beer'],
      ['title', 'Test Lager (Beer)'],
      ['L', 'stufftr'],
      ['l', 'beer-entity-v1', 'stufftr'],
    ],
  });
  seedManifest(relay, keys.b, exampleManifest('beerReviewV1.json'));
  const postType = seedManifest(relay, keys.b, exampleManifest('beerEntityV1.json'));
  await page.goto('/examples/dashboard-demo/');
  await page.evaluate(
    ([address, type]) => {
      const post = document.createElement('str-post');
      post.id = 'beer';
      post.style.cssText =
        'position:fixed;inset:0;z-index:9999;overflow:auto;padding:1rem;background:var(--str-color-surface)';
      post.setAttribute('mode', 'view');
      post.setAttribute('address', address);
      post.setAttribute('post-type', type);
      document.body.append(post);
    },
    [`30818:${keys.b.pubkey}:test-lager-beer`, postType] as const
  );
  const beer = page.locator('#beer');
  const list = beer.locator('str-post-feed').first();
  const numbers = beer.locator('str-aggregate').first();
  const form = page.locator('str-compose-linked str-dialog str-post');
  const add = async (text: string, format?: string) => {
    await beer.getByRole('button', { name: 'Add a review' }).click();
    if (format) await form.getByRole('button', { name: format }).click();
    await form.getByRole('textbox', { name: 'Review' }).fill(text);
    await form.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(form).toHaveCount(0, { timeout: 20_000 });
  };

  await add('Crisp and dry');
  await expect(list.getByText('Crisp and dry')).toBeVisible();
  await expect(numbers).toContainText('1');
  await add('Better from the tap', 'Only the review');
  await expect(list.getByText('Better from the tap')).toBeVisible();
  await expect(numbers).toContainText('2');
  // Of two versions of one second, the one with the lower id stands (TODO(#1162))
  await page.waitForTimeout(1_000);
  await add('Best from the tank', 'Only the review');
  await expect(list.getByText('Best from the tank')).toBeVisible();
  await expect(list.getByText('Better from the tap')).toHaveCount(0);
  await expect(list.getByText('Crisp and dry')).toBeVisible();
  await expect(numbers).toContainText('2');
  await shot('reviews');
});
