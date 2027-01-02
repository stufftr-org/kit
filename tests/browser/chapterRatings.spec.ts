/** A review with points for its chapters, read from its text (#1045): written, shown, edited */

import { editInMenu } from './support/demo';
import { expect, test } from './support/fixtures';
import { exampleManifest, seedEvent, seedManifest } from './support/seed';

const ABSINTHE = 'talewanderer';

test('The points in the text are listed while writing, published by name and read again on an edit', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const address = `30818:${keys.b.pubkey}:${ABSINTHE}`;
  seedEvent(relay, keys.b, {
    kind: 30818,
    created_at: Math.floor(Date.now() / 1000) - 600,
    content: 'Absinthe.',
    tags: [
      ['d', ABSINTHE],
      ['title', 'Talewanderer'],
    ],
  });
  const postType = seedManifest(relay, keys.b, exampleManifest('absintheTastingV1.json'));
  await page.goto('/examples/dashboard-demo/');
  const place = (attributes: Record<string, string>, values?: Record<string, unknown>) =>
    page.evaluate(
      ([attrs, given]) => {
        document.querySelector('#tasting')?.remove();
        const post = Object.assign(document.createElement('str-post'), { id: 'tasting' }, given);
        post.style.cssText =
          'position:fixed;inset:0;z-index:99;overflow:auto;padding:1rem;background:var(--str-color-surface)';
        for (const [name, value] of Object.entries(attrs)) post.setAttribute(name, value);
        document.body.append(post);
      },
      [attributes, values ? { values } : {}] as const
    );
  const tasting = page.locator('#tasting');
  const points = tasting.locator('str-chapter-ratings-view').filter({ visible: true });
  const newest = () =>
    relay
      .events()
      .filter((event) => event.kind === 34259)
      .sort((a, b) => b.created_at - a.created_at)[0];
  const ratings = () => newest()?.tags.filter(([name]) => name === 'rating');

  await place(
    { mode: 'compose', 'post-type': postType },
    { absinthe: [{ dTag: ABSINTHE, resolvedPubkey: keys.b.pubkey, externalIds: [] }], rating: 4 }
  );
  // It starts with the headings, each with a place for its points
  await expect(points).toContainText('Celkový dojem');
  await expect(points).toContainText('No line like 1/20 yet');
  const text = tasting.getByRole('textbox', { name: 'Recenze' });
  const put = async (line: string, given: string, remove = 0) => {
    await text.getByText(line, { exact: true }).first().click();
    await page.keyboard.press('Home');
    for (let i = 0; i < remove; i++) await page.keyboard.press('Delete');
    await page.keyboard.type(given);
  };
  await put('/10', '10');
  await put('/20', '15');
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('## Taste\n13/20');
  await expect(points).toContainText('Average of the chapters');
  await expect(points).toContainText('88 %');
  await expect(points).toContainText('no such chapter: Taste');
  await points.scrollIntoViewIfNeeded();
  await shot('writing');
  await tasting.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(ratings).toEqual([
    ['rating', '0.800'],
    ['rating', '0.875', 'average'],
    ['rating', '1.000', 'color'],
    ['rating', '0.750', 'aroma'],
  ]);
  expect(newest()?.tags).toContainEqual(['a', address]);

  const review = `34259:${keys.a.pubkey}:absinthe:${address}`;
  await place({ mode: 'view', address: review, 'post-type': postType });
  await expect(points).toContainText('15/20');
  await expect(tasting.getByRole('heading', { name: 'Barva' })).toBeVisible();
  await shot('shown');
  await editInMenu(tasting);
  await put('10/10', '', 2);
  await put('15/20', '0', 2);
  await tasting.getByRole('button', { name: 'Publish the changes' }).click();
  await expect.poll(ratings).toEqual([
    ['rating', '0.800'],
    ['rating', '0.000', 'average'],
    ['rating', '0.000', 'aroma'],
  ]);
  await expect(points).toContainText('0/20');
});
