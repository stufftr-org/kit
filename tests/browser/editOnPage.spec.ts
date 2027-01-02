/**
 * Editing a manifest on its page (#947): pointing names an element, a press picks it and does
 * nothing else, texts are typed where they stand, and the same with the keyboard
 */
import type { Page } from '@playwright/test';
import { openCreator, openExample } from './support/creator';
import { expect, test } from './support/fixtures';

const ZINE = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'zine',
  version: '1.0.0',
  metadata: { name: 'Zine' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        state: {
          greeting: 'Hello from the state',
          gigs: [{ who: 'Dezerter' }, { who: 'Visací zámek' }],
        },
        elements: {
          page: {
            type: 'StrSection',
            props: { label: 'Prague zine' },
            children: ['news', 'hello', 'gigs', 'write', 'hidden', 'go'],
          },
          news: { type: 'StrNotice', props: { text: 'Friday at the club' }, children: [] },
          hello: { type: 'StrNotice', props: { text: { $state: '/greeting' } }, children: [] },
          gigs: {
            type: 'StrGrid',
            props: {},
            repeat: { statePath: '/gigs' },
            children: ['gig'],
          },
          gig: { type: 'StrNotice', props: { text: { $item: 'who' } }, children: [] },
          write: { type: 'StrPost', props: { title: 'Letter' }, children: ['letter'] },
          letter: { type: 'StrText', props: { label: 'Your letter' }, children: [] },
          hidden: { type: 'StrNotice', props: { text: 'Later' }, visible: false, children: [] },
          go: {
            type: 'StrButton',
            props: { label: 'Leave', href: 'https://example.com/' },
            children: [],
          },
        },
      },
    },
  ],
};

/** The editor alone, on its page view; `written()` is the manifest as last written */
async function openEditor(page: Page, props: Record<string, unknown> = {}) {
  await page.route('**/edit-on-page', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><meta name="viewport" content="width=device-width">
        <link rel="stylesheet" href="/ui.css"></head><body><main></main>
        <script type="module">
          import '/split/dashboard-editor.js';
          window.ready = true;
        </script></body></html>`,
    })
  );
  await page.goto('/edit-on-page');
  await page.waitForFunction(() => 'ready' in window);
  await page.evaluate(
    ([manifest, more]) => {
      const editor = Object.assign(document.createElement('str-spec-editor'), {
        manifest,
        view: 'page',
        ...(more as object),
      });
      document.querySelector('main')?.append(editor);
    },
    [ZINE, props] as const
  );
  const editor = page.locator('str-spec-editor');
  const box = (name: RegExp) =>
    editor.getByRole('group', { name: 'Elements in the manifest' }).getByRole('button', { name });
  await expect(box(/^news/)).toBeVisible();
  const propsOf = (id: string) =>
    editor.evaluate(
      (el, key) =>
        (el as unknown as { manifest: typeof ZINE }).manifest.body[0]?.spec.elements[key as 'news']
          ?.props,
      id
    );
  return { editor, box, propsOf, form: editor.getByRole('region', { name: 'Properties' }) };
}

test('Pick on the page, and type a text where it stands (#947)', async ({ page, shot }) => {
  const { editor, box, propsOf, form } = await openEditor(page);
  // What is drawn several times or from a value says so
  await expect(box(/^gig /)).toHaveCount(2);
  await expect(box(/^gig /).first()).toHaveAccessibleName(
    'gig (StrNotice) · shown 2 times · from a value'
  );
  await expect(box(/^hello/)).toHaveAccessibleName('hello (StrNotice) · from a value');
  // The fields of a form on the page too; what is hidden isn't there
  await expect(box(/^letter/)).toBeVisible();
  await expect(box(/^hidden/)).toHaveCount(0);

  await box(/^news/).hover();
  await expect(box(/^news/).locator('.name')).toBeVisible();
  await shot('Pointing');
  await box(/^news/).click();
  await expect(form.getByRole('heading', { level: 3 })).toHaveText('news (StrNotice)');
  await shot('Picked');

  // Its text, pressed again
  await box(/^news/).click();
  const typed = editor.getByRole('textbox', { name: 'Text (text)' });
  await expect(typed).toHaveValue('Friday at the club');
  await typed.fill('Saturday at the club');
  await shot('Typing');
  await typed.press('Enter');
  await expect(typed).toHaveCount(0);
  expect(await propsOf('news')).toEqual({ text: 'Saturday at the club' });
  await expect(editor.locator('str-spec-page').getByText('Saturday at the club')).toBeVisible();
  await expect(box(/^news/)).toBeFocused();

  // Escape leaves the text
  await box(/^news/).press('Enter');
  await typed.fill('Never');
  await typed.press('Escape');
  await expect(typed).toHaveCount(0);
  expect(await propsOf('news')).toEqual({ text: 'Saturday at the club' });

  // A link is picked, not followed
  await box(/^go/).click();
  await expect(form.getByRole('heading', { level: 3 })).toContainText('go (StrButton)');
  await box(/^go/).click();
  await expect(page).toHaveURL(/edit-on-page$/);
});

test('With the keyboard, and move and remove (#947)', async ({ page }) => {
  const { box, form, editor } = await openEditor(page);
  await box(/^page/).focus();
  await page.keyboard.press('ArrowRight');
  await expect(box(/^news/)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(box(/^hello/)).toBeFocused();
  await expect(form.getByRole('heading', { level: 3 })).toContainText('hello');
  await form.getByRole('button', { name: /^Move up/ }).click();
  await expect
    .poll(async () => {
      const [hello, news] = await Promise.all([
        box(/^hello/).boundingBox(),
        box(/^news/).boundingBox(),
      ]);
      return (hello?.y ?? 0) < (news?.y ?? 0);
    })
    .toBe(true);
  await form.getByRole('button', { name: /^Remove/ }).click();
  await expect(box(/^hello/)).toHaveCount(0);
  await box(/^letter/).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(box(/^write/)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(editor.locator('[aria-pressed=true].box')).toHaveCount(0);
});

test('In the manifest creator, also on a phone (#947)', async ({ page, shot }) => {
  const creator = await openCreator(page);
  await openExample(creator, 'Location Review');
  await creator.editor.getByRole('button', { name: 'Page', exact: true }).click();
  const boxes = creator.editor.getByRole('group', { name: 'Elements in the manifest' });
  const field = boxes.getByRole('button', { name: /^review/ });
  await field.click();
  const heading = creator.properties.getByRole('heading', { level: 3 });
  await expect(heading).toBeInViewport();
  await expect(heading).toContainText('review (');
  // The form doesn't cover what is edited
  await expect
    .poll(async () => {
      const [picked, shown] = await Promise.all([
        field.boundingBox(),
        creator.properties.boundingBox(),
      ]);
      if (!picked || !shown) return false;
      return picked.y + picked.height <= shown.y || picked.x + picked.width <= shown.x;
    })
    .toBe(true);
  await shot('Creator');
});
