/**
 * #729 "Never seen in a real browser": the post options form of Share's presets, for the venue
 * review (tools/manifest-creator/lib/manifests/venueReviewV1.json)
 */
import { expect, test } from './support/fixtures';
import { exampleManifest, seedManifest } from './support/seed';

const VENUE_REVIEW = exampleManifest('venueReviewV1.json');
/** The venue review's fields, by label */
const FIELDS = ['Review', 'Rating', 'Venue', 'Save the venue to lists', 'Photos', 'Links', 'Tags'];
const FIXED_TEXT = 'Fixed by the preset';

test('The post options form (presets)', async ({ page, relay, keys, shot }) => {
  const address = seedManifest(relay, keys.b, VENUE_REVIEW);
  await page.goto('/examples/pwa-share/');
  await page.getByRole('button', { name: 'New preset' }).click();
  await expect(page.getByRole('dialog', { name: 'Post preset' })).toBeVisible();
  // The post type as JSON, as the box offers
  const postType = page.getByRole('textbox', { name: 'Post type' });
  await postType.fill(JSON.stringify(VENUE_REVIEW, null, 2));
  await page.getByRole('textbox', { name: /^Name/ }).click(); // leaves the box: the forms follow

  // Fixed and Hidden list the venue review's fields (each twice: once per option); Hide the parts
  const box = (name: string, nth: number) =>
    page.getByRole('checkbox', { name, exact: true }).nth(nth);
  for (const key of ['readonlyFields', 'hideFields', 'hideParts']) {
    await expect(page.getByText(key, { exact: true })).toBeVisible();
  }
  for (const field of FIELDS) {
    await expect(page.getByRole('checkbox', { name: field, exact: true })).toHaveCount(2);
  }

  // Several in each: fix Review and Rating, hide Tags and Links, leave out the ⋯ menu and more
  const fixed = [box('Review', 0), box('Rating', 0)];
  const hidden = [box('Tags', 1), box('Links', 1)];
  const hide = [box('the publish format choice', 0), box('the ⋯ menu', 0)];
  for (const choice of [...fixed, ...hidden, ...hide]) {
    await choice.scrollIntoViewIfNeeded();
    await choice.check();
  }
  for (const choice of [...fixed, ...hidden, ...hide]) await expect(choice).toBeChecked();
  // The fixed review's text, filled in first
  // (The dialog's content is slotted: found from the page, the dialog's form comes first)
  await page
    .getByRole('textbox', { name: /^Review/ })
    .first()
    .fill(FIXED_TEXT);
  await box('Review', 0).scrollIntoViewIfNeeded();
  await shot('options');

  await page.getByRole('textbox', { name: /^Name/ }).fill('Test venue review');
  await page.getByRole('button', { name: 'Save preset' }).click();
  // Soft: a manifest with a body (the new format) should save as JSON too
  const dialog = page.getByRole('dialog', { name: 'Post preset' });
  await expect.soft(dialog, 'saved with the post type as JSON').toBeHidden();
  if (await dialog.isVisible()) {
    await shot('JSON post type refused');
    // Go on with the post type's address (published on the local relay)
    await postType.fill(address);
    await page.getByRole('textbox', { name: /^Name/ }).click();
    await expect(page.getByRole('checkbox', { name: 'Review', exact: true })).toHaveCount(2);
    for (const choice of [...fixed, ...hidden, ...hide]) await choice.check();
    await page
      .getByRole('textbox', { name: /^Review/ })
      .first()
      .fill(FIXED_TEXT);
    await page.getByRole('button', { name: 'Save preset' }).click();
  }
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('combobox', { name: 'Post as' })).toContainText('Test venue review');

  // The post as the preset says: Review fixed with its text, Tags and Links hidden, no ⋯ menu
  const post = page.locator('#composer');
  // Fixed: shown as values, not inputs
  await expect(post.getByText(FIXED_TEXT)).toBeVisible();
  await expect(post.getByRole('textbox', { name: /^Review/ })).toHaveCount(0);
  await expect(post.getByRole('spinbutton', { name: 'Rating value' })).toHaveCount(0);
  // Not fixed: still inputs
  await expect(post.getByRole('textbox', { name: /Search for a venue/ })).toBeEditable();
  // Hidden: Tags and Links (and their buttons above the text); left out: the ⋯ menu
  await expect(post.getByText('Tags', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(post.getByText('Links', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(post.getByRole('button', { name: 'More', exact: true })).toHaveCount(0);
  await shot('post with the preset');

  // Edit shows the choices again
  await page.getByRole('button', { name: 'Edit' }).click();
  for (const choice of [...fixed, ...hidden, ...hide]) await expect(choice).toBeChecked();
  await expect(box('Venue', 0)).not.toBeChecked();
  await expect(box('Venue', 1)).not.toBeChecked();
});
