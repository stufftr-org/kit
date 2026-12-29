/**
 * #729 "Never seen in a real browser": the dashboard demo's header links; a form on a page (#799)
 */
import type { Locator, Page } from '@playwright/test';
import { DEMO, openDemo, pasteManifest } from './support/demo';
import { expect, test } from './support/fixtures';

test("The dashboard demo's header links: the URL stays on the one clicked, also after scrolling", async ({
  page,
  shot,
}) => {
  await page.goto(DEMO);
  const nav = page.getByRole('navigation', { name: 'Sections' });
  const links = nav.getByRole('link');
  const names = await links.allTextContents();
  expect(names.length).toBeGreaterThan(1);
  for (const name of names) {
    const link = nav.getByRole('link', { name, exact: true });
    const hash = (await link.getAttribute('href')) ?? '';
    await link.click();
    await expect(page, `${name}: the URL names it`).toHaveURL(new RegExp(`${hash}$`));
    // After the scroll there has ended
    await page.waitForTimeout(1_500);
    await expect
      .soft(page, `${name}: still named once the page stopped scrolling`)
      .toHaveURL(new RegExp(`${hash}$`));
    // And after scrolling a little by hand
    await page.evaluate(() => window.scrollBy(0, 300));
    await page.waitForTimeout(1_000);
    await expect
      .soft(page, `${name}: still named after scrolling`)
      .toHaveURL(new RegExp(`${hash}$`));
  }
  await shot('after the last link');
});

/** A page with a list and the form that makes its posts, written inline */
const PAGE_WITH_LIST_AND_FORM = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'test-notes',
  version: '0.1.0',
  metadata: { name: 'Test notes' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: { type: 'StrSection', props: { label: 'Test notes' }, children: ['note', 'list'] },
          note: { type: 'StrPost', props: { title: 'Add a note' }, children: ['text', 'stars'] },
          text: {
            type: 'StrTextarea',
            props: {
              label: 'Your note',
              type: 'string',
              mapTo: [{ kind: 1, target: 'content' }],
            },
          },
          stars: {
            type: 'StrStars',
            props: {
              label: 'How good',
              type: 'number',
              schema: { minimum: 1, maximum: 5 },
              mapTo: [{ kind: 1, target: 'tag', tagName: 'rating' }],
            },
          },
          list: { type: 'StrFeed', props: { kinds: [1], manifests: ['test-notes#note'] } },
        },
      },
    },
  ],
};

/** The same page with its form behind a button */
const PAGE_WITH_BUTTON = structuredClone(PAGE_WITH_LIST_AND_FORM);
Object.assign(PAGE_WITH_BUTTON.body[0]?.spec.elements ?? {}, {
  page: { type: 'StrSection', props: { label: 'Test notes' }, children: ['add', 'list'] },
  add: { type: 'StrDialogButton', props: { label: 'Add a note' }, children: ['note'] },
});

/** Opens the demo with a manifest, publishing for real: to the local relay only */
async function openPublishing(page: Page, manifest: unknown): Promise<Locator> {
  await openDemo(page, { keeper: false });
  await page.evaluate(async () => {
    const kit = await import(`${location.origin}/stufftr.js`);
    kit.setDryRun(false);
  });
  return pasteManifest(page, manifest);
}

test('A form on a page publishes, and the list on the page shows the post (#799)', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  await signIn(keys.a);
  const preview = await openPublishing(page, PAGE_WITH_LIST_AND_FORM);
  const list = preview.locator('str-post-feed').first();
  await expect(preview.getByLabel('Your note')).toBeVisible();
  await preview.getByLabel('Your note').fill('A note from the page');
  await preview.getByRole('button', { name: 'Publish', exact: true }).first().click();
  await expect
    .poll(() => relay.events().find((e) => e.content === 'A note from the page')?.tags)
    .toContainEqual(['l', 'test-notes#note', 'stufftr']);
  await expect(list.getByText('A note from the page')).toBeVisible();
  // Drawn with the page's own form, which isn't published
  await expect(list.getByText('couldn’t be found')).toHaveCount(0);
  await list.scrollIntoViewIfNeeded();
  await shot('the post in the list');
});

test('A form behind a button: the dialog keeps what was typed, and closes once published (#930)', async ({
  page,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const preview = await openPublishing(page, PAGE_WITH_BUTTON);
  const open = preview.getByRole('button', { name: 'Add a note' });
  const note = preview.getByLabel('Your note');
  await expect(note).toBeHidden();
  await open.click();
  await note.fill('A note from the dialog');
  await shot('the dialog');
  await page.keyboard.press('Escape');
  await expect(note).toBeHidden();
  await open.click();
  await expect(note).toHaveValue('A note from the dialog');
  await preview.getByRole('button', { name: 'Publish', exact: true }).first().click();
  await expect(note).toBeHidden();
  await expect(preview.getByText('Published.')).toBeVisible();
  const list = preview.locator('str-post-feed').first();
  await expect(list.getByText('A note from the dialog')).toBeVisible();
  await shot('after publishing');
  // Ready for the next one
  await open.click();
  await expect(note).toHaveValue('');
});
