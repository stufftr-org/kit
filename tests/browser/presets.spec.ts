/**
 * #729 "Never seen in a real browser": the post options form of Share's presets
 */
import { expect, test } from './support/fixtures';

test('The post options form (presets)', async ({ page, shot }) => {
  await page.goto('/examples/pwa-share/');
  await page.getByRole('button', { name: 'New preset' }).click();
  await expect(page.getByRole('dialog', { name: 'Post preset' })).toBeVisible();
  // A plain note's form: the post type left empty
  await expect(page.getByRole('textbox', { name: 'Post type' })).toHaveValue('');

  // Fixed and Hidden list the same fields; Hide the form's parts. Several in each.
  const box = (name: string, nth: number) =>
    page.getByRole('checkbox', { name, exact: true }).nth(nth);
  const fixed = [box('Post', 0), box('Tags', 0)];
  const hidden = [box('Media', 1), box('Mentions', 1)];
  const hide = [box('the publish format choice', 0), box('the ⋯ menu', 0)];
  // Each option's label carries its key (`code`)
  for (const key of ['readonlyFields', 'hideFields', 'hideParts']) {
    await expect(page.getByText(key, { exact: true })).toBeVisible();
  }
  await expect(page.getByText(/^\s*Fixed/).first()).toBeVisible();
  await expect(page.getByText(/^\s*Hidden/).first()).toBeVisible();
  await expect(page.getByText(/^\s*Hide\b/).first()).toBeVisible();
  for (const choice of [...fixed, ...hidden, ...hide]) {
    await choice.scrollIntoViewIfNeeded();
    await choice.check();
  }
  for (const choice of [...fixed, ...hidden, ...hide]) await expect(choice).toBeChecked();
  await hide[0]?.scrollIntoViewIfNeeded();
  await shot('options');

  // Saved as chosen: Edit shows them again
  const name = page.getByRole('textbox', { name: /^Name/ });
  await name.fill('Test preset');
  await page.getByRole('button', { name: 'Save preset' }).click();
  await expect(page.getByRole('dialog', { name: 'Post preset' })).toBeHidden();
  await expect(page.getByRole('combobox', { name: 'Post as' })).toContainText('Test preset');
  await page.getByRole('button', { name: 'Edit' }).click();
  for (const choice of [...fixed, ...hidden, ...hide]) await expect(choice).toBeChecked();
  await expect(box('Links', 0)).not.toBeChecked();
  await expect(box('Links', 1)).not.toBeChecked();
});
