/**
 * Steps in the manifest creator (`/manifest-creator/`), as #729's how-to describes them
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { menuItem, openMenu } from './demo';

export const CREATOR = '/manifest-creator/';

export interface Creator {
  page: Page;
  /** The editor's column (example picker, the manifest's form, the lists) */
  editor: Locator;
  /** The preview's column */
  preview: Locator;
  tree: Locator;
  properties: Locator;
  /** The line above the editor's Publish (#701) */
  publishLine: Locator;
  publish: Locator;
}

export async function openCreator(page: Page, { testMode = true } = {}): Promise<Creator> {
  await page.goto(CREATOR);
  const testModeBox = page.getByRole('checkbox', { name: /Test mode/ });
  await expect(testModeBox).toBeVisible();
  await testModeBox.setChecked(testMode);
  const editor = page.locator('.creator-grid > :nth-child(1)');
  return {
    page,
    editor,
    preview: page.locator('.creator-grid > :nth-child(2)'),
    tree: page.getByRole('tree', { name: 'Elements' }),
    properties: page.getByRole('region', { name: 'Properties' }),
    publishLine: editor
      .locator('p')
      .filter({ hasText: /post type|already published|Sign in to publish/ })
      .first(),
    publish: editor.getByRole('button', { name: 'Publish', exact: true }).first(),
  };
}

export async function openExample(creator: Creator, name: string): Promise<void> {
  await creator.page.getByRole('combobox', { name: 'Example' }).selectOption({ label: name });
  await expect(creator.editor.getByRole('textbox', { name: 'name', exact: true })).toHaveValue(
    name
  );
}

/** An element's label in the tree (where a click picks it, and picks it again deselects) */
export const elementLabel = (creator: Creator, id: string): Locator =>
  creator.tree
    .locator('[slot="label"]')
    .filter({ hasText: new RegExp(`^\\s*${id} \\(`) })
    .first();

/** A narrow editor shows the tree or the element ("Tree | Element"): the tree */
export async function showTree(creator: Creator): Promise<void> {
  const tree = creator.editor.getByRole('button', { name: 'Tree', exact: true });
  if (await tree.isVisible()) await tree.click();
}

/** A narrow editor: the picked element's form */
export async function showElementForm(creator: Creator): Promise<void> {
  const element = creator.editor.getByRole('button', { name: 'Element', exact: true });
  if (await element.isVisible()) await element.click();
}

/** Selects an element of the tree by its id, and shows its form */
export async function selectElement(creator: Creator, id: string): Promise<void> {
  const heading = creator.properties.getByRole('heading', { level: 3 });
  const pickedNow = async () =>
    (await heading.count()) > 0 && (await heading.innerText()).startsWith(`${id} (`);
  await showElementForm(creator);
  if (await pickedNow()) return;
  await showTree(creator);
  await elementLabel(creator, id).click();
  await showElementForm(creator);
  // It was picked already (a new element is), and the click deselected it: once more
  if (!(await pickedNow())) {
    await showTree(creator);
    await elementLabel(creator, id).click();
    await showElementForm(creator);
  }
  await expect(heading).toContainText(id);
}

/** The editor's ⋯ → Form or JSON */
export async function editAs(creator: Creator, view: 'Form' | 'JSON'): Promise<void> {
  const composer = creator.editor.locator('.manifest-composer');
  await openMenu(composer);
  await menuItem(composer, new RegExp(`${view}$`)).click();
}

/** The editor's JSON box (after `editAs(…, 'JSON')`) */
export const jsonBox = (creator: Creator): Locator =>
  creator.editor.locator('.manifest-composer').getByRole('textbox').first();

/** A list tab under "Published post types and pages" */
export async function listTab(creator: Creator, tab: 'Mine' | 'Everyone’s'): Promise<Locator> {
  await creator.editor.getByRole('tab', { name: tab }).click();
  return creator.editor.locator(`str-section#${tab === 'Mine' ? 'mine' : 'all'}`);
}

/** The editor's Publish, through "Publish with warnings?" when it asks */
export async function publishManifest(creator: Creator): Promise<void> {
  await creator.publish.scrollIntoViewIfNeeded();
  await creator.publish.click();
  const anyway = creator.page.getByRole('button', { name: 'Publish anyway' });
  await anyway.click({ timeout: 3000 }).catch(() => undefined);
}

/** On a phone: the Preview tab ("Editor | Preview") */
export async function showPreview(page: Page): Promise<void> {
  const tabs = page.locator('.creator-tabs');
  if (await tabs.isVisible()) await tabs.getByRole('button', { name: 'Preview' }).click();
}

/** On a phone: the Editor tab */
export async function showEditor(page: Page): Promise<void> {
  const tabs = page.locator('.creator-tabs');
  if (await tabs.isVisible()) await tabs.getByRole('button', { name: 'Editor' }).click();
}
