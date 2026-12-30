/**
 * #729 "Manifest creator" (test mode ticked at the top first)
 */

import {
  editAs,
  elementLabel,
  jsonBox,
  listTab,
  openCreator,
  openExample,
  publishManifest,
  selectElement,
  showEditor,
  showElementForm,
  showPreview,
  showTree,
} from './support/creator';
import { editInMenu } from './support/demo';
import { expect, itemOf, test } from './support/fixtures';
import { exampleManifest, seedManifest } from './support/seed';

test('Open an example, change it, publish in test mode', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  await signIn(keys.a);
  const creator = await openCreator(page);
  await openExample(creator, 'Location Review');

  // Change a label: the preview follows
  await selectElement(creator, 'review');
  const label = creator.properties.getByRole('textbox', { name: 'Label label' });
  await label.fill('Your verdict');
  await label.press('Tab'); // a change is applied when the field is left
  await expect(creator.publishLine).toHaveText('Publishes a new post type');
  await showPreview(page);
  await expect(creator.preview.getByText('Your verdict').first()).toBeVisible();
  await showEditor(page);
  await creator.publishLine.scrollIntoViewIfNeeded();
  await shot('changed');

  await publishManifest(creator);
  // Test mode signs without sending: logged in the header, no post reaches a relay
  // (sync, on since the page opened signed in, may have put its own key there)
  await expect(page.locator('header').getByText(/1 test event/)).toBeVisible();
  const isSyncKey = (tags: string[][]) => tags.some(([, d]) => d?.startsWith('evolustr:'));
  expect(relay.events().filter(({ tags }) => !isSyncKey(tags))).toEqual([]);
  await shot('published in test mode');
});

test('"Mine" and "Everyone\'s"', async ({ page, signIn, keys, relay, shot }) => {
  seedManifest(relay, keys.a, exampleManifest('blogPostV1.json'));
  seedManifest(relay, keys.b, exampleManifest('cafeReviewV1.json'));
  await signIn(keys.a);
  const creator = await openCreator(page);
  // The app learns who is signed in from the signer: publish once in test mode
  await publishManifest(creator);
  await expect(page.locator('header').getByText(/1 test event/)).toBeVisible();

  const mine = await listTab(creator, 'Mine');
  await expect(mine.getByText('Blog Post').first()).toBeVisible();
  await expect(mine.getByText('Cafe Review')).toHaveCount(0);
  await mine.scrollIntoViewIfNeeded();
  await shot('mine');

  const all = await listTab(creator, 'Everyone’s');
  await expect(all.getByText('Blog Post').first()).toBeVisible();
  await expect(all.getByText('Cafe Review').first()).toBeVisible();
  await shot('everyone');

  // Edit opens it in the editor
  await editInMenu(itemOf(all, 'Cafe Review'));
  await expect(creator.editor.getByRole('textbox', { name: 'Id id' })).toHaveValue(
    'cafe-review-v1'
  );
});

test('Form / JSON: a typo in body', async ({ page, shot }) => {
  const creator = await openCreator(page);
  await openExample(creator, 'Location Review');
  await editAs(creator, 'JSON');
  const box = jsonBox(creator);
  const text = await box.inputValue();
  expect(text).toContain('"body"');
  await box.fill(text.replace('"body"', '"bdoy"'));
  await expect(
    creator.editor
      .getByText(/body/i)
      .filter({ hasText: /required|missing|must|needs|unknown/i })
      .first()
  ).toBeVisible();
  await shot('error');

  // The form kept its values
  await editAs(creator, 'Form');
  await expect(creator.editor.getByRole('textbox', { name: 'name', exact: true })).toHaveValue(
    'Location Review'
  );
  await expect(creator.tree.getByRole('treeitem', { name: /^review \(/ })).toBeVisible();
});

test('Tree: add, move, remove, deselect', async ({ page, shot }) => {
  const creator = await openCreator(page);
  await openExample(creator, 'Location Review');
  const items = creator.tree.getByRole('treeitem');
  const ids = async () => {
    await showTree(creator);
    return (await items.allTextContents())
      .map((t) => t.split(' (')[0]?.trim())
      .filter((t) => t && !t.startsWith('Add'));
  };

  // Move review up and down
  await selectElement(creator, 'review');
  const before = await ids();
  await showElementForm(creator);
  await creator.properties.getByRole('button', { name: 'Move up', exact: true }).click();
  await expect.poll(ids).not.toEqual(before);
  expect((await ids()).indexOf('review')).toBe(before.indexOf('review') - 1);
  await showElementForm(creator);
  await creator.properties.getByRole('button', { name: 'Move down', exact: true }).click();
  await expect.poll(ids).toEqual(before);

  // Add with "+": a new element under post
  await creator.tree.getByRole('treeitem', { name: /^Add an element to post/ }).click();
  await creator.tree.page().getByRole('combobox', { name: 'Type' }).selectOption('StrText');
  await creator.page.getByRole('textbox', { name: 'Id', exact: true }).fill('extra');
  await creator.page.getByRole('button', { name: 'Add an element to post' }).click();
  await expect(creator.tree.getByRole('treeitem', { name: /^extra \(/ })).toBeVisible();
  await shot('added');

  // Remove it
  await selectElement(creator, 'extra');
  await showElementForm(creator);
  await creator.properties.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(creator.tree.getByRole('treeitem', { name: /^extra \(/ })).toHaveCount(0);

  // Click the selected element again: deselected
  await selectElement(creator, 'review');
  await showTree(creator);
  await elementLabel(creator, 'review').click();
  await expect(creator.properties.getByRole('heading', { level: 3 })).toHaveCount(0);
  await shot('deselected');
});

test('Two panels on a notebook, three on a wide screen, tabs on a phone', async ({
  page,
  viewport,
  shot,
}) => {
  const creator = await openCreator(page);
  await openExample(creator, 'Location Review');
  const box = async (l: import('@playwright/test').Locator) =>
    (await l.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };

  if ((viewport?.width ?? 0) < 640) {
    // A phone: "Editor | Preview" directly under the Embed box, near the top
    const tabs = page.locator('.creator-tabs');
    await expect(tabs).toBeVisible();
    await expect(tabs.getByRole('button', { name: 'Editor' })).toBeVisible();
    await expect(tabs.getByRole('button', { name: 'Preview' })).toBeVisible();
    expect((await box(tabs)).y).toBeLessThan(viewport?.height ?? 844);
    await expect(creator.preview).toBeHidden();
    await shot('phone, editor');
    await tabs.getByRole('button', { name: 'Preview' }).click();
    await expect(creator.preview).toBeVisible();
    await expect(creator.editor).toBeHidden();
    await shot('phone, preview');
    return;
  }

  // A notebook (1280): editor and preview side by side, the tree and the element's form stacked
  await page.setViewportSize({ width: 1280, height: 900 });
  await selectElement(creator, 'review');
  let editor = await box(creator.editor);
  let preview = await box(creator.preview);
  expect(preview.x).toBeGreaterThan(editor.x + editor.width - 1);
  await shot('notebook');

  // A wide screen: the tree and the element's form side by side, beside the preview
  await page.setViewportSize({ width: 2200, height: 1100 });
  await page.waitForTimeout(300);
  editor = await box(creator.editor);
  preview = await box(creator.preview);
  const tree = await box(creator.tree);
  const properties = await box(creator.properties);
  expect(preview.x).toBeGreaterThan(editor.x + editor.width - 1);
  expect(properties.x, 'the form beside the tree').toBeGreaterThan(tree.x + tree.width - 1);
  await shot('wide');
});

test('Preview: New post / Editing / Viewing', async ({ page, shot }) => {
  const creator = await openCreator(page);
  await openExample(creator, 'Location Review');
  await showPreview(page);
  const modes = creator.preview.getByRole('group', { name: 'Preview' });
  for (const mode of ['New post', 'Editing', 'Viewing']) {
    await modes.getByRole('button', { name: mode }).click();
    await expect(modes.getByRole('button', { name: mode })).toHaveAttribute('aria-pressed', 'true');
    const publish = creator.preview.getByRole('button', { name: /^Publish|^Update|^Save/ });
    if (mode === 'Viewing') await expect(publish).toHaveCount(0);
    else await expect(publish.first()).toBeVisible();
    await shot(mode);
  }
});
