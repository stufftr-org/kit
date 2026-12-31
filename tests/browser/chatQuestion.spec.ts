/** A question answered by emoji in a chat (#1008), A and B in two browsers, on the local relay */
import type { Locator } from '@playwright/test';
import { marmotChat } from './support/chat';
import { menuItem } from './support/demo';
import { expect, test } from './support/fixtures';
import { useTestSigner } from './support/testSigner';

test.describe.configure({ timeout: 120_000 });

const choice = (panel: Locator, name: RegExp) =>
  panel.locator('str-chat .choices').getByRole('button', { name });

test('A question with choices: each answers once, and can change it', async ({
  page,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const { a, b } = await marmotChat(page, pageB, keys, 'Questions');

  const input = a.panel.locator('str-chat-input');
  await input.getByRole('button', { name: 'Attach' }).click();
  await menuItem(input, 'Ask a question').click();
  const form = input.locator('str-chat-ask');
  await form.getByRole('textbox', { name: 'Question' }).fill('Are you coming?');
  await form.getByRole('button', { name: 'Add a choice' }).click();
  // The new choice has the focus, and no text yet
  await expect(form.getByRole('button', { name: 'Send' })).toBeDisabled();
  await page.keyboard.type('Only later, after nine, if the last tram still goes');
  await form.getByRole('button', { name: 'Emoji of choice 3' }).click();
  await page.getByRole('combobox', { name: 'Search' }).fill('tram car');
  await page
    .getByRole('option', { name: /tram car/ })
    .first()
    .click();
  await shot('asking');
  await form.getByRole('button', { name: 'Send' }).click();

  await expect(choice(b.panel, /👍 Yes/u)).toBeVisible({ timeout: 20_000 });
  await choice(b.panel, /👍 Yes/u).click();
  await choice(a.panel, /👍 Yes/u).click();
  for (const { panel } of [a, b]) {
    await expect(choice(panel, /👍 Yes 2/u)).toHaveAttribute('aria-pressed', 'true', {
      timeout: 20_000,
    });
  }
  await shot('both said yes');

  // B changes their mind: the first answer goes, for A too
  await choice(b.panel, /👎 No/u).click();
  await expect(choice(a.panel, /👎 No 1/u)).toBeVisible({ timeout: 20_000 });
  await expect(choice(a.panel, /👍 Yes 1/u)).toBeVisible();
  await shot('B changed it', pageB);

  // The same again: no answer
  await choice(b.panel, /👎 No 1/u).click();
  await expect(choice(a.panel, /👎 No$/u)).toBeVisible({ timeout: 20_000 });
});
