/**
 * #729 "Never seen in a real browser": the dashboard demo's header links
 */
import { DEMO } from './support/demo';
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
