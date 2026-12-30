/** A manifest open in an app has the "⋯" menu every post has (#944) */

import type { Page } from '@playwright/test';
import { menuItem, openMenu } from './support/demo';
import { expect, test } from './support/fixtures';
import { seedManifest } from './support/seed';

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
        elements: { page: { type: 'StrSection', props: { label: 'Our zine' }, children: [] } },
      },
    },
  ],
};

/** Shows it over a page that has loaded the kit, as an app does */
async function openManifest(page: Page, src: string) {
  await page.goto('/examples/chat-pwa/');
  await page.evaluate(async (address) => {
    await import(`${location.origin}/split/dashboard.js`);
    await import(`${location.origin}/split/dashboard-editor.js`);
    const element = document.createElement('str-dashboard');
    element.style.cssText =
      'position:fixed;inset:0;z-index:9999;overflow:auto;padding:1rem;background:var(--str-color-surface)';
    element.id = 'open-manifest';
    element.setAttribute('src', address);
    element.setAttribute('menu', '');
    document.body.append(element);
  }, src);
  const opened = page.locator('#open-manifest');
  await expect(opened).toContainText('Our zine');
  return opened;
}

test('Its author edits and deletes an open manifest from its menu', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const opened = await openManifest(page, seedManifest(relay, keys.a, ZINE));
  await openMenu(opened);
  await expect(menuItem(opened, 'Copy naddr')).toBeVisible();
  await expect(menuItem(opened, 'Copy JSON')).toBeVisible();
  await expect(menuItem(opened, 'Raw data')).toBeVisible();
  await shot('menu');

  await menuItem(opened, 'Edit').click();
  await expect(opened.getByRole('textbox', { name: /^Id/ }).first()).toHaveValue('zine');
  await shot('editor');
  await opened.getByRole('button', { name: 'Close', exact: true }).first().click();

  await openMenu(opened);
  await menuItem(opened, 'Delete…').click();
  await opened.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(opened).toContainText('You deleted this post.');
  await shot('deleted');
});

test('Somebody else’s open manifest is edited as an extension of it', async ({
  page,
  relay,
  signIn,
  keys,
}) => {
  await signIn(keys.a);
  const opened = await openManifest(page, seedManifest(relay, keys.b, ZINE));
  await openMenu(opened);
  await expect(menuItem(opened, 'Copy naddr')).toBeVisible();
  await expect(opened.getByRole('menuitem', { name: 'Delete…' })).toHaveCount(0);
  await menuItem(opened, 'Edit').click();
  await expect(opened.getByRole('textbox', { name: /^Extends/ })).toHaveValue(
    new RegExp(keys.b.pubkey)
  );
});
