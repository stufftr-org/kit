/** Photos opened large (#860): closing, zoom, previous and next */

import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

const photo = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="${color}"/><circle cx="300" cy="300" r="120" fill="white"/></svg>`
  )}`;

async function openPhotos(page: Page) {
  await page.goto('/examples/chat-pwa/');
  await page.waitForFunction(() => !!customElements.get('str-chat-panel'));
  await page.evaluate(
    async (urls) => {
      await import(`${location.origin}/split/chat.js`);
      const box = Object.assign(document.createElement('str-lightbox'), {
        slides: urls.map((url, i) => ({
          url: i === 1 ? async () => url : url,
          media: 'image',
          caption: `Photo ${i + 1}`,
        })),
      });
      document.body.append(box);
      await customElements.whenDefined('str-lightbox');
      await (box as unknown as { open: (index: number) => Promise<void> }).open(0);
    },
    [photo('teal'), photo('tomato')]
  );
  const box = page.locator('str-lightbox').last();
  await expect(box.locator('img')).toBeVisible();
  return box;
}
const scaleOf = (box: ReturnType<Page['locator']>) =>
  box.locator('img').evaluate((img) => new DOMMatrix(getComputedStyle(img).transform).a);

test('A photo opens on the dimmed page; X, Escape or a click beside it closes', async ({
  page,
  shot,
}) => {
  const box = await openPhotos(page);
  const dialog = box.locator('dialog');
  const reopen = () =>
    box.evaluate((el) => (el as unknown as { open: (index: number) => void }).open(0));
  await shot('photo');
  const view = page.viewportSize() ?? { width: 0, height: 0 };
  const close = await box.getByRole('button', { name: 'Close' }).boundingBox();
  expect((close?.x ?? 0) + (close?.width ?? 0)).toBeGreaterThan(view.width - 40);
  expect(close?.y).toBeLessThan(40);
  await box.locator('img').click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(view.width / 2, 58);
  await expect(dialog).toBeHidden();
  await reopen();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await reopen();
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});

test('A photo zooms, is dragged without closing, and the next one starts unzoomed', async ({
  page,
  shot,
}) => {
  const box = await openPhotos(page);
  const at = await box.locator('img').boundingBox();
  const [x, y] = [(at?.x ?? 0) + (at?.width ?? 0) / 3, (at?.y ?? 0) + (at?.height ?? 0) / 3];
  await page.mouse.dblclick(x, y);
  await expect.poll(() => scaleOf(box)).toBeCloseTo(2.5, 1);
  await shot('zoomed');
  const before = await box.locator('img').boundingBox();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 20, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await box.locator('img').boundingBox())?.x).not.toBe(before?.x);
  await expect(box.locator('dialog')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(box.locator('figcaption')).toHaveText('Photo 2');
  await expect(box.locator('img')).toBeVisible();
  expect(await scaleOf(box)).toBe(1);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => scaleOf(box)).toBeGreaterThan(1);
  const zoomOut = box.getByRole('button', { name: 'Zoom out' });
  await expect(zoomOut).toBeEnabled();
  await page.keyboard.press('-');
  await page.keyboard.press('-');
  await expect(zoomOut).toBeDisabled();
});

test("An image in a note's text opens large, with the note's others before and after", async ({
  page,
  shot,
}) => {
  await page.goto('/examples/');
  await page.evaluate(async () => {
    await import(`${location.origin}/split/dashboard.js`);
    await customElements.whenDefined('str-note-text');
    const image = (name: string) => `${location.origin}/examples/chat-pwa/${name}`;
    const note = Object.assign(document.createElement('str-note-text'), {
      value: `Two pictures\n${image('icon-192.png')}\n${image('icon-512.png')}`,
    });
    note.style.cssText =
      'position:fixed;inset:0;z-index:9;background:var(--str-color-surface);overflow:auto';
    document.body.append(note);
  });
  const note = page.locator('str-note-text');
  const images = note.locator('a.note-media');
  await expect(images).toHaveCount(2);
  expect(await page.evaluate(() => !!customElements.get('str-lightbox'))).toBe(false);
  await images.last().click();
  const box = note.locator('str-lightbox');
  await expect(box.getByText('2 / 2')).toBeVisible();
  await shot('of a note');
  await page.keyboard.press('ArrowLeft');
  await expect(box.getByText('1 / 2')).toBeVisible();
  await expect(box.locator('img')).toHaveAttribute('src', /icon-192/);
  await page.keyboard.press('Escape');
  await expect(box.locator('dialog')).toBeHidden();
  expect(page.context().pages()).toHaveLength(1);
});
