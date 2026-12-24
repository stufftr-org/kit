/**
 * #729 "Never seen in a real browser": keeping data, relays set to Ask, a value that can't be
 * saved (dashboard demo, the test page of the how-to)
 */

import type { Page } from '@playwright/test';
import {
  KEEPING_PAGE,
  menuItem,
  openDemo,
  openMenu,
  pasteManifest,
  pick,
  RELAYS_PAGE,
} from './support/demo';
import { expect, test } from './support/fixtures';

const PROMPT = 'Keep these outside this device?';

/** The editor's ⋯ → "On this device" */
const openOnThisDevice = async (page: Page) => {
  await openMenu(page.locator('#editor'));
  await menuItem(page.locator('#editor'), 'On this device').click();
  await expect(page.getByRole('dialog', { name: 'On this device' })).toBeVisible();
  // Its content is slotted into the dialog: look in the element, not under the <dialog>
  return page.locator('str-post-local').filter({ visible: true }).first();
};

test('The question about keeping data', async ({ page, shot }) => {
  await openDemo(page);
  const preview = await pasteManifest(page, KEEPING_PAGE);
  await expect(preview.getByText('Test keeping').first()).toBeVisible();

  // Asked at the first change, about each value kept outside this device, a switch each
  await pick(preview, 'Topics', 'bitcoin');
  await expect(page.getByRole('dialog', { name: PROMPT })).toBeVisible();
  const prompt = page.locator('str-keep-prompt');
  const switches = prompt.getByRole('checkbox').or(prompt.getByRole('switch'));
  await expect(switches).toHaveCount(2);
  await expect(prompt.getByText(/topics/)).toBeVisible();
  await expect(prompt.getByText(/mood/)).toBeVisible();
  await expect(prompt.getByText('Only on this device', { exact: true })).toHaveCount(0);
  await shot('question');

  // Asked once: "Keep as chosen", then another change asks nothing
  await prompt.getByRole('button', { name: 'Keep as chosen' }).click();
  await expect(page.getByRole('dialog', { name: PROMPT })).toBeHidden();
  await pick(preview, 'Topics', 'music');
  await pick(preview, 'Mood', 'Good');
  await page.waitForTimeout(1000);
  await expect(page.getByRole('dialog', { name: PROMPT })).toBeHidden();

  // Remembered, and changeable: ⋯ → "On this device" → "Where your data is kept"
  const dialog = await openOnThisDevice(page);
  await expect(dialog.getByText('Where your data is kept')).toBeVisible();
  const choice = dialog
    .getByRole('checkbox', { name: /topics/ })
    .or(dialog.getByRole('switch', { name: /topics/ }));
  await expect(choice.first()).toBeVisible();
  const before = await choice.first().isChecked();
  await choice.first().click();
  await expect(choice.first()).toBeChecked({ checked: !before });
  await shot('on this device');
});

test('Relays set to Ask', async ({ page, relay, shot }) => {
  await openDemo(page, { keeper: false });
  let dialog = await openOnThisDevice(page);
  await dialog.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Ask', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await page.reload();

  // A feed that reads private state (#729's page: tags from /topics) keeps to the reader's
  // relays: nothing to ask about
  await openDemo(page, { keeper: false });
  let preview = await pasteManifest(page, KEEPING_PAGE);
  await expect(preview.getByText('Test keeping').first()).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(preview.getByText(/tick the ones to read from/)).toBeHidden();
  expect(relay.opened(), 'private state keeps them away').not.toContain('wss://offchain.pub/');

  await page.reload();
  await openDemo(page, { keeper: false });
  preview = await pasteManifest(page, RELAYS_PAGE);
  const ask = preview.getByText(/tick the ones to read from/);
  await expect(ask).toBeVisible();
  const band = preview.getByRole('checkbox', { name: /relay\.nostr\.band/ });
  const offchain = preview.getByRole('checkbox', { name: /offchain\.pub/ });
  await expect(band).not.toBeChecked();
  await expect(offchain).not.toBeChecked();
  await page.waitForTimeout(500);
  expect(relay.opened(), 'not connected before an answer').not.toContain('wss://offchain.pub/');
  await shot('asked');

  // Tick one, Remember: connected to that one only, never asked again
  await offchain.check();
  await preview.getByRole('button', { name: 'Remember' }).click();
  await expect.poll(() => relay.opened()).toContain('wss://offchain.pub/');
  expect(relay.opened(), 'No keeps it away').not.toContain('wss://relay.nostr.band/');

  await page.reload();
  await openDemo(page, { keeper: false });
  preview = await pasteManifest(page, RELAYS_PAGE);
  await expect(preview.getByText('Test keeping').first()).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(preview.getByText(/tick the ones to read from/)).toBeHidden();
  expect(relay.opened()).not.toContain('wss://relay.nostr.band/');

  // "On this device" shows both answers
  dialog = await openOnThisDevice(page);
  await expect(dialog.getByText(/offchain\.pub/)).toBeVisible();
  await expect(dialog.getByText(/relay\.nostr\.band/)).toBeVisible();
  await shot('answers');
});

/** The how-to's command: fill localStorage until nothing fits */
const fillStorage = (page: Page) =>
  page.evaluate(() => {
    for (let n = 4e6, i = 0; n >= 1; ) {
      try {
        localStorage.setItem(`fill${i++}`, 'a'.repeat(n));
      } catch {
        n = Math.floor(n / 2);
      }
    }
  });

const emptyStorage = (page: Page) =>
  page.evaluate(() => {
    for (const key of Object.keys(localStorage))
      if (key.startsWith('fill')) localStorage.removeItem(key);
  });

test("A value that can't be saved", async ({ page, shot }) => {
  // No private space: the values stay on this device, in localStorage
  await openDemo(page, { keeper: false });
  const preview = await pasteManifest(page, KEEPING_PAGE);
  await expect(preview.getByText('Test keeping').first()).toBeVisible();
  await fillStorage(page);
  try {
    await pick(preview, 'Topics', 'bitcoin');
    await expect(page.getByText(/Couldn.t save Test keeping: topics/)).toBeVisible();
    await shot('not saved');
  } finally {
    await emptyStorage(page);
  }
});

test("A value that can't be saved, with a private space", async ({ page, shot }) => {
  // Found while testing #729: a private space, full storage, "All only on this device".
  // Expected: the answer counts until the page closes, no second question, "Couldn't save" shown.
  await openDemo(page);
  const preview = await pasteManifest(page, KEEPING_PAGE);
  await expect(preview.getByText('Test keeping').first()).toBeVisible();
  await fillStorage(page);
  try {
    await pick(preview, 'Topics', 'bitcoin');
    const prompt = page.locator('str-keep-prompt');
    await prompt.getByRole('button', { name: 'All only on this device' }).click();
    await expect(page.getByRole('dialog', { name: PROMPT })).toBeHidden();
    await shot('answered');
    // Soft: each expectation is reported, also after an earlier one failed
    await expect.soft(page.getByText(/Couldn.t save Test keeping: topics/)).toBeVisible();
    // A second question covers the page and can stop the pick halfway
    await pick(preview, 'Mood', 'Good').catch(() => undefined);
    await page.waitForTimeout(1000);
    await shot('second change');
    await expect
      .soft(page.getByRole('dialog', { name: /Keep th(is|ese) outside this device\?/ }))
      .toBeHidden();
  } finally {
    await emptyStorage(page);
  }
});
