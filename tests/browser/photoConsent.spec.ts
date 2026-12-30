/**
 * Where a photo goes, and what is in it, follows the tickboxes at the field (#880): unticked, the
 * servers the form names get nothing and the location is removed. Their servers are stand-ins
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

const THEIRS = 'https://their.example';

const FORM = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'photo-form',
  version: '0.1.0',
  metadata: { name: 'Photo form' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: { type: 'StrPost', props: {}, children: ['text', 'photo'] },
          text: {
            type: 'StrTextarea',
            props: { label: 'Text', type: 'string', mapTo: [{ kind: 1, target: 'content' }] },
          },
          photo: {
            type: 'StrMedia',
            props: {
              label: 'Photo',
              type: 'string[]',
              blossomServers: [THEIRS],
              keepMetadata: true,
              mapTo: [{ kind: 1, target: 'tag', tagName: 'imeta' }],
            },
          },
        },
      },
    },
  ],
};

/** A small JPEG with an EXIF part, as a phone's camera writes where a photo was taken */
const photo = async (page: Page): Promise<Buffer> => {
  const plain = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 30;
    canvas.getContext('2d')?.fillRect(0, 0, 40, 30);
    return canvas.toDataURL('image/jpeg').split(',')[1] ?? '';
  });
  const jpeg = Buffer.from(plain, 'base64');
  const exif = Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\0\0\0\0\0taken at home', 'latin1');
  const header = Buffer.from([0xff, 0xe1, 0, exif.length + 2]);
  return Buffer.concat([jpeg.subarray(0, 2), header, exif, jpeg.subarray(2)]);
};

test('A photo goes to the servers a form names, with its location, only once ticked', async ({
  page,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const uploads: { host: string; hasLocation: boolean }[] = [];
  await page.route(
    (url) => url.protocol === 'https:',
    async (route) => {
      const request = route.request();
      const { host } = new URL(request.url());
      const body = request.postDataBuffer();
      if (['PUT', 'POST'].includes(request.method()) && body)
        uploads.push({ host, hasLocation: body.includes('taken at home') });
      await route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' } });
    }
  );
  await page.goto('/examples/chat-pwa/');
  await page.evaluate(async (manifest) => {
    await import(`${location.origin}/split/plugins.js`);
    await import(`${location.origin}/split/dashboard.js`);
    const element = document.createElement('str-post') as HTMLElement & Record<string, unknown>;
    element.style.cssText =
      'position:fixed;inset:0;z-index:9999;overflow:auto;padding:1rem;background:var(--str-color-surface)';
    Object.assign(element, { mode: 'compose', drafts: false, manifest });
    element.id = 'photo-form';
    document.body.append(element);
  }, FORM);
  const field = page.locator('#photo-form str-media-input');
  const add = async () =>
    field
      .locator('input[type=file][multiple]')
      .setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await photo(page) });
  const theirs = () => uploads.filter(({ host }) => host === new URL(THEIRS).host);
  // At the field, before those next to Publish
  const tick = (name: RegExp) =>
    page.locator('#photo-form').getByRole('checkbox', { name }).first();

  await expect(field).toBeVisible();
  await expect(field).not.toContainText('their.example');
  // Smaller sizes are drawn anew, always without the location
  await field.getByRole('radio', { name: /Full/ }).check();
  await shot('unticked');
  await add();
  await expect.poll(() => uploads.length, { timeout: 20_000 }).toBeGreaterThan(0);
  expect(uploads.every(({ hasLocation }) => !hasLocation)).toBe(true);
  expect(theirs()).toEqual([]);

  await tick(/servers this form names/).check();
  await expect(field).toContainText('their.example');
  await tick(/Keep the location/).check();
  // What would happen unticked isn't said any more
  await expect(page.locator('#photo-form').getByText(/are removed before upload/)).toHaveCount(0);
  await shot('ticked');
  await add();
  await expect.poll(() => theirs()[0]?.hasLocation, { timeout: 20_000 }).toBe(true);
});
