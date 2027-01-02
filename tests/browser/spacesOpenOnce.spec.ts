/** The private spaces' database is opened once, also when its worker just starts (#1147) */
import { expect, test } from './support/fixtures';

test('A first start opens the private spaces’ database once (#1147)', async ({ page }) => {
  await page.goto('/examples/');
  const isSame = await page.evaluate(async () => {
    const { openSpaceDatabase } = await import(new URL('/split/sync.js', location.href).href);
    const first = await openSpaceDatabase();
    // The watch for an ended worker waits 0.3 s
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return first === (await openSpaceDatabase());
  });
  expect(isSame).toBe(true);
});
