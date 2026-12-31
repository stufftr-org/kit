/** Emoji (#309): after a `:` in a text, from the picker, and as a reaction, on the local relay */
import { marmotChat } from './support/chat';
import { openCreator, openExample, showPreview } from './support/creator';
import { expect, itemOf, test } from './support/fixtures';
import { useTestSigner } from './support/testSigner';

test.describe.configure({ timeout: 120_000 });

test('Emoji in a chat message, and any emoji as a reaction', async ({
  page,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  const elsewhere: string[] = [];
  page.on('request', (request) => {
    if (/emoji/i.test(request.url()) && !request.url().startsWith(new URL(page.url()).origin))
      if (!request.url().startsWith('data:')) elsewhere.push(request.url());
  });
  // A busy page has no idle moment: only what sets a limit is called
  await page.addInitScript(() => {
    window.requestIdleCallback = (run, options) =>
      options?.timeout
        ? window.setTimeout(run, options.timeout, { didTimeout: true, timeRemaining: () => 0 })
        : 0;
  });
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const { panel } = (await marmotChat(page, pageB, keys, 'Emoji')).a;

  const box = panel.getByRole('textbox', { name: 'Message', exact: true });
  await box.click();
  await page.keyboard.type('Cheers :beer');
  const option = panel.getByRole('option', { name: /🍺/u }).first();
  await expect(option).toBeVisible();
  await shot('shortcode');
  await option.click();
  await expect(box).toHaveText(/Cheers 🍺/u);

  const button = panel.locator('str-chat-input').getByRole('button', { name: 'Emoji' });
  if (await button.isVisible()) {
    await button.click();
    await page.getByRole('combobox', { name: 'Search' }).fill('rocket');
    await page
      .getByRole('option', { name: /rocket/ })
      .first()
      .click();
    await expect(box).toHaveText(/Cheers 🍺.*🚀/u);
  }
  await panel.getByRole('button', { name: 'Send', exact: true }).click();
  const message = panel
    .locator('str-chat')
    .getByText(/Cheers 🍺/u)
    .first();
  await expect(message).toBeVisible();

  await panel
    .getByRole('button', { name: /^Message options|^Options/ })
    .last()
    .click();
  await page.getByRole('button', { name: 'React with another emoji' }).click();
  await expect(page.getByRole('tab').first()).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /grinning face/ }).first()).toBeVisible();
  await shot('picker for a reaction');
  await page.getByRole('combobox', { name: 'Search' }).fill('party');
  await page.getByRole('option', { name: /party popper/ }).click();
  await expect(panel.locator('str-chat').getByRole('button', { name: /🎉/u })).toBeVisible();
  expect(elsewhere).toEqual([]);
});

test('Emoji after a colon in a post, and any emoji as its reaction', async ({
  page,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const creator = await openCreator(page);
  await openExample(creator, 'Standard Kind 1 Post');
  await showPreview(page);
  const post = creator.preview.locator('str-post').first();
  const text = post.locator('textarea').first();
  await text.click();
  await text.pressSequentially('To the moon :rocket');
  await post.getByRole('option', { name: /🚀/u }).first().click();
  await expect(text).toHaveValue('To the moon 🚀 ');
  await post.getByRole('button', { name: 'Publish', exact: true }).click();
  await page
    .getByRole('button', { name: 'Publish anyway' })
    .click({ timeout: 2000 })
    .catch(() => undefined);

  const feed = creator.preview.locator('str-post-feed').last();
  const published = itemOf(feed, 'To the moon 🚀');
  await expect(published).toBeVisible();
  await feed.getByRole('button', { name: 'Other reaction' }).first().click();
  await page.getByRole('combobox', { name: 'Search' }).fill('beer');
  await shot('picker for a post');
  await page
    .getByRole('option', { name: /beer mug/ })
    .first()
    .click();
  await expect(feed.locator('.reaction-chip', { hasText: '🍺' })).toBeVisible();
});

test('Emoji go where the caret was, in both editors of a long text', async ({ page }) => {
  await page.route('**/long-text', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<str-markdown-input></str-markdown-input><script type="module" src="/stufftr.js"></script>',
    })
  );
  await page.goto('/long-text');
  const input = page.locator('str-markdown-input');
  const pick = async (name: RegExp) => {
    await input.getByRole('button', { name: 'Emoji' }).click();
    await page.getByRole('combobox', { name: 'Search' }).fill('beer');
    await page.getByRole('option', { name }).first().click();
  };
  const value = () => input.evaluate((el) => (el as HTMLElement & { value: string }).value);

  await input.getByRole('textbox').click();
  await page.keyboard.type('One two');
  for (const _ of 'two') await page.keyboard.press('ArrowLeft');
  await pick(/beer mug/);
  await expect.poll(value).toBe('One 🍺two');

  await input.getByRole('button', { name: 'Markdown', exact: true }).click();
  await input.getByRole('textbox').click();
  await page.keyboard.press('Home');
  await pick(/clinking/);
  await expect.poll(value).toBe('🍻One 🍺two');
});
